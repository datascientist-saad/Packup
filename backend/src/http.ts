import './env';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import express, { Express } from 'express';
import { mkdirSync } from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';

let cached: Express | null = null;

export function configure(app: NestExpressApplication, uploadsDir?: string) {
  const uploads = uploadsDir || process.env.UPLOADS_DIR || join(process.cwd(), 'uploads');
  mkdirSync(uploads, { recursive: true });
  app.useStaticAssets(uploads, { prefix: '/uploads' });
  app.setGlobalPrefix('v1', {
    exclude: [
      { path: 'docs', method: RequestMethod.ALL },
      { path: 'docs-json', method: RequestMethod.ALL },
    ],
  });
  app.enableCors({
    origin: (process.env.WEB_ORIGIN || '*').split(',').map((value) => value.trim()).filter(Boolean),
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
}

/** Express app for the Next.js deployment. Supabase is the database via DATABASE_URL. */
export async function createHttpApp(uploadsDir?: string) {
  if (cached) return cached;
  const server = express();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(server), {
    bodyParser: true,
  });
  configure(app, uploadsDir);
  await app.init();
  cached = server;
  return server;
}
