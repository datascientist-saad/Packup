import '../src/env';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import express, { Express, Request, Response } from 'express';
import { mkdirSync } from 'fs';
import { join } from 'path';
import { AppModule } from '../src/app.module';

let cached: Express | null = null;

async function createApp() {
  if (cached) return cached;
  const server = express();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(server), {
    bodyParser: true,
  });
  const uploads = process.env.UPLOADS_DIR || join('/tmp', 'packup-uploads');
  mkdirSync(uploads, { recursive: true });
  app.useStaticAssets(uploads, { prefix: '/uploads' });
  app.setGlobalPrefix('v1', {
    exclude: [
      { path: 'docs', method: RequestMethod.ALL },
      { path: 'docs-json', method: RequestMethod.ALL },
    ],
  });
  app.enableCors({
    origin: (process.env.WEB_ORIGIN || '*').split(',').map((value) => value.trim()),
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  const config = new DocumentBuilder()
    .setTitle('PackUp API')
    .setDescription('B2B packaging marketplace for Qatar and the GCC. Prices are QAR.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
  await app.init();
  cached = server;
  return server;
}

export default async function handler(req: Request, res: Response) {
  const server = await createApp();
  return server(req, res);
}
