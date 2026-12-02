import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildApp } from '../src/backend/app.js';

const app = buildApp({ serveStatic: false });
const ready = app.ready();

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  await ready;
  await new Promise<void>((resolve, reject) => {
    response.once('finish', resolve);
    response.once('close', resolve);
    response.once('error', reject);
    app.server.emit('request', request, response);
  });
}
