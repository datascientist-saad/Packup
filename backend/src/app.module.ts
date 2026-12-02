import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AccountModule } from './account';
import { AuthModule } from './auth';
import { CartModule } from './cart';
import { CatalogModule } from './catalog';
import { NotifyService } from './notify';
import { PaymentsModule } from './payments';
import { PortalsModule } from './portals';
import { PrismaService } from './prisma.service';
import { TradeModule } from './trade';

@Global()
@Module({
  providers: [PrismaService, NotifyService],
  exports: [PrismaService, NotifyService],
})
export class CoreModule {}

@Module({
  imports: [
    CoreModule,
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60000, limit: 120 }] }),
    AuthModule,
    CatalogModule,
    CartModule,
    PaymentsModule,
    TradeModule,
    AccountModule,
    PortalsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
