import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Injectable()
export class NotifyService {
  constructor(private readonly prisma: PrismaService) {}

  async users(userIds: string[], title: string, body: string, link?: string) {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (!ids.length) return;
    await this.prisma.notification.createMany({
      data: ids.map((userId) => ({ userId, title, body, link })),
    });
  }

  async company(companyId: string, title: string, body: string, link?: string) {
    const people = await this.prisma.user.findMany({ where: { companyId }, select: { id: true } });
    await this.users(people.map((person) => person.id), title, body, link);
  }

  async factory(factoryId: string, title: string, body: string, link?: string) {
    const people = await this.prisma.user.findMany({ where: { factoryId }, select: { id: true } });
    await this.users(people.map((person) => person.id), title, body, link);
  }
}
