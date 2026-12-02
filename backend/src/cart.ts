import { Body, Controller, Delete, Get, Injectable, Module, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { IsArray, IsInt, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { AuthGuard, AuthUser } from './auth';
import { publicProduct } from './catalog';
import { evaluatePurchase } from './pricing';
import { PrismaService } from './prisma.service';

const include = { priceTiers: true, category: true, factory: true } satisfies Prisma.ProductInclude;

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensure(userId: string) {
    return this.prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  async get(userId: string) {
    const cart = await this.ensure(userId);
    const items = await this.prisma.cartItem.findMany({
      where: { cartId: cart.id },
      include: { product: { include } },
    });
    return {
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        product: publicProduct(item.product),
        eligibility: evaluatePurchase(item.product, item.quantity),
      })),
    };
  }

  async add(userId: string, productId: string, quantity: number) {
    const cart = await this.ensure(userId);
    const existing = await this.prisma.cartItem.findUnique({ where: { cartId_productId: { cartId: cart.id, productId } } });
    const next = (existing?.quantity ?? 0) + quantity;
    await this.prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      update: { quantity: next },
      create: { cartId: cart.id, productId, quantity: next },
    });
    return this.get(userId);
  }

  async setQty(userId: string, itemId: string, quantity: number) {
    const cart = await this.ensure(userId);
    const item = await this.prisma.cartItem.findFirst({ where: { id: itemId, cartId: cart.id } });
    if (!item) return this.get(userId);
    if (quantity <= 0) {
      await this.prisma.cartItem.delete({ where: { id: item.id } });
    } else {
      await this.prisma.cartItem.update({ where: { id: item.id }, data: { quantity } });
    }
    return this.get(userId);
  }

  async remove(userId: string, itemId: string) {
    const cart = await this.ensure(userId);
    await this.prisma.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
    return this.get(userId);
  }

  async merge(userId: string, items: Array<{ productId: string; quantity: number }>) {
    for (const item of items) {
      if (!item.productId || item.quantity <= 0) continue;
      const product = await this.prisma.product.findUnique({ where: { id: item.productId } });
      if (!product) continue;
      await this.add(userId, item.productId, item.quantity);
    }
    return this.get(userId);
  }
}

class AddItemDto {
  @IsString()
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

class QtyDto {
  @IsInt()
  @Min(0)
  quantity!: number;
}

class MergeItemDto {
  @IsString()
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

class MergeDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MergeItemDto)
  items!: MergeItemDto[];
}

@ApiTags('cart')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  get(@Req() req: { user: AuthUser }) {
    return this.cart.get(req.user.sub);
  }

  @Post('items')
  add(@Req() req: { user: AuthUser }, @Body() dto: AddItemDto) {
    return this.cart.add(req.user.sub, dto.productId, dto.quantity);
  }

  @Patch('items/:id')
  qty(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: QtyDto) {
    return this.cart.setQty(req.user.sub, id, dto.quantity);
  }

  @Delete('items/:id')
  remove(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.cart.remove(req.user.sub, id);
  }

  @Post('merge')
  merge(@Req() req: { user: AuthUser }, @Body() dto: MergeDto) {
    return this.cart.merge(req.user.sub, dto.items || []);
  }
}

@Module({
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
