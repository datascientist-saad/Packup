import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import { createHash, randomInt } from 'crypto';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthGuard, AuthService, AuthUser, assertRole } from './auth';
import { publicProduct } from './catalog';
import { PrismaService } from './prisma.service';

@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async overview(user: AuthUser) {
    assertRole(user, ['BUYER']);
    const companyId = user.companyId || '__none__';
    const [openOrders, pendingQuotes, due, orders, notifications] = await Promise.all([
      this.prisma.order.count({ where: { companyId, status: { notIn: ['COMPLETED', 'CANCELLED'] } } }),
      this.prisma.rfq.count({ where: { companyId, status: { in: ['OPEN', 'QUOTED'] } } }),
      this.prisma.orderInstallment.aggregate({
        _sum: { amount: true },
        where: { status: { in: ['DUE', 'OVERDUE', 'REJECTED', 'PROOF_SUBMITTED'] }, order: { companyId } },
      }),
      this.prisma.order.findMany({
        where: { companyId },
        include: { factory: true },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.notification.findMany({ where: { userId: user.sub }, orderBy: { createdAt: 'desc' }, take: 5 }),
    ]);
    return {
      openOrders,
      pendingQuotes,
      amountsDue: due._sum.amount ? due._sum.amount.toFixed(2) : '0.00',
      recentOrders: orders.map((order) => ({
        id: order.id,
        number: order.number,
        status: order.status,
        total: order.total.toFixed(2),
        factory: order.factory.name,
        createdAt: order.createdAt,
      })),
      recentNotifications: notifications,
    };
  }
}

class ProfileDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() phone?: string;
}

class PasswordDto {
  @IsString() currentPassword!: string;
  @IsString() @MinLength(8) newPassword!: string;
}

class PhoneRequestDto {
  @IsString() phone!: string;
}

class PhoneConfirmDto {
  @IsString() phone!: string;
  @IsString() code!: string;
}

class CompanyDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() tradeLicence?: string;
  @IsOptional() @IsString() taxId?: string;
  @IsOptional() @IsString() city?: string;
}

class AddressDto {
  @IsString() label!: string;
  @IsString() line1!: string;
  @IsString() area!: string;
  @IsString() city!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}

class PreferencesDto {
  @IsOptional() @IsIn(['en', 'ar']) language?: 'en' | 'ar';
  @IsOptional() @IsBoolean() orderEmails?: boolean;
  @IsOptional() @IsBoolean() quoteEmails?: boolean;
  @IsOptional() @IsBoolean() paymentEmails?: boolean;
}

class ContactDto {
  @IsString() name!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() company?: string;
  @IsString() @MinLength(5) message!: string;
}

@ApiTags('account')
@Controller()
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  @Get('account/overview')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  overview(@Req() req: { user: AuthUser }) {
    return this.account.overview(req.user);
  }

  @Patch('account/profile')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async profile(@Req() req: { user: AuthUser }, @Body() dto: ProfileDto) {
    await this.prisma.user.update({
      where: { id: req.user.sub },
      data: { ...(dto.name ? { name: dto.name } : {}), ...(dto.phone ? { phone: dto.phone } : {}) },
    });
    return this.auth.publicUser(req.user.sub);
  }

  @Post('account/password')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async password(@Req() req: { user: AuthUser }, @Body() dto: PasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!user) throw new BadRequestException('Current password is incorrect.');
    if (user.passwordHash && !(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException('Current password is incorrect.');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(dto.newPassword, 10) } });
    return { ok: true };
  }

  @Post('account/phone/request')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async requestPhone(@Req() req: { user: AuthUser }, @Body() dto: PhoneRequestDto) {
    const code = String(randomInt(100000, 999999));
    await this.prisma.user.update({
      where: { id: req.user.sub },
      data: {
        pendingPhone: dto.phone,
        phoneOtpHash: createHash('sha256').update(code).digest('hex'),
        phoneOtpExpires: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    const mode = process.env.OTP_DELIVERY || 'response';
    if (mode === 'log') console.log(`OTP for ${req.user.email}: ${code}`);
    if (mode === 'provider') {
      throw new BadRequestException('SMS delivery is not configured.');
    }
    return mode === 'response' ? { sent: true, devCode: code } : { sent: true };
  }

  @Post('account/phone/confirm')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async confirmPhone(@Req() req: { user: AuthUser }, @Body() dto: PhoneConfirmDto) {
    const user = await this.prisma.user.findUnique({ where: { id: req.user.sub } });
    const hash = createHash('sha256').update(dto.code).digest('hex');
    if (!user || user.pendingPhone !== dto.phone || user.phoneOtpHash !== hash || !user.phoneOtpExpires || user.phoneOtpExpires < new Date()) {
      throw new BadRequestException('That code is not valid.');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { phone: dto.phone, pendingPhone: null, phoneOtpHash: null, phoneOtpExpires: null },
    });
    return this.auth.publicUser(user.id);
  }

  @Patch('account/company')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async company(@Req() req: { user: AuthUser }, @Body() dto: CompanyDto) {
    assertRole(req.user, ['BUYER']);
    if (!req.user.companyId) throw new BadRequestException('No company on this account.');
    return this.prisma.company.update({
      where: { id: req.user.companyId },
      data: {
        ...(dto.name ? { name: dto.name } : {}),
        ...(dto.tradeLicence !== undefined ? { tradeLicence: dto.tradeLicence } : {}),
        ...(dto.taxId !== undefined ? { taxId: dto.taxId } : {}),
        ...(dto.city ? { city: dto.city } : {}),
      },
    });
  }

  @Get('account/team')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async team(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['BUYER']);
    const users = await this.prisma.user.findMany({
      where: { companyId: req.user.companyId || '__none__' },
      select: { id: true, name: true, email: true, phone: true, role: true },
    });
    return users;
  }

  @Get('account/addresses')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  addresses(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['BUYER']);
    return this.prisma.address.findMany({ where: { companyId: req.user.companyId || '__none__' }, orderBy: { isDefault: 'desc' } });
  }

  @Post('account/addresses')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async createAddress(@Req() req: { user: AuthUser }, @Body() dto: AddressDto) {
    assertRole(req.user, ['BUYER']);
    if (!req.user.companyId) throw new BadRequestException('No company on this account.');
    if (dto.isDefault) await this.prisma.address.updateMany({ where: { companyId: req.user.companyId }, data: { isDefault: false } });
    return this.prisma.address.create({ data: { ...dto, companyId: req.user.companyId, isDefault: Boolean(dto.isDefault) } });
  }

  @Patch('account/addresses/:id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async updateAddress(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: AddressDto) {
    assertRole(req.user, ['BUYER']);
    const row = await this.prisma.address.findFirst({ where: { id, companyId: req.user.companyId || '__none__' } });
    if (!row) throw new NotFoundException('Address not found.');
    if (dto.isDefault) await this.prisma.address.updateMany({ where: { companyId: row.companyId }, data: { isDefault: false } });
    return this.prisma.address.update({ where: { id }, data: { ...dto, isDefault: Boolean(dto.isDefault) } });
  }

  @Delete('account/addresses/:id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async deleteAddress(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    assertRole(req.user, ['BUYER']);
    const row = await this.prisma.address.findFirst({ where: { id, companyId: req.user.companyId || '__none__' } });
    if (!row) throw new NotFoundException('Address not found.');
    await this.prisma.address.delete({ where: { id } });
    return { ok: true };
  }

  @Get('account/notifications')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  notifications(@Req() req: { user: AuthUser }) {
    return this.prisma.notification.findMany({ where: { userId: req.user.sub }, orderBy: { createdAt: 'desc' } });
  }

  @Post('account/notifications/read-all')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async readAll(@Req() req: { user: AuthUser }) {
    await this.prisma.notification.updateMany({ where: { userId: req.user.sub }, data: { read: true } });
    return { ok: true };
  }

  @Post('account/notifications/:id/read')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async readOne(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() body: { read?: boolean }) {
    const row = await this.prisma.notification.findFirst({ where: { id, userId: req.user.sub } });
    if (!row) throw new NotFoundException('Notification not found.');
    return this.prisma.notification.update({ where: { id }, data: { read: body.read !== false } });
  }

  @Patch('account/preferences')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async preferences(@Req() req: { user: AuthUser }, @Body() dto: PreferencesDto) {
    const user = await this.prisma.user.findUnique({ where: { id: req.user.sub } });
    const current = (user?.preferences && typeof user.preferences === 'object' ? user.preferences : {}) as Record<string, unknown>;
    const next = { ...current, ...dto };
    await this.prisma.user.update({ where: { id: req.user.sub }, data: { preferences: next } });
    return this.auth.publicUser(req.user.sub);
  }

  @Get('account/wishlist')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async wishlist(@Req() req: { user: AuthUser }) {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId: req.user.sub },
      include: { product: { include: { priceTiers: true, category: true, factory: true } } },
    });
    return rows.map((row) => publicProduct(row.product));
  }

  @Post('account/wishlist/:productId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async save(@Req() req: { user: AuthUser }, @Param('productId') productId: string) {
    await this.prisma.wishlistItem.upsert({
      where: { userId_productId: { userId: req.user.sub, productId } },
      update: {},
      create: { userId: req.user.sub, productId },
    });
    return { ok: true };
  }

  @Delete('account/wishlist/:productId')
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  async unsave(@Req() req: { user: AuthUser }, @Param('productId') productId: string) {
    await this.prisma.wishlistItem.deleteMany({ where: { userId: req.user.sub, productId } });
    return { ok: true };
  }

  @Post('contact')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async contact(@Body() dto: ContactDto) {
    return this.prisma.contactMessage.create({ data: dto });
  }
}

@Module({ controllers: [AccountController], providers: [AccountService] })
export class AccountModule {}
