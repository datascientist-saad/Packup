import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { OrderStatus, Prisma, RfqStatus } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { AuthGuard, AuthUser, assertRole } from './auth';
import { CartModule, CartService } from './cart';
import { NotifyService } from './notify';
import { PaymentsModule, PaymentsService } from './payments';
import { evaluatePurchase, money, unitPrice } from './pricing';
import { PrismaService } from './prisma.service';

const NEXT: Record<OrderStatus, OrderStatus[]> = {
  QUOTATION: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PAYMENT', 'CANCELLED'],
  PAYMENT: ['PRODUCTION', 'CANCELLED'],
  PRODUCTION: ['READY', 'CANCELLED'],
  READY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

const productInclude = { priceTiers: true, category: true, factory: true } satisfies Prisma.ProductInclude;

@Injectable()
export class TradeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly notify: NotifyService,
    private readonly cart: CartService,
  ) {}

  private async ownsOrder(user: AuthUser, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        installments: { orderBy: { sequence: 'asc' } },
        factory: true,
        company: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found.');
    const allowed =
      user.role === 'ADMIN' ||
      (user.role === 'BUYER' && user.companyId === order.companyId) ||
      (user.role === 'FACTORY' && user.factoryId === order.factoryId);
    if (!allowed) throw new NotFoundException('Order not found.');
    return order;
  }

  presentOrder(order: Awaited<ReturnType<TradeService['ownsOrder']>>) {
    return {
      id: order.id,
      number: order.number,
      status: order.status,
      subtotal: money(order.subtotal),
      total: money(order.total),
      leadTimeDays: order.leadTimeDays,
      notes: order.notes,
      address: order.addressSnapshot,
      terms: order.termsSnapshot,
      termsFallbackReason: order.termsFallbackReason,
      createdAt: order.createdAt,
      factory: { id: order.factory.id, slug: order.factory.slug, name: order.factory.name, city: order.factory.city },
      company: userSafeCompany(order.company),
      items: order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: money(item.unitPrice),
        lineTotal: money(item.lineTotal),
      })),
      installments: order.installments.map((row) => this.payments.serializeInstallment(row)),
    };
  }

  async listOrders(user: AuthUser, status?: string, q?: string) {
    const where: Prisma.OrderWhereInput = {};
    if (user.role === 'BUYER') where.companyId = user.companyId || '__none__';
    if (user.role === 'FACTORY') where.factoryId = user.factoryId || '__none__';
    if (status && status in NEXT) where.status = status as OrderStatus;
    if (q) where.number = { contains: q, mode: 'insensitive' };
    const rows = await this.prisma.order.findMany({
      where,
      include: { items: true, installments: { orderBy: { sequence: 'asc' } }, factory: true, company: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.presentOrder(row));
  }

  async getOrder(user: AuthUser, id: string) {
    return this.presentOrder(await this.ownsOrder(user, id));
  }

  async updateStatus(user: AuthUser, id: string, to: OrderStatus) {
    const order = await this.ownsOrder(user, id);
    if (!NEXT[order.status].includes(to)) {
      throw new BadRequestException(`An order cannot move from ${order.status} to ${to}.`);
    }
    if (to === 'COMPLETED' && user.role === 'FACTORY') {
      throw new BadRequestException('The buyer confirms receipt.');
    }
    if (to === 'CANCELLED' && order.status !== 'QUOTATION' && order.status !== 'ACCEPTED' && order.status !== 'PAYMENT' && user.role !== 'ADMIN') {
      throw new BadRequestException('This order can no longer be cancelled.');
    }
    if ((to === 'PRODUCTION' || to === 'READY' || to === 'DELIVERED') && user.role === 'BUYER') {
      throw new BadRequestException('The factory updates production and delivery.');
    }

    const gating =
      to === 'PRODUCTION' ? order.installments.filter((row) => row.gate === 'PRODUCTION' && row.status !== 'PAID') : [];
    const dispatch =
      to === 'DELIVERED' ? order.installments.filter((row) => row.gate === 'DISPATCH' && row.status !== 'PAID') : [];
    const blocked = [...gating, ...dispatch];
    if (blocked.length) {
      throw new BadRequestException(
        `This step is gated until ${blocked.map((row) => row.reference).join(', ')} is paid.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { status: to } });
      const now = new Date();
      if (to === 'READY' || to === 'DELIVERED') {
        for (const row of order.installments) {
          const match =
            (to === 'READY' && (row.trigger === 'ON_READY' || row.trigger === 'DAYS_AFTER_READY')) ||
            (to === 'DELIVERED' && (row.trigger === 'ON_DELIVERY' || row.trigger === 'DAYS_AFTER_DELIVERY'));
          if (!match || row.status === 'PAID') continue;
          const dueDate =
            row.trigger === 'ON_READY' || row.trigger === 'ON_DELIVERY'
              ? now
              : new Date(now.getTime() + row.days * 24 * 60 * 60 * 1000);
          await tx.orderInstallment.update({
            where: { id: row.id },
            data: { dueDate, status: dueDate <= now ? 'DUE' : 'SCHEDULED' },
          });
        }
      }
    });

    await this.notify.company(order.companyId, `Order ${order.number}`, `Status is now ${to}.`, `/account/orders/${order.id}`);
    await this.notify.factory(order.factoryId, `Order ${order.number}`, `Status is now ${to}.`, `/factory/orders/${order.id}`);
    return this.getOrder(user, id);
  }

  async confirmReceipt(user: AuthUser, id: string) {
    assertRole(user, ['BUYER', 'ADMIN']);
    return this.updateStatus(user, id, 'COMPLETED');
  }

  async reorder(user: AuthUser, id: string) {
    assertRole(user, ['BUYER']);
    const order = await this.ownsOrder(user, id);
    for (const item of order.items) {
      if (!item.productId) continue;
      await this.cart.add(user.sub, item.productId, item.quantity);
    }
    return this.cart.get(user.sub);
  }

  private async snapshotAddress(addressId: string, companyId: string) {
    const address = await this.prisma.address.findFirst({ where: { id: addressId, companyId } });
    if (!address) throw new BadRequestException('Choose a delivery address that belongs to your company.');
    return {
      id: address.id,
      label: address.label,
      line1: address.line1,
      area: address.area,
      city: address.city,
      phone: address.phone,
    };
  }

  async previewCheckout(user: AuthUser) {
    assertRole(user, ['BUYER']);
    if (!user.companyId) throw new BadRequestException('A company is required to order.');
    const blocking = await this.payments.blockingInvoices(user.companyId);
    const cart = await this.cart.get(user.sub);
    const issues = cart.items.filter((item) => item.eligibility.mode !== 'buy').map((item) => ({
      productId: item.productId,
      name: item.product.name,
      reason: item.eligibility.reason,
    }));
    const groups = new Map<string, typeof cart.items>();
    for (const item of cart.items.filter((row) => row.eligibility.mode === 'buy')) {
      const key = item.product.factory.slug;
      groups.set(key, [...(groups.get(key) || []), item]);
    }
    const company = await this.prisma.company.findUnique({ where: { id: user.companyId } });
    if (!company) throw new BadRequestException('Company not found.');
    const bank = await this.payments.bank();
    const factories = [];
    for (const items of groups.values()) {
      const factory = await this.prisma.factory.findUnique({ where: { slug: items[0].product.factory.slug } });
      if (!factory) continue;
      const lines = items.map((item) => {
        const product = item;
        return {
          name: product.product.name,
          quantity: product.quantity,
          unitPrice: product.eligibility.unitPrice,
          lineTotal: product.eligibility.lineTotal,
        };
      });
      const total = lines.reduce((sum, line) => sum.add(line.lineTotal || 0), new Prisma.Decimal(0));
      const resolved = await this.payments.resolve(this.prisma, company, factory, total);
      factories.push({
        factory: { slug: factory.slug, name: factory.name, city: factory.city },
        leadTimeDays: Math.max(...items.map((item) => item.product.leadTimeDays)),
        items: lines,
        subtotal: money(total),
        terms: this.payments.present(resolved),
      });
    }
    const total = factories.reduce((sum, group) => sum.add(group.subtotal || 0), new Prisma.Decimal(0));
    return {
      blocked: blocking.length > 0,
      blockReason: blocking.length
        ? `You are blocked from ordering until ${blocking.map((row) => row.reference).join(', ')} is paid.`
        : null,
      blockingInvoices: blocking,
      issues,
      factories,
      total: money(total),
      bank,
    };
  }

  async checkout(user: AuthUser, addressId: string, acceptTerms: boolean) {
    assertRole(user, ['BUYER']);
    if (!acceptTerms) throw new BadRequestException('Accept the payment terms to place the order.');
    if (!user.companyId) throw new BadRequestException('A company is required to order.');
    const preview = await this.previewCheckout(user);
    if (preview.blocked) throw new BadRequestException(preview.blockReason || 'Ordering is blocked.');
    if (preview.issues.length) {
      throw new BadRequestException(preview.issues.map((issue) => `${issue.name}: ${issue.reason}`).join(' '));
    }
    if (!preview.factories.length) throw new BadRequestException('Your cart is empty.');
    const address = await this.snapshotAddress(addressId, user.companyId);
    const cart = await this.cart.get(user.sub);
    const buyable = cart.items.filter((item) => item.eligibility.mode === 'buy');

    const orders = await this.prisma.$transaction(async (tx) => {
      const created = [];
      const byFactory = new Map<string, typeof buyable>();
      for (const item of buyable) {
        const factory = await tx.factory.findUnique({ where: { slug: item.product.factory.slug } });
        if (!factory) continue;
        const list = byFactory.get(factory.id) || [];
        list.push(item);
        byFactory.set(factory.id, list);
      }
      for (const [factoryId, items] of byFactory) {
        const full = await Promise.all(
          items.map(async (item) => {
            const product = await tx.product.findUnique({ where: { id: item.productId }, include: productInclude });
            if (!product) throw new BadRequestException('A product in your cart is no longer available.');
            const check = evaluatePurchase(product, item.quantity);
            if (check.mode !== 'buy') throw new BadRequestException(`${product.name}: ${check.reason}`);
            const price = unitPrice(product, item.quantity);
            if (!price) throw new BadRequestException(`${product.name} cannot be bought directly.`);
            return { product, quantity: item.quantity, unit: price };
          }),
        );
        created.push(await this.createDirectOrder(tx, user.companyId as string, factoryId, full, address));
      }
      await tx.cartItem.deleteMany({ where: { cart: { userId: user.sub } } });
      return created;
    });

    for (const order of orders) {
      await this.notify.company(order.companyId, 'Order placed', `${order.number} is confirmed.`, `/account/orders/${order.id}`);
      await this.notify.factory(order.factoryId, 'New order', `${order.number} is ready for payment.`, `/factory/orders/${order.id}`);
    }
    return { orders: await Promise.all(orders.map((order) => this.getOrder(user, order.id))) };
  }

  private async createDirectOrder(
    tx: Prisma.TransactionClient,
    companyId: string,
    factoryId: string,
    lines: Array<{ product: Prisma.ProductGetPayload<{ include: typeof productInclude }>; quantity: number; unit: Prisma.Decimal }>,
    address: Record<string, unknown>,
  ) {
    const company = await tx.company.findUnique({ where: { id: companyId } });
    const factory = await tx.factory.findUnique({ where: { id: factoryId } });
    if (!company || !factory) throw new BadRequestException('Could not place this order.');
    const total = lines.reduce((sum, line) => sum.add(line.unit.mul(line.quantity)), new Prisma.Decimal(0));
    const resolved = await this.payments.resolve(tx, company, factory, total);
    const rfqCount = await tx.rfq.count();
    const orderCount = await tx.order.count();
    const reference = `RFQ-${1000 + rfqCount + 1}`;
    const number = `PU-${10000 + orderCount + 1}`;
    const rfq = await tx.rfq.create({
      data: {
        reference,
        companyId,
        status: 'ACCEPTED',
        notes: 'Direct purchase',
        addressId: typeof address.id === 'string' ? address.id : undefined,
        items: {
          create: lines.map((line) => ({
            productId: line.product.id,
            name: line.product.name,
            quantity: line.quantity,
          })),
        },
      },
      include: { items: true },
    });
    const quotation = await tx.quotation.create({
      data: {
        rfqId: rfq.id,
        factoryId,
        status: 'ACCEPTED',
        total,
        leadTimeDays: Math.max(...lines.map((line) => line.product.leadTimeDays)),
        notes: 'Accepted at list price',
        items: {
          create: lines.map((line, index) => ({
            rfqItemId: rfq.items[index]?.id,
            productId: line.product.id,
            name: line.product.name,
            quantity: line.quantity,
            unitPrice: line.unit,
          })),
        },
      },
    });
    const dueNow = resolved.lines.some((line) => line.initialStatus === 'DUE');
    const order = await tx.order.create({
      data: {
        number,
        companyId,
        factoryId,
        status: dueNow ? 'PAYMENT' : 'ACCEPTED',
        subtotal: total,
        total,
        leadTimeDays: Math.max(...lines.map((line) => line.product.leadTimeDays)),
        addressSnapshot: address as Prisma.InputJsonValue,
        termsSnapshot: this.payments.present(resolved) as unknown as Prisma.InputJsonValue,
        termsFallbackReason: resolved.fallbackReason,
        rfqId: rfq.id,
        quotationId: quotation.id,
        items: {
          create: lines.map((line) => ({
            productId: line.product.id,
            name: line.product.name,
            quantity: line.quantity,
            unitPrice: line.unit,
            lineTotal: line.unit.mul(line.quantity),
          })),
        },
      },
    });
    await this.payments.writeInstallments(tx, order.id, order.number, resolved);
    return order;
  }

  async createRfq(
    user: AuthUser,
    input: { items: Array<{ productId?: string; name?: string; quantity: number; notes?: string }>; notes?: string; requiredBy?: string; addressId?: string },
  ) {
    assertRole(user, ['BUYER']);
    if (!user.companyId) throw new BadRequestException('A company is required to request a quote.');
    if (!input.items?.length) throw new BadRequestException('Add at least one line.');
    const blocking = await this.payments.blockingInvoices(user.companyId);
    if (blocking.length) {
      throw new BadRequestException(`You are blocked from new requests until ${blocking[0].reference} is paid.`);
    }
    const rows = [];
    for (const item of input.items) {
      if (item.quantity < 1) throw new BadRequestException('Quantity must be at least 1.');
      if (item.productId) {
        const product = await this.prisma.product.findUnique({ where: { id: item.productId } });
        if (!product || !product.active) throw new BadRequestException('One of the products is not available.');
        if (item.quantity < product.moq) {
          throw new BadRequestException(`${product.name} has a minimum of ${product.moq}.`);
        }
        rows.push({ productId: product.id, name: product.name, quantity: item.quantity, notes: item.notes, factoryId: product.factoryId });
      } else if (item.name) {
        rows.push({ name: item.name, quantity: item.quantity, notes: item.notes, factoryId: null as string | null });
      } else {
        throw new BadRequestException('Each line needs a product or a name.');
      }
    }
    const count = await this.prisma.rfq.count();
    const rfq = await this.prisma.rfq.create({
      data: {
        reference: `RFQ-${1000 + count + 1}`,
        companyId: user.companyId,
        notes: input.notes,
        requiredBy: input.requiredBy ? new Date(input.requiredBy) : undefined,
        addressId: input.addressId,
        items: { create: rows.map(({ factoryId: _factoryId, ...row }) => row) },
      },
    });
    const factoryIds = [...new Set(rows.map((row) => row.factoryId).filter((id): id is string => Boolean(id)))];
    for (const factoryId of factoryIds) {
      await this.notify.factory(factoryId, 'New quote request', `${rfq.reference} is waiting for a price.`, `/factory/rfqs/${rfq.id}`);
    }
    return this.getRfq(user, rfq.id);
  }

  async listRfqs(user: AuthUser) {
    if (user.role === 'BUYER') {
      const rows = await this.prisma.rfq.findMany({
        where: { companyId: user.companyId || '__none__' },
        include: rfqInclude,
        orderBy: { createdAt: 'desc' },
      });
      return Promise.all(rows.map((row) => this.presentRfq(row, user)));
    }
    if (user.role === 'FACTORY') {
      const rows = await this.prisma.rfq.findMany({
        where: {
          OR: [
            { items: { some: { product: { factoryId: user.factoryId || '__none__' } } } },
            { items: { some: { productId: null } } },
            { quotations: { some: { factoryId: user.factoryId || '__none__' } } },
          ],
        },
        include: rfqInclude,
        orderBy: { createdAt: 'desc' },
      });
      return Promise.all(rows.map((row) => this.presentRfq(row, user)));
    }
    const rows = await this.prisma.rfq.findMany({ include: rfqInclude, orderBy: { createdAt: 'desc' } });
    return Promise.all(rows.map((row) => this.presentRfq(row, user)));
  }

  async getRfq(user: AuthUser, id: string) {
    const rfq = await this.prisma.rfq.findUnique({ where: { id }, include: rfqInclude });
    if (!rfq) throw new NotFoundException('Request not found.');
    if (user.role === 'BUYER' && rfq.companyId !== user.companyId) throw new NotFoundException('Request not found.');
    if (user.role === 'FACTORY') {
      const visible = rfq.items.some((item) => !item.productId || item.product?.factoryId === user.factoryId) || rfq.quotations.some((quote) => quote.factoryId === user.factoryId);
      if (!visible) throw new NotFoundException('Request not found.');
    }
    return this.presentRfq(rfq, user);
  }

  private async presentRfq(
    rfq: Prisma.RfqGetPayload<{ include: typeof rfqInclude }>,
    user: AuthUser,
  ) {
    const quotes =
      user.role === 'FACTORY' ? rfq.quotations.filter((quote) => quote.factoryId === user.factoryId) : rfq.quotations;
    const presented = [];
    for (const quote of quotes) {
      let terms = null;
      if (user.role !== 'FACTORY') {
        const company = await this.prisma.company.findUnique({ where: { id: rfq.companyId } });
        if (company) {
          const resolved = await this.payments.resolve(this.prisma, company, quote.factory, quote.total);
          terms = this.payments.present(resolved);
        }
      }
      presented.push({
        id: quote.id,
        status: quote.status,
        total: money(quote.total),
        leadTimeDays: quote.leadTimeDays,
        notes: quote.notes,
        validUntil: quote.validUntil,
        factory: { slug: quote.factory.slug, name: quote.factory.name, city: quote.factory.city, verified: quote.factory.verified },
        items: quote.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPrice: money(item.unitPrice),
          lineTotal: money(item.unitPrice.mul(item.quantity)),
        })),
        terms,
      });
    }
    return {
      id: rfq.id,
      reference: rfq.reference,
      status: rfq.status,
      notes: rfq.notes,
      requiredBy: rfq.requiredBy,
      createdAt: rfq.createdAt,
      items: rfq.items.map((item) => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        notes: item.notes,
        productId: item.productId,
        productSlug: item.product?.slug,
      })),
      quotations: presented,
    };
  }

  async quote(
    user: AuthUser,
    rfqId: string,
    input: { leadTimeDays: number; notes?: string; validDays?: number; items: Array<{ rfqItemId: string; unitPrice: string }> },
  ) {
    assertRole(user, ['FACTORY']);
    if (!user.factoryId) throw new BadRequestException('No factory on this account.');
    const rfq = await this.prisma.rfq.findUnique({ where: { id: rfqId }, include: { items: true, quotations: true } });
    if (!rfq || (rfq.status !== 'OPEN' && rfq.status !== 'QUOTED')) throw new NotFoundException('This request is not open.');
    if (rfq.quotations.some((row) => row.factoryId === user.factoryId)) {
      throw new BadRequestException('You already sent a quote on this request.');
    }
    const priced = rfq.items.map((item) => {
      const incoming = input.items.find((row) => row.rfqItemId === item.id);
      if (!incoming) throw new BadRequestException(`Price every line. Missing ${item.name}.`);
      const unit = new Prisma.Decimal(incoming.unitPrice);
      if (unit.lessThan(0)) throw new BadRequestException('Prices cannot be negative.');
      return { item, unit };
    });
    const total = priced.reduce((sum, row) => sum.add(row.unit.mul(row.item.quantity)), new Prisma.Decimal(0));
    await this.prisma.quotation.create({
      data: {
        rfqId,
        factoryId: user.factoryId,
        total,
        leadTimeDays: input.leadTimeDays,
        notes: input.notes,
        validUntil: new Date(Date.now() + (input.validDays || 14) * 24 * 60 * 60 * 1000),
        items: {
          create: priced.map((row) => ({
            rfqItemId: row.item.id,
            productId: row.item.productId,
            name: row.item.name,
            quantity: row.item.quantity,
            unitPrice: row.unit,
          })),
        },
      },
    });
    const nextStatus: RfqStatus = 'QUOTED';
    await this.prisma.rfq.update({ where: { id: rfqId }, data: { status: nextStatus } });
    await this.notify.company(rfq.companyId, 'Quote received', `A factory priced ${rfq.reference}.`, `/account/quotes/${rfq.id}`);
    return this.getRfq(user, rfqId);
  }

  async acceptQuote(user: AuthUser, quotationId: string, addressId: string) {
    assertRole(user, ['BUYER']);
    if (!user.companyId) throw new BadRequestException('A company is required.');
    const blocking = await this.payments.blockingInvoices(user.companyId);
    if (blocking.length) throw new BadRequestException(`You are blocked until ${blocking[0].reference} is paid.`);
    const quote = await this.prisma.quotation.findUnique({
      where: { id: quotationId },
      include: { items: true, rfq: true, factory: true },
    });
    if (!quote || quote.rfq.companyId !== user.companyId) throw new NotFoundException('Quote not found.');
    if (quote.status !== 'PENDING') throw new BadRequestException('This quote can no longer be accepted.');
    if (quote.validUntil && quote.validUntil < new Date()) throw new BadRequestException('This quote has expired.');
    const address = await this.snapshotAddress(addressId, user.companyId);
    const order = await this.prisma.$transaction(async (tx) => {
      const company = await tx.company.findUnique({ where: { id: user.companyId as string } });
      const factory = await tx.factory.findUnique({ where: { id: quote.factoryId } });
      if (!company || !factory) throw new BadRequestException('Could not accept this quote.');
      const resolved = await this.payments.resolve(tx, company, factory, quote.total);
      const orderCount = await tx.order.count();
      const number = `PU-${10000 + orderCount + 1}`;
      const dueNow = resolved.lines.some((line) => line.initialStatus === 'DUE');
      const created = await tx.order.create({
        data: {
          number,
          companyId: company.id,
          factoryId: factory.id,
          status: dueNow ? 'PAYMENT' : 'ACCEPTED',
          subtotal: quote.total,
          total: quote.total,
          leadTimeDays: quote.leadTimeDays,
          addressSnapshot: address as Prisma.InputJsonValue,
          termsSnapshot: this.payments.present(resolved) as unknown as Prisma.InputJsonValue,
          termsFallbackReason: resolved.fallbackReason,
          rfqId: quote.rfqId,
          quotationId: quote.id,
          items: {
            create: quote.items.map((item) => ({
              productId: item.productId,
              name: item.name,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              lineTotal: item.unitPrice.mul(item.quantity),
            })),
          },
        },
      });
      await this.payments.writeInstallments(tx, created.id, created.number, resolved);
      await tx.quotation.update({ where: { id: quote.id }, data: { status: 'ACCEPTED' } });
      await tx.quotation.updateMany({
        where: { rfqId: quote.rfqId, id: { not: quote.id }, status: 'PENDING' },
        data: { status: 'REJECTED' },
      });
      await tx.rfq.update({ where: { id: quote.rfqId }, data: { status: 'ACCEPTED' } });
      return created;
    });
    await this.notify.factory(quote.factoryId, 'Quote accepted', `${quote.rfq.reference} became ${order.number}.`, `/factory/orders/${order.id}`);
    return this.getOrder(user, order.id);
  }
}

function userSafeCompany(company: { id: string; name: string; city: string }) {
  return { id: company.id, name: company.name, city: company.city };
}

const rfqInclude = {
  items: { include: { product: true } },
  quotations: { include: { items: true, factory: true } },
} satisfies Prisma.RfqInclude;

class CheckoutDto {
  @IsString()
  addressId!: string;

  @IsBoolean()
  acceptTerms!: boolean;
}

class RfqLineDto {
  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

class RfqDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RfqLineDto)
  items!: RfqLineDto[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  requiredBy?: string;

  @IsOptional()
  @IsString()
  addressId?: string;
}

class QuoteLineDto {
  @IsString()
  rfqItemId!: string;

  @IsString()
  unitPrice!: string;
}

class QuoteDto {
  @IsInt()
  @Min(1)
  leadTimeDays!: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsInt()
  validDays?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteLineDto)
  items!: QuoteLineDto[];
}

class AcceptDto {
  @IsString()
  addressId!: string;
}

class StatusDto {
  @IsString()
  status!: OrderStatus;
}

@ApiTags('trade')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller()
export class TradeController {
  constructor(private readonly trade: TradeService) {}

  @Get('checkout/preview')
  preview(@Req() req: { user: AuthUser }) {
    return this.trade.previewCheckout(req.user);
  }

  @Post('checkout')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  checkout(@Req() req: { user: AuthUser }, @Body() dto: CheckoutDto) {
    return this.trade.checkout(req.user, dto.addressId, dto.acceptTerms);
  }

  @Get('orders')
  orders(@Req() req: { user: AuthUser }, @Query('status') status?: string, @Query('q') q?: string) {
    return this.trade.listOrders(req.user, status, q);
  }

  @Get('orders/:id')
  order(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.trade.getOrder(req.user, id);
  }

  @Post('orders/:id/status')
  status(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: StatusDto) {
    return this.trade.updateStatus(req.user, id, dto.status);
  }

  @Post('orders/:id/confirm-receipt')
  confirm(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.trade.confirmReceipt(req.user, id);
  }

  @Post('orders/:id/reorder')
  reorder(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.trade.reorder(req.user, id);
  }

  @Get('rfqs')
  rfqs(@Req() req: { user: AuthUser }) {
    return this.trade.listRfqs(req.user);
  }

  @Get('rfqs/:id')
  rfq(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.trade.getRfq(req.user, id);
  }

  @Post('rfqs')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  createRfq(@Req() req: { user: AuthUser }, @Body() dto: RfqDto) {
    return this.trade.createRfq(req.user, dto);
  }

  @Post('rfqs/:id/quote')
  quote(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: QuoteDto) {
    return this.trade.quote(req.user, id, dto);
  }

  @Post('quotations/:id/accept')
  accept(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: AcceptDto) {
    return this.trade.acceptQuote(req.user, id, dto.addressId);
  }
}

@Module({
  imports: [PaymentsModule, CartModule],
  controllers: [TradeController],
  providers: [TradeService],
  exports: [TradeService],
})
export class TradeModule {}
