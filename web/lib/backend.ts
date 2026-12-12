import 'server-only';
import { existsSync } from 'fs';
import { IncomingMessage, ServerResponse } from 'http';
import { join } from 'path';
import { NextRequest } from 'next/server';
import { callExpress } from './express-bridge';

// Webpack rewrites createRequire(...)(...) into an undefined call when the
// path is not a literal. Keep the Node loader in a string so the bundle
// still loads backend/runtime/dist/http.js at runtime.
const loadHttpModule = new Function(
  'file',
  'var nodeModule = process.getBuiltinModule("module"); var dynamicRequire = nodeModule.createRequire(file); return dynamicRequire(file);',
) as (file: string) => HttpModule;

const addVendorPath = new Function(
  'vendor',
  'var nodeModule = process.getBuiltinModule("module"); var current = (process.env.NODE_PATH || "").split(":").filter(Boolean); if (current.indexOf(vendor) === -1) { process.env.NODE_PATH = [vendor].concat(current).join(":"); nodeModule.Module._initPaths(); }',
) as (vendor: string) => void;

type HttpApp = (req: IncomingMessage, res: ServerResponse) => void;

type HttpModule = {
  createHttpApp: (uploadsDir?: string) => Promise<HttpApp>;
};

let appPromise: Promise<HttpApp> | null = null;

function serverFile() {
  const candidates = [
    join(process.cwd(), '..', 'backend', 'runtime', 'dist', 'http.js'),
    join(process.cwd(), 'backend', 'runtime', 'dist', 'http.js'),
    join(process.cwd(), '..', '..', 'backend', 'runtime', 'dist', 'http.js'),
  ];
  const found = candidates.find((file) => existsSync(file));
  if (!found) throw new Error(`PackUp server build was not found. Looked in: ${candidates.join(', ')}`);
  return found;
}

function loadApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const file = serverFile();
      const vendor = join(file, '..', '..', 'vendor');
      if (existsSync(vendor)) addVendorPath(vendor);
      const loaded = loadHttpModule(file);
      return loaded.createHttpApp(process.env.UPLOADS_DIR || '/tmp/packup-uploads');
    })();
  }
  return appPromise;
}

export async function dispatch(request: NextRequest) {
  const app = await loadApp();
  const url = new URL(request.url);
  const body = request.method === 'GET' || request.method === 'HEAD' ? Buffer.alloc(0) : Buffer.from(await request.arrayBuffer());
  return callExpress(app, request.method, `${url.pathname}${url.search}`, request.headers, body);
}

export async function invoke(method: string, path: string, body?: unknown) {
  const app = await loadApp();
  const payload = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body));
  const headers = new Headers();
  if (body !== undefined) headers.set('content-type', 'application/json');
  const target = path.startsWith('/v1') || path.startsWith('/docs') || path.startsWith('/uploads') ? path : `/v1${path.startsWith('/') ? path : `/${path}`}`;
  return callExpress(app, method, target, headers, payload);
}
