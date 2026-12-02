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
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  Company,
  Factory,
  InstallmentStatus,
  PayGate,
  PayTrigger,
  PaymentTermsLine,
  PaymentTermsTemplate,
  Prisma,
} from '@prisma/client';
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { randomBytes } from 'crypto';
import { AuthGuard, AuthUser, assertRole } from './auth';
import { NotifyService } from './notify';
import { addDays, fromFils, money, splitByPercent, toFils } from './pricing';
import { PrismaService } from './prisma.service';

type Tx = Prisma.TransactionClient;
type TemplateWithLines = PaymentTermsTemplate & { lines: PaymentTermsLine[] };

export type ResolvedTerms = {
  templateName: string;
  deferred: boolean;
  fallbackReason: string | null;
  lines: Array<{
    label: string;
    percentage: number;
    trigger: PayTrigger;
    days: number;
    gate: PayGate;
    sortOrder: number;
    amount: Prisma.Decimal;
    dueDate: Date | null;
    initialStatus: InstallmentStatus;
  }>;
};

const PAY_IN_FULL: TemplateWithLines = {
  id: 'virtual-pay-in-full',
  name: 'Pay in full on order',
  deferred: false,
  isDefault: true,
  active: true,
  createdAt: new Date(),
  lines: [
    {
      id: 'virtual-line',
      templateId: 'virtual-pay-in-full',
      label: 'On order',
      percentage: 100,
      trigger: 'ON_ORDER',
      days: 0,
      gate: 'NONE',
      sortOrder: 0,
    },
  ],
};

function dueFor(trigger: PayTrigger, days: number, now: Date) {
  if (trigger === 'ON_ORDER') return { dueDate: now, status: 'DUE' as InstallmentStatus };
  if (trigger === 'DAYS_AFTER_ORDER') {
    const dueDate = addDays(now, days);
    return { dueDate, status: (dueDate <= now ? 'DUE' : 'SCHEDULED') as InstallmentStatus };
  }
  return { dueDate: null, status: 'SCHEDULED' as InstallmentStatus };
}

export function describeTrigger(trigger: PayTrigger, days: number) {
  switch (trigger) {
    case 'ON_ORDER':
      return 'Due when the order is placed';
    case 'DAYS_AFTER_ORDER':
      return `Due ${days} days after the order`;
    case 'ON_READY':
      return 'Due when production is ready';
    case 'DAYS_AFTER_READY':
      return `Due ${days} days after the order is ready`;
    case 'ON_DELIVERY':
      return 'Due on delivery';
    case 'DAYS_AFTER_DELIVERY':
      return `Due ${days} days after delivery`;
    default:
      return trigger;
  }
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
  ) {}

  async onModuleInit() {
    const tick = () => this.refreshOverdue().catch(() => undefined);
    await tick();
    setInterval(tick, 60 * 60 * 1000);
  }

  async refreshOverdue() {
    const now = new Date();
    const cutoff = addDays(now, -7);
    await this.prisma.orderInstallment.updateMany({
      where: { status: 'SCHEDULED', dueDate: { lte: now } },
      data: { status: 'DUE' },
    });
    await this.prisma.orderInstallment.updateMany({
      where: { status: { in: ['DUE', 'REJECTED'] }, dueDate: { lt: cutoff } },
      data: { status: 'OVERDUE' },
    });
  }

  async bank() {
    const settings = await this.prisma.siteSettings.findUnique({ where: { id: 'default' } });
    return {
      bankName: settings?.bankName ?? 'Qatar National Bank',
      accountName: settings?.accountName ?? 'PackUp W.L.L.',
      iban: settings?.iban ?? 'QA58 QNBA 0000 0000 0000 1234 5678 9',
    };
  }

  private async loadTemplate(tx: Tx | PrismaService, id?: string | null): Promise<TemplateWithLines | null> {
    if (!id) return null;
    return tx.paymentTermsTemplate.findUnique({ where: { id }, include: { lines: { orderBy: { sortOrder: 'asc' } } } });
  }

  private async defaultTemplate(tx: Tx | PrismaService) {
    return (
      (await tx.paymentTermsTemplate.findFirst({
        where: { isDefault: true, active: true, deferred: false },
        include: { lines: { orderBy: { sortOrder: 'asc' } } },
      })) ||
      (await tx.paymentTermsTemplate.findFirst({
        where: { active: true, deferred: false },
        include: { lines: { orderBy: { sortOrder: 'asc' } } },
      })) ||
      PAY_IN_FULL
    );
  }

  async resolve(
    tx: Tx | PrismaService,
    company: Company & { paymentTermsTemplate?: TemplateWithLines | null },
    factory: Factory,
    total: Prisma.Decimal,
  ): Promise<ResolvedTerms> {
    let template =
      company.paymentTermsTemplate ||
      (await this.loadTemplate(tx, company.paymentTermsTemplateId)) ||
      (await this.defaultTemplate(tx));
    if (!template.lines.length) template = PAY_IN_FULL;
    let fallbackReason: string | null = null;

    if (template.deferred) {
      const deferredNow = await this.deferredPortion(total, template.lines);
      if (!factory.acceptsDeferredPayment) {
        fallbackReason = `${factory.name} has not opted into deferred payment, so this order uses pay-in-full on order.`;
        template = await this.defaultTemplate(tx);
      } else {
        const exposure = await this.factoryDeferredExposure(tx, factory.id);
        const cap = new Prisma.Decimal(factory.maxDeferredExposure);
        if (exposure.add(deferredNow).greaterThan(cap)) {
          fallbackReason = `This order would take ${factory.name} past its deferred-payment limit of QAR ${cap.toFixed(2)}, so terms fell back to pay-in-full on order.`;
          template = await this.defaultTemplate(tx);
        } else if (new Prisma.Decimal(company.creditLimit).greaterThan(0)) {
          const buyerOpen = await this.buyerOpenExposure(tx, company.id);
          if (buyerOpen.add(deferredNow).greaterThan(company.creditLimit)) {
            fallbackReason = `Your company would pass its credit limit of QAR ${new Prisma.Decimal(company.creditLimit).toFixed(2)}, so terms fell back to pay-in-full on order.`;
            template = await this.defaultTemplate(tx);
          }
        }
      }
    }

    const now = new Date();
    const fils = splitByPercent(
      toFils(total),
      template.lines.map((line) => line.percentage),
    );
    return {
      templateName: template.name,
      deferred: template.deferred,
      fallbackReason,
      lines: template.lines.map((line, index) => {
        const timing = dueFor(line.trigger, line.days, now);
        return {
          label: line.label,
          percentage: line.percentage,
          trigger: line.trigger,
          days: line.days,
          gate: line.gate,
          sortOrder: line.sortOrder,
          amount: fromFils(fils[index]),
          dueDate: timing.dueDate,
          initialStatus: timing.status,
        };
      }),
    };
  }

  present(resolved: ResolvedTerms) {
    return {
      templateName: resolved.templateName,
      deferred: resolved.deferred,
      fallbackReason: resolved.fallbackReason,
      lines: resolved.lines.map((line) => ({
        label: line.label,
        percentage: line.percentage,
        amount: money(line.amount),
        trigger: line.trigger,
        days: line.days,
        gate: line.gate,
        dueDate: line.dueDate,
        description: describeTrigger(line.trigger, line.days),
        status: line.initialStatus,
      })),
    };
  }

  private async deferredPortion(total: Prisma.Decimal, lines: PaymentTermsLine[]) {
    const percentage = lines.filter((line) => line.trigger !== 'ON_ORDER').reduce((sum, line) => sum + line.percentage, 0);
    return fromFils(Math.floor((toFils(total) * percentage) / 100));
  }

  private async factoryDeferredExposure(tx: Tx | PrismaService, factoryId: string) {
    const rows = await tx.orderInstallment.aggregate({
      _sum: { amount: true },
      where: {
        status: { not: 'PAID' },
        trigger: { not: 'ON_ORDER' },
        order: { factoryId, status: { not: 'CANCELLED' } },
      },
    });
    return new Prisma.Decimal(rows._sum.amount ?? 0);
  }

  private async buyerOpenExposure(tx: Tx | PrismaService, companyId: string) {
    const rows = await tx.orderInstallment.aggregate({
      _sum: { amount: true },
      where: {
        status: { not: 'PAID' },
        trigger: { not: 'ON_ORDER' },
        order: { companyId, status: { not: 'CANCELLED' } },
      },
    });
    return new Prisma.Decimal(rows._sum.amount ?? 0);
  }

  async writeInstallments(tx: Tx, orderId: string, orderNumber: string, resolved: ResolvedTerms) {
    await tx.orderInstallment.createMany({
      data: resolved.lines.map((line, index) => ({
        orderId,
        label: line.label,
        sequence: index + 1,
        percentage: line.percentage,
        amount: line.amount,
        trigger: line.trigger,
        days: line.days,
        gate: line.gate,
        dueDate: line.dueDate,
        status: line.initialStatus,
        reference: `${orderNumber}-${index + 1}`,
      })),
    });
  }

  async blockingInvoices(companyId: string) {
    await this.refreshOverdue();
    const rows = await this.prisma.orderInstallment.findMany({
      where: { status: 'OVERDUE', order: { companyId } },
      include: { order: { select: { number: true } } },
      orderBy: { dueDate: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      reference: row.reference,
      amount: money(row.amount),
      dueDate: row.dueDate,
      status: row.status,
      orderNumber: row.order.number,
    }));
  }

  serializeInstallment(row: {
    id: string;
    label: string;
    sequence: number;
    percentage: number;
    amount: Prisma.Decimal;
    trigger: PayTrigger;
    days: number;
    gate: PayGate;
    dueDate: Date | null;
    status: InstallmentStatus;
    reference: string;
    proofUrl: string | null;
    rejectionReason: string | null;
    paidAt: Date | null;
    order?: { id: string; number: string; status: string; factory?: { name: string } };
  }) {
    return {
      id: row.id,
      label: row.label,
      sequence: row.sequence,
      percentage: row.percentage,
      amount: money(row.amount),
      trigger: row.trigger,
      days: row.days,
      gate: row.gate,
      dueDate: row.dueDate,
      description: describeTrigger(row.trigger, row.days),
      status: row.status,
      reference: row.reference,
      proofUrl: row.proofUrl,
      rejectionReason: row.rejectionReason,
      paidAt: row.paidAt,
      order: row.order
        ? { id: row.order.id, number: row.order.number, status: row.order.status, factory: row.order.factory?.name }
        : undefined,
    };
  }

  async listForCompany(companyId: string) {
    await this.refreshOverdue();
    const rows = await this.prisma.orderInstallment.findMany({
      where: { order: { companyId } },
      include: { order: { select: { id: true, number: true, status: true, factory: { select: { name: true } } } } },
      orderBy: [{ dueDate: 'asc' }, { sequence: 'asc' }],
    });
    return rows.map((row) => this.serializeInstallment(row));
  }

  async submitProof(user: AuthUser, id: string, proofUrl: string) {
    assertRole(user, ['BUYER', 'ADMIN']);
    const row = await this.prisma.orderInstallment.findUnique({ include: { order: true }, where: { id } });
    if (!row) throw new NotFoundException('Invoice not found.');
    if (user.role !== 'ADMIN' && row.order.companyId !== user.companyId) {
      throw new NotFoundException('Invoice not found.');
    }
    if (row.status === 'PAID') throw new BadRequestException('This installment is already paid.');
    const updated = await this.prisma.orderInstallment.update({
      where: { id },
      data: { proofUrl, status: 'PROOF_SUBMITTED', rejectionReason: null },
      include: { order: { select: { id: true, number: true, status: true, factory: { select: { name: true } } } } },
    });
    return this.serializeInstallment(updated);
  }

  async reconciliation() {
    const rows = await this.prisma.orderInstallment.findMany({
      where: { status: 'PROOF_SUBMITTED' },
      include: {
        order: {
          select: { id: true, number: true, status: true, company: { select: { name: true } }, factory: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      ...this.serializeInstallment(row),
      company: row.order.company.name,
    }));
  }

  async confirm(user: AuthUser, id: string) {
    assertRole(user, ['ADMIN']);
    const row = await this.prisma.orderInstallment.findUnique({ where: { id }, include: { order: true } });
    if (!row) throw new NotFoundException('Invoice not found.');
    const updated = await this.prisma.orderInstallment.update({
      where: { id },
      data: { status: 'PAID', paidAt: new Date() },
    });
    await this.notify.company(row.order.companyId, 'Payment confirmed', `${row.reference} is marked paid.`, `/account/invoices`);
    return this.serializeInstallment(updated);
  }

  async reject(user: AuthUser, id: string, reason: string) {
    assertRole(user, ['ADMIN']);
    if (!reason?.trim()) throw new BadRequestException('A rejection reason is required.');
    const row = await this.prisma.orderInstallment.findUnique({ where: { id }, include: { order: true } });
    if (!row) throw new NotFoundException('Invoice not found.');
    const updated = await this.prisma.orderInstallment.update({
      where: { id },
      data: { status: 'REJECTED', rejectionReason: reason.trim() },
    });
    await this.notify.company(
      row.order.companyId,
      'Payment proof rejected',
      `${row.reference}: ${reason.trim()}`,
      `/account/invoices`,
    );
    return this.serializeInstallment(updated);
  }

  validateLines(lines: Array<{ percentage: number }>) {
    if (!lines.length) throw new BadRequestException('Add at least one payment line.');
    const sum = lines.reduce((total, line) => total + Number(line.percentage), 0);
    if (sum !== 100) throw new BadRequestException(`Line percentages must sum to 100. They currently sum to ${sum}.`);
  }
}

class TermsLineDto {
  @IsString()
  label!: string;

  @IsInt()
  @Min(1)
  @Max(100)
  percentage!: number;

  @IsString()
  trigger!: PayTrigger;

  @IsOptional()
  @IsInt()
  @Min(0)
  days?: number;

  @IsString()
  gate!: PayGate;

  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

class TermsDto {
  @IsString()
  name!: string;

  @IsBoolean()
  deferred!: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ValidateNested({ each: true })
  @Type(() => TermsLineDto)
  lines!: TermsLineDto[];
}

class AssignDto {
  @IsString()
  companyId!: string;

  @IsOptional()
  @IsString()
  creditLimit?: string;
}

class RejectDto {
  @IsString()
  reason!: string;
}

@ApiTags('payments')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller()
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('installments')
  installments(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['BUYER', 'ADMIN']);
    if (!req.user.companyId && req.user.role !== 'ADMIN') throw new BadRequestException('No company on this account.');
    if (req.user.role === 'ADMIN') {
      return this.prisma.orderInstallment
        .findMany({
          include: { order: { select: { id: true, number: true, status: true, factory: { select: { name: true } } } } },
          orderBy: { createdAt: 'desc' },
          take: 100,
        })
        .then((rows) => rows.map((row) => this.payments.serializeInstallment(row)));
    }
    return this.payments.listForCompany(req.user.companyId as string);
  }

  @Post('installments/:id/proof')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const dir = join(process.env.UPLOADS_DIR || join(process.cwd(), 'uploads'), 'proofs');
          mkdirSync(dir, { recursive: true });
          cb(null, dir);
        },
        filename: (_req, file, cb) => {
          const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
          const ext = extname(file.originalname || '').toLowerCase();
          cb(null, `${Date.now()}-${randomBytes(4).toString('hex')}${allowed.includes(ext) ? ext : ''}`);
        },
      }),
      limits: { fileSize: 8 * 1024 * 1024 },
    }),
  )
  proof(@Req() req: { user: AuthUser }, @Param('id') id: string, @UploadedFile() file?: { filename: string }) {
    if (!file) throw new BadRequestException('Attach the transfer receipt.');
    return this.payments.submitProof(req.user, id, `/uploads/proofs/${file.filename}`);
  }

  @Get('admin/payment-terms')
  async templates(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['ADMIN']);
    return this.prisma.paymentTermsTemplate.findMany({
      include: { lines: { orderBy: { sortOrder: 'asc' } }, _count: { select: { companies: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  @Post('admin/payment-terms')
  async createTemplate(@Req() req: { user: AuthUser }, @Body() dto: TermsDto) {
    assertRole(req.user, ['ADMIN']);
    this.payments.validateLines(dto.lines);
    if (dto.isDefault) {
      await this.prisma.paymentTermsTemplate.updateMany({ data: { isDefault: false } });
    }
    return this.prisma.paymentTermsTemplate.create({
      data: {
        name: dto.name,
        deferred: dto.deferred,
        isDefault: Boolean(dto.isDefault),
        lines: {
          create: dto.lines.map((line, index) => ({
            label: line.label,
            percentage: line.percentage,
            trigger: line.trigger,
            days: line.days ?? 0,
            gate: line.gate,
            sortOrder: line.sortOrder ?? index,
          })),
        },
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  @Post('admin/payment-terms/:id')
  async updateTemplate(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: TermsDto) {
    assertRole(req.user, ['ADMIN']);
    this.payments.validateLines(dto.lines);
    const existing = await this.prisma.paymentTermsTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Template not found.');
    if (dto.isDefault) await this.prisma.paymentTermsTemplate.updateMany({ data: { isDefault: false } });
    await this.prisma.paymentTermsLine.deleteMany({ where: { templateId: id } });
    return this.prisma.paymentTermsTemplate.update({
      where: { id },
      data: {
        name: dto.name,
        deferred: dto.deferred,
        isDefault: Boolean(dto.isDefault),
        lines: {
          create: dto.lines.map((line, index) => ({
            label: line.label,
            percentage: line.percentage,
            trigger: line.trigger,
            days: line.days ?? 0,
            gate: line.gate,
            sortOrder: line.sortOrder ?? index,
          })),
        },
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  @Post('admin/payment-terms/:id/assign')
  async assign(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: AssignDto) {
    assertRole(req.user, ['ADMIN']);
    const template = await this.prisma.paymentTermsTemplate.findUnique({ where: { id } });
    if (!template) throw new NotFoundException('Template not found.');
    const company = await this.prisma.company.findUnique({ where: { id: dto.companyId } });
    if (!company) throw new NotFoundException('Company not found.');
    return this.prisma.company.update({
      where: { id: company.id },
      data: {
        paymentTermsTemplateId: template.id,
        ...(dto.creditLimit != null ? { creditLimit: new Prisma.Decimal(dto.creditLimit) } : {}),
      },
    });
  }

  @Get('admin/companies')
  companies(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['ADMIN']);
    return this.prisma.company.findMany({
      include: { paymentTermsTemplate: true },
      orderBy: { name: 'asc' },
    });
  }

  @Get('admin/reconciliation')
  queue(@Req() req: { user: AuthUser }) {
    assertRole(req.user, ['ADMIN']);
    return this.payments.reconciliation();
  }

  @Post('admin/installments/:id/confirm')
  confirm(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.payments.confirm(req.user, id);
  }

  @Post('admin/installments/:id/reject')
  reject(@Req() req: { user: AuthUser }, @Param('id') id: string, @Body() dto: RejectDto) {
    return this.payments.reject(req.user, id, dto.reason);
  }
}

@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
