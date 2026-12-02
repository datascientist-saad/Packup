import { Body, Controller, Get, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsString, Min, ValidateNested } from 'class-validator';
import { ApiTags } from '@nestjs/swagger';
import { Prisma, StockStatus } from '@prisma/client';
import { evaluatePurchase, money } from './pricing';
import { PrismaService } from './prisma.service';

const include = { priceTiers: true, category: true, factory: true } satisfies Prisma.ProductInclude;
type ProductRow = Prisma.ProductGetPayload<{ include: typeof include }>;

export function publicFactory(factory: {
  slug: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  city: string;
  verified: boolean;
  logoUrl: string | null;
  capabilities: string;
  certifications: string | null;
  leadTimeDays: number;
  acceptsDirectPurchase: boolean;
  acceptsDeferredPayment?: boolean;
}) {
  return {
    slug: factory.slug,
    name: factory.name,
    nameAr: factory.nameAr,
    description: factory.description,
    descriptionAr: factory.descriptionAr,
    city: factory.city,
    verified: factory.verified,
    logoUrl: factory.logoUrl,
    capabilities: factory.capabilities,
    certifications: factory.certifications,
    leadTimeDays: factory.leadTimeDays,
    acceptsDirectPurchase: factory.acceptsDirectPurchase,
    acceptsDeferredPayment: factory.acceptsDeferredPayment ?? false,
  };
}

export function publicProduct(product: ProductRow) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    nameAr: product.nameAr,
    description: product.description,
    descriptionAr: product.descriptionAr,
    imageUrl: product.imageUrl,
    images: product.images,
    material: product.material,
    dimensions: product.dimensions,
    colour: product.colour,
    industry: product.industry,
    moq: product.moq,
    price: money(product.price),
    directPurchaseThreshold: product.directPurchaseThreshold,
    leadTimeDays: product.leadTimeDays,
    stockStatus: product.stockStatus,
    featured: product.featured,
    active: product.active,
    priceTiers: [...product.priceTiers]
      .sort((a, b) => a.minQty - b.minQty)
      .map((tier) => ({ minQty: tier.minQty, price: money(tier.price) })),
    category: { slug: product.category.slug, name: product.category.name, nameAr: product.category.nameAr },
    factory: {
      slug: product.factory.slug,
      name: product.factory.name,
      nameAr: product.factory.nameAr,
      city: product.factory.city,
      verified: product.factory.verified,
      leadTimeDays: product.factory.leadTimeDays,
      acceptsDirectPurchase: product.factory.acceptsDirectPurchase,
    },
  };
}

class PriceLineDto {
  @IsString()
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

class PriceDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PriceLineDto)
  items!: PriceLineDto[];
}

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('home')
  async home() {
    const [categories, featured, factories, banners, settings] = await Promise.all([
      this.prisma.category.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.product.findMany({
        where: { active: true, featured: true },
        include,
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.prisma.factory.findMany({ where: { verified: true }, orderBy: { name: 'asc' }, take: 4 }),
      this.prisma.banner.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.siteSettings.findUnique({ where: { id: 'default' } }),
    ]);
    return {
      categories,
      featured: featured.map(publicProduct),
      factories: factories.map(publicFactory),
      banners,
      settings: settings && {
        primaryColor: settings.primaryColor,
        inkColor: settings.inkColor,
        paperColor: settings.paperColor,
      },
    };
  }

  @Get('categories')
  categories() {
    return this.prisma.category.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  @Get('products')
  async products(@Query() query: Record<string, string | undefined>) {
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(48, Math.max(1, Number(query.pageSize || 12)));
    const where: Prisma.ProductWhereInput = { active: true };

    if (query.ids) where.id = { in: query.ids.split(',').map((id) => id.trim()).filter(Boolean).slice(0, 50) };
    if (query.category) where.category = { slug: query.category };
    if (query.factory) where.factory = { slug: query.factory };
    if (query.material) where.material = { equals: query.material, mode: 'insensitive' };
    if (query.industry) where.industry = query.industry;
    if (query.stock && ['available', 'limited', 'out_of_stock'].includes(query.stock)) {
      where.stockStatus = query.stock as StockStatus;
    }
    if (query.instant === 'true') {
      where.price = { not: null };
      where.directPurchaseThreshold = { not: null };
    }
    if (query.instant === 'false') {
      where.OR = [{ price: null }, { directPurchaseThreshold: null }];
    }
    if (query.minPrice || query.maxPrice) {
      where.price = {
        ...(typeof where.price === 'object' && where.price ? where.price : {}),
        ...(query.minPrice ? { gte: query.minPrice } : {}),
        ...(query.maxPrice ? { lte: query.maxPrice } : {}),
      };
    }
    if (query.minMoq || query.maxMoq) {
      where.moq = {
        ...(query.minMoq ? { gte: Number(query.minMoq) } : {}),
        ...(query.maxMoq ? { lte: Number(query.maxMoq) } : {}),
      };
    }
    if (query.maxLead) where.leadTimeDays = { lte: Number(query.maxLead) };
    if (query.q) {
      where.AND = [
        {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            { nameAr: { contains: query.q, mode: 'insensitive' } },
            { description: { contains: query.q, mode: 'insensitive' } },
            { material: { contains: query.q, mode: 'insensitive' } },
            { factory: { name: { contains: query.q, mode: 'insensitive' } } },
          ],
        },
      ];
    }

    const orderBy: Prisma.ProductOrderByWithRelationInput =
      query.sort === 'price_asc'
        ? { price: { sort: 'asc', nulls: 'last' } }
        : query.sort === 'price_desc'
          ? { price: { sort: 'desc', nulls: 'last' } }
          : query.sort === 'moq'
            ? { moq: 'asc' }
            : query.sort === 'lead'
              ? { leadTimeDays: 'asc' }
              : { createdAt: 'desc' };

    const [total, rows, categories, factories, materials] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({ where, include, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.category.findMany({
        orderBy: { sortOrder: 'asc' },
        include: { _count: { select: { products: { where: { active: true } } } } },
      }),
      this.prisma.factory.findMany({
        orderBy: { name: 'asc' },
        include: { _count: { select: { products: { where: { active: true } } } } },
      }),
      this.prisma.product.findMany({
        where: { active: true, material: { not: null } },
        select: { material: true },
        distinct: ['material'],
      }),
    ]);

    return {
      items: rows.map(publicProduct),
      total,
      page,
      pageSize,
      facets: {
        categories: categories.map((category) => ({
          slug: category.slug,
          name: category.name,
          nameAr: category.nameAr,
          count: category._count.products,
        })),
        factories: factories.map((factory) => ({
          slug: factory.slug,
          name: factory.name,
          count: factory._count.products,
        })),
        materials: materials.map((row) => row.material).filter(Boolean),
      },
    };
  }

  @Get('products/:slug/eligibility')
  async eligibility(@Param('slug') slug: string, @Query('qty') qty?: string) {
    const product = await this.prisma.product.findUnique({ where: { slug }, include });
    if (!product) throw new NotFoundException('Product not found.');
    const quantity = Math.max(1, Number(qty || product.moq));
    return { quantity, ...evaluatePurchase(product, quantity) };
  }

  @Get('products/:slug')
  async product(@Param('slug') slug: string) {
    const product = await this.prisma.product.findUnique({ where: { slug }, include });
    if (!product || !product.active) throw new NotFoundException('Product not found.');
    const related = await this.prisma.product.findMany({
      where: { active: true, categoryId: product.categoryId, id: { not: product.id } },
      include,
      take: 4,
    });
    return { ...publicProduct(product), related: related.map(publicProduct) };
  }

  @Get('factories/:slug')
  async factory(@Param('slug') slug: string) {
    const factory = await this.prisma.factory.findUnique({
      where: { slug },
      include: { products: { where: { active: true }, include, take: 24 } },
    });
    if (!factory) throw new NotFoundException('Supplier not found.');
    return { ...publicFactory(factory), products: factory.products.map(publicProduct) };
  }

  @Get('factories')
  async factories() {
    const rows = await this.prisma.factory.findMany({ orderBy: { name: 'asc' } });
    return rows.map(publicFactory);
  }

  @Get('search/suggest')
  async suggest(@Query('q') q?: string) {
    const term = (q || '').trim();
    if (term.length < 2) return { products: [], categories: [] };
    const [products, categories] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          active: true,
          OR: [
            { name: { contains: term, mode: 'insensitive' } },
            { nameAr: { contains: term, mode: 'insensitive' } },
            { factory: { name: { contains: term, mode: 'insensitive' } } },
          ],
        },
        include,
        take: 6,
      }),
      this.prisma.category.findMany({
        where: { OR: [{ name: { contains: term, mode: 'insensitive' } }, { nameAr: { contains: term, mode: 'insensitive' } }] },
        take: 4,
      }),
    ]);
    return {
      products: products.map((product) => ({
        slug: product.slug,
        name: product.name,
        nameAr: product.nameAr,
        category: product.category.name,
        imageUrl: product.imageUrl,
      })),
      categories: categories.map((category) => ({ slug: category.slug, name: category.name, nameAr: category.nameAr })),
    };
  }

  @Get('search')
  async search(@Query('q') q?: string) {
    const term = (q || '').trim();
    if (term.length < 2) return { items: [], total: 0 };
    try {
      const ids = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT p.id
        FROM "Product" p
        JOIN "Factory" f ON f.id = p."factoryId"
        WHERE p.active = true
          AND (
            to_tsvector('simple',
              coalesce(p.name, '') || ' ' ||
              coalesce(p."nameAr", '') || ' ' ||
              coalesce(p.description, '') || ' ' ||
              coalesce(p.material, '') || ' ' ||
              coalesce(f.name, '')
            ) @@ plainto_tsquery('simple', ${term})
            OR f.name ILIKE ${'%' + term + '%'}
            OR p.name ILIKE ${'%' + term + '%'}
          )
        LIMIT 48
      `;
      const rows = await this.prisma.product.findMany({ where: { id: { in: ids.map((row) => row.id) } }, include });
      return { items: rows.map(publicProduct), total: rows.length };
    } catch {
      const rows = await this.prisma.product.findMany({
        where: {
          active: true,
          OR: [
            { name: { contains: term, mode: 'insensitive' } },
            { description: { contains: term, mode: 'insensitive' } },
            { factory: { name: { contains: term, mode: 'insensitive' } } },
          ],
        },
        include,
        take: 48,
      });
      return { items: rows.map(publicProduct), total: rows.length };
    }
  }

  @Post('pricing')
  async pricing(@Body() dto: PriceDto) {
    const ids = dto.items.map((item) => item.productId);
    const products = await this.prisma.product.findMany({ where: { id: { in: ids } }, include });
    const byId = new Map(products.map((product) => [product.id, product]));
    return {
      items: dto.items
        .filter((item) => byId.has(item.productId))
        .map((item) => {
          const product = byId.get(item.productId)!;
          return {
            id: item.productId,
            productId: item.productId,
            quantity: item.quantity,
            product: publicProduct(product),
            eligibility: evaluatePurchase(product, item.quantity),
          };
        }),
    };
  }

  @Get('settings/public')
  async publicSettings() {
    const settings = await this.prisma.siteSettings.findUnique({ where: { id: 'default' } });
    return {
      primaryColor: settings?.primaryColor ?? '#F15A24',
      inkColor: settings?.inkColor ?? '#161616',
      paperColor: settings?.paperColor ?? '#F4F0E8',
      bankName: settings?.bankName ?? 'Qatar National Bank',
      accountName: settings?.accountName ?? 'PackUp W.L.L.',
      iban: settings?.iban ?? '',
    };
  }
}

@Module({ controllers: [CatalogController] })
export class CatalogModule {}
