import type { Request, Response } from 'express';
import { join } from 'path';
import { createHttpApp } from '../src/http';

export default async function handler(req: Request, res: Response) {
  const server = await createHttpApp(process.env.UPLOADS_DIR || join('/tmp', 'packup-uploads'));
  return server(req, res);
}
