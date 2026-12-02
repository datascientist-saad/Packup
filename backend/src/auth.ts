import {
  BadRequestException,
  Body,
  CanActivate,
  Controller,
  Delete,
  ExecutionContext,
  ForbiddenException,
  Get,
  Global,
  Injectable,
  Module,
  Param,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import * as jwt from 'jsonwebtoken';
import { PrismaService } from './prisma.service';

export type AuthUser = {
  sub: string;
  role: Role;
  companyId: string | null;
  factoryId: string | null;
  email: string;
};

function accessSecret() {
  return process.env.JWT_ACCESS_SECRET || 'packup-dev-access-secret';
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  signAccess(user: AuthUser) {
    return jwt.sign(user, accessSecret(), { expiresIn: '15m' });
  }

  verifyAccess(token: string): AuthUser {
    try {
      return jwt.verify(token, accessSecret()) as AuthUser;
    } catch {
      throw new UnauthorizedException('Sign in again.');
    }
  }

  hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  async issueRefresh(userId: string, userAgent?: string) {
    const token = randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    await this.prisma.refreshToken.create({
      data: { tokenHash: this.hashToken(token), userId, userAgent, expiresAt },
    });
    return token;
  }

  async tokensFor(
    user: { id: string; role: Role; companyId: string | null; factoryId: string | null; email: string },
    userAgent?: string,
  ) {
    const authUser: AuthUser = {
      sub: user.id,
      role: user.role,
      companyId: user.companyId,
      factoryId: user.factoryId,
      email: user.email,
    };
    return {
      accessToken: this.signAccess(authUser),
      refreshToken: await this.issueRefresh(user.id, userAgent),
      user: await this.publicUser(user.id),
    };
  }

  async publicUser(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { company: true, factory: true },
    });
    if (!user) throw new UnauthorizedException();
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      role: user.role,
      companyId: user.companyId,
      factoryId: user.factoryId,
      preferences: user.preferences,
      onboardingCompleted: user.onboardingCompleted,
      company: user.company
        ? { id: user.company.id, name: user.company.name, city: user.company.city, tradeLicence: user.company.tradeLicence, taxId: user.company.taxId }
        : null,
      factory: user.factory ? { id: user.factory.id, name: user.factory.name, slug: user.factory.slug } : null,
    };
  }

  slugify(value: string) {
    const base = value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 40);
    return `${base || 'factory'}-${randomBytes(2).toString('hex')}`;
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const header = String(request.headers.authorization || '');
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException('Sign in required.');
    request.user = this.auth.verifyAccess(header.slice(7));
    return true;
  }
}

export function assertRole(user: AuthUser, roles: Role[]) {
  if (!roles.includes(user.role)) throw new ForbiddenException('You cannot do that.');
}

class RegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  @MinLength(2)
  name!: string;
}

class GoogleDto {
  @IsString()
  @MinLength(20)
  accessToken!: string;
}

class OnboardingDto {
  @IsIn(['BUYER', 'FACTORY'])
  role!: 'BUYER' | 'FACTORY';

  @IsString()
  @MinLength(2)
  organisation!: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  price?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  moq?: number;

  @IsOptional()
  @IsBoolean()
  quoteOnly?: boolean;
}

class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}

class RefreshDto {
  @IsString()
  refreshToken!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async register(@Body() dto: RegisterDto, @Req() req: { headers: Record<string, string | undefined> }) {
    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new BadRequestException('An account with that email already exists.');
    const user = await this.prisma.user.create({
      data: {
        email,
        name: dto.name.trim(),
        passwordHash: await bcrypt.hash(dto.password, 10),
        role: 'ONBOARDING',
        onboardingCompleted: false,
      },
    });
    return this.auth.tokensFor(user, req.headers['user-agent']);
  }

  @Post('google')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async google(@Body() dto: GoogleDto, @Req() req: { headers: Record<string, string | undefined> }) {
    const profile = await this.supabaseProfile(dto.accessToken);
    const email = profile.email.toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ supabaseId: profile.id }, { email }] },
    });
    if (existing) {
      if (existing.supabaseId && existing.supabaseId !== profile.id) {
        throw new BadRequestException('This email is already linked to another Google account.');
      }
      const user = existing.supabaseId
        ? existing
        : await this.prisma.user.update({ where: { id: existing.id }, data: { supabaseId: profile.id } });
      return this.auth.tokensFor(user, req.headers['user-agent']);
    }
    const user = await this.prisma.user.create({
      data: {
        email,
        supabaseId: profile.id,
        name: profile.name,
        role: 'ONBOARDING',
        onboardingCompleted: false,
      },
    });
    return this.auth.tokensFor(user, req.headers['user-agent']);
  }

  @Post('onboarding')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async onboarding(@Body() dto: OnboardingDto, @Req() req: { user: AuthUser; headers: Record<string, string | undefined> }) {
    const current = await this.prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!current) throw new UnauthorizedException();
    if (current.onboardingCompleted || current.role === 'ADMIN') {
      throw new BadRequestException('This account is already set up.');
    }
    const city = dto.city?.trim() || 'Doha';
    const user = await this.prisma.$transaction(async (tx) => {
      if (dto.role === 'BUYER') {
        const terms = await tx.paymentTermsTemplate.findFirst({ where: { isDefault: true, active: true } });
        const company = await tx.company.create({
          data: { name: dto.organisation.trim(), city, paymentTermsTemplateId: terms?.id },
        });
        return tx.user.update({
          where: { id: current.id },
          data: { role: 'BUYER', companyId: company.id, onboardingCompleted: true },
        });
      }
      const factory = await tx.factory.create({
        data: {
          slug: this.auth.slugify(dto.organisation),
          name: dto.organisation.trim(),
          nameAr: dto.organisation.trim(),
          description: `${dto.organisation.trim()} supplies packaging through PackUp.`,
          descriptionAr: `${dto.organisation.trim()} يورّد التغليف عبر باك أب.`,
          city,
          capabilities: 'Custom packaging',
          verified: false,
          acceptsDirectPurchase: true,
        },
      });
      const productName = dto.productName?.trim();
      if (productName) {
        if (!dto.categoryId) throw new BadRequestException('Choose a category for the product.');
        const category = await tx.category.findUnique({ where: { id: dto.categoryId } });
        if (!category) throw new BadRequestException('That category does not exist.');
        const quoteOnly = dto.quoteOnly || !dto.price?.trim();
        const price = quoteOnly ? null : dto.price!.trim();
        if (price && !/^\d+(\.\d{1,2})?$/.test(price)) throw new BadRequestException('Enter the price in QAR, for example 1.85.');
        await tx.product.create({
          data: {
            slug: `${this.auth.slugify(productName)}-${Date.now().toString(36)}`,
            name: productName,
            nameAr: productName,
            description: `${productName} from ${factory.name}.`,
            descriptionAr: `${productName} من ${factory.name}.`,
            categoryId: category.id,
            factoryId: factory.id,
            moq: dto.moq || 100,
            price,
            directPurchaseThreshold: price ? 5000 : null,
            leadTimeDays: 7,
            stockStatus: 'available',
            active: true,
            imageUrl: category.imageUrl || '/images/mailer.svg',
            images: [category.imageUrl || '/images/mailer.svg'],
          },
        });
      }
      return tx.user.update({
        where: { id: current.id },
        data: { role: 'FACTORY', factoryId: factory.id, onboardingCompleted: true },
      });
    });
    return this.auth.tokensFor(user, req.headers['user-agent']);
  }

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async login(@Body() dto: LoginDto, @Req() req: { headers: Record<string, string | undefined> }) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (user && !user.passwordHash) {
      throw new UnauthorizedException('This email uses Google. Continue with Google.');
    }
    if (!user?.passwordHash || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Email or password is incorrect.');
    }
    return this.auth.tokensFor(user, req.headers['user-agent']);
  }

  private async supabaseProfile(accessToken: string) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_ANON_KEY;
    if (!url || !key) throw new BadRequestException('Google sign-in is not configured yet.');
    const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${accessToken}`, apikey: key },
    });
    if (!response.ok) throw new UnauthorizedException('Google sign-in could not be verified.');
    const body = (await response.json()) as {
      id?: string;
      email?: string;
      email_confirmed_at?: string | null;
      user_metadata?: { full_name?: string; name?: string };
    };
    if (!body.id || !body.email || !body.email_confirmed_at) {
      throw new UnauthorizedException('Google did not confirm this email.');
    }
    const rawName = body.user_metadata?.full_name || body.user_metadata?.name || body.email.split('@')[0];
    return { id: body.id, email: body.email, name: rawName.trim().slice(0, 80) || 'PackUp user' };
  }

  @Post('refresh')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async refresh(@Body() dto: RefreshDto, @Req() req: { headers: Record<string, string | undefined> }) {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: this.auth.hashToken(dto.refreshToken) } });
    if (!row || row.revokedAt || row.expiresAt < new Date()) {
      throw new UnauthorizedException('Session expired. Sign in again.');
    }
    await this.prisma.refreshToken.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
    const user = await this.prisma.user.findUnique({ where: { id: row.userId } });
    if (!user) throw new UnauthorizedException();
    return this.auth.tokensFor(user, req.headers['user-agent']);
  }

  @Post('logout')
  async logout(@Body() dto: RefreshDto) {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.auth.hashToken(dto.refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  me(@Req() req: { user: AuthUser }) {
    return this.auth.publicUser(req.user.sub);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async sessions(@Req() req: { user: AuthUser }) {
    const rows = await this.prisma.refreshToken.findMany({
      where: { userId: req.user.sub, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      userAgent: row.userAgent,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
    }));
  }

  @Delete('sessions/:id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async revoke(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    const row = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!row || row.userId !== req.user.sub) throw new ForbiddenException('That session is not yours.');
    await this.prisma.refreshToken.update({ where: { id }, data: { revokedAt: new Date() } });
    return { ok: true };
  }
}

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthGuard],
  exports: [AuthService, AuthGuard],
})
export class AuthModule {}
