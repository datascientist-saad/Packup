import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, StockStatus } from '@prisma/client';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { AuthGuard, AuthUser, assertRole } from './auth';
import { publicProduct } from './catalog';
import { PrismaService } from './prisma.service';

class FactorySettingsDto {
  @IsOptional() @IsBoolean() acceptsDeferredPayment?: boolean;
  @IsOptional() @IsString() maxDeferredExposure?: string;
  @IsOptional() @IsBoolean() acceptsDirectPurchase?: boolean;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() descriptionAr?: string;
  @IsOptional() @IsString() capabilities?: string;
  @IsOptional() @IsString() certifications?: string;
  @IsOptional() @IsInt() leadTimeDays?: number;
}

class ProductDto {
  @IsString() name!: string;
  @IsString() nameAr!: string;
  @IsString() description!: string;
  @IsString() descriptionAr!: string;
  @IsString() categoryId!: string;
  @IsInt() @Min(1) moq!: number;
  @IsOptional() @IsString() price?: string;
  @IsOptional() @IsInt() directPurchaseThreshold?: number;
  @IsInt() leadTimeDays!: number;
  @IsOptional() @IsString() material?: string;
  @IsOptional() @IsString() stockStatus?: StockStatus;
  @IsOptional() @IsBoolean() active?: boolean;
}

class ThemeDto {
  @IsOptional() @IsString() primaryColor?: string;
  @IsOptional() @IsString() inkColor?: string;
  @IsOptional() @IsString() paperColor?: string;
  @IsOptional() @IsString() bankName?: string;
  @IsOptional() @IsString() accountName?: string;
  @IsOptional() @IsString() iban?: string;
}

class BannerDto {
  @IsString() title!: string;
  @IsOptional() @IsString() titleAr?: string;
  @IsOptional() @IsString() href?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsInt() sortOrder?: number;
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 48) || 'product';
}

@ApiTags('factory')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('factory')
export class FactoryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('settings')
  async settings(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['FACTORY']);
    const factory = await this.prisma.factory.findUnique({ where: { id: req.user.factoryId || '__none__' } });
    if (!factory) throw new NotFoundException('Factory not found.');
    return {
      ...factory,
      maxDeferredExposure: factory.maxDeferredExposure.toFixed(2),
    };
  }

  @Patch('settings')
  async updateSettings(@Req() req: { user: AuthUser }, @Body() dto: FactorySettingsDto) {
    assertRole(req.user, ['FACTORY']);
    if (!req.user.factoryId) throw new NotFoundException('Factory not found.');
    const factory = await this.prisma.factory.update({
      where: { id: req.user.factoryId },
      data: {
        ...(dto.acceptsDeferredPayment !== undefined ? { acceptsDeferredPayment: dto.acceptsDeferredPayment } : {}),
        ...(dto.maxDeferredExposure !== undefined ? { maxDeferredExposure: new Prisma.Decimal(dto.maxDeferredExposure) } : {}),
        ...(dto.acceptsDirectPurchase !== undefined ? { acceptsDirectPurchase: dto.acceptsDirectPurchase } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.descriptionAr !== undefined ? { descriptionAr: dto.descriptionAr } : {}),
        ...(dto.capabilities !== undefined ? { capabilities: dto.capabilities } : {}),
        ...(dto.certifications !== undefined ? { certifications: dto.certifications } : {}),
        ...(dto.leadTimeDays !== undefined ? { leadTimeDays: dto.leadTimeDays } : {}),
      },
    });
    return { ...factory, maxDeferredExposure: factory.maxDeferredExposure.toFixed(2) };
  }

  @Get('products')
  async products(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['FACTORY']);
    const rows = await this.prisma.product.findMany({
      where: { factoryId: req.user.factoryId || '__none__' },
      include: { priceTiers: true, category: true, factory: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(publicProduct);
  }

  @Post('products')
  async createProduct(@Req() req: { user: AuthUser }, @Body() dto: ProductDto) {
    assertRole(req.user, ['FACTORY']);
    if (!req.user.factoryId) throw new NotFoundException('Factory not found.');
    const product = await this.prisma.product.create({
      data: {
        slug: `${slugify(dto.name)}-${Date.now().toString(36)}`,
        name: dto.name,
        nameAr: dto.nameAr,
        description: dto.description,
        descriptionAr: dto.descriptionAr,
        categoryId: dto.categoryId,
        factoryId: req.user.factoryId,
        moq: dto.moq,
        price: dto.price ? new Prisma.Decimal(dto.price) : null,
        directPurchaseThreshold: dto.directPurchaseThreshold ?? null,
        leadTimeDays: dto.leadTimeDays,
        material: dto.material,
        stockStatus: dto.stockStatus || 'available',
        active: dto.active !== false,
        imageUrl: '/images/mailer.svg',
      },
      include: { priceTiers: true, category: true, factory: true },
    });
    return publicProduct(product);
  }

  @Patch('products/:id')
  async updateProduct(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: ProductDto) {
    assertRole(req.user, ['FACTORY']);
    const existing = await this.prisma.product.findFirst({ where: { id, factoryId: req.user.factoryId || '__none__' } });
    if (!existing) throw new NotFoundException('Product not found.');
    const product = await this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        nameAr: dto.nameAr,
        description: dto.description,
        descriptionAr: dto.descriptionAr,
        categoryId: dto.categoryId,
        moq: dto.moq,
        price: dto.price ? new Prisma.Decimal(dto.price) : null,
        directPurchaseThreshold: dto.directPurchaseThreshold ?? null,
        leadTimeDays: dto.leadTimeDays,
        material: dto.material,
        stockStatus: dto.stockStatus || existing.stockStatus,
        active: dto.active !== false,
      },
      include: { priceTiers: true, category: true, factory: true },
    });
    return publicProduct(product);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('settings')
  async settings(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['ADMIN']);
    return (await this.prisma.siteSettings.findUnique({ where: { id: 'default' } })) || {};
  }

  @Patch('settings')
  async updateSettings(@Req() req: { user: AuthUser }, @Body() dto: ThemeDto) {
    assertRole(req.user, ['ADMIN']);
    return this.prisma.siteSettings.upsert({
      where: { id: 'default' },
      update: dto,
      create: { id: 'default', ...dto },
    });
  }

  @Get('banners')
  banners(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['ADMIN']);
    return this.prisma.banner.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  @Post('banners')
  createBanner(@Req() req: { user: AuthUser }, @Body() dto: BannerDto) {
    assertRole(req.user, ['ADMIN']);
    return this.prisma.banner.create({ data: { ...dto, active: dto.active !== false, sortOrder: dto.sortOrder ?? 0 } });
  }

  @Patch('banners/:id')
  async updateBanner(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: BannerDto) {
    assertRole(req.user, ['ADMIN']);
    const row = await this.prisma.banner.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Banner not found.');
    return this.prisma.banner.update({ where: { id }, data: dto });
  }

  @Delete('banners/:id')
  async deleteBanner(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    assertRole(req.user, ['ADMIN']);
    await this.prisma.banner.delete({ where: { id } });
    return { ok: true };
  }

  @Get('summary')
  async summary(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['ADMIN']);
    const [companies, factories, orders, proofs] = await Promise.all([
      this.prisma.company.count(),
      this.prisma.factory.count(),
      this.prisma.order.count(),
      this.prisma.orderInstallment.count({ where: { status: 'PROOF_SUBMITTED' } }),
    ]);
    return { companies, factories, orders, proofs };
  }
}

@Module({ controllers: [FactoryController, AdminController] })
export class PortalsModule {}
