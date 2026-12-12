import { createServer, type IncomingMessage, type ServerResponse } from 'http';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let originPromise: Promise<string> | null = null;

function originFor(app: Handler) {
  if (!originPromise) {
    originPromise = new Promise((resolve, reject) => {
      const server = createServer(app);
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        if (!address || typeof address === 'string') {
          reject(new Error('Could not start the app server.'));
          return;
        }
        resolve(`http://127.0.0.1:${address.port}`);
      });
    });
  }
  return originPromise;
}

/** Send one request to the in-process Express app. */
export async function callExpress(app: Handler, method: string, url: string, headers: Headers, body: Buffer) {
  const origin = await originFor(app);
  const forwarded = new Headers(headers);
  for (const name of ['host', 'content-length', 'connection', 'transfer-encoding']) forwarded.delete(name);
  return fetch(`${origin}${url}`, {
    method,
    headers: forwarded,
    body: body.length ? new Uint8Array(body) : undefined,
  });
}
