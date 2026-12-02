import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildApp } from '../src/backend/app.js';

const app = buildApp({ serveStatic: false });
const ready = app.ready();

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.url) {
    const url = new URL(request.url, 'http://localhost');

    if (url.pathname === '/api/router') {
      const path = url.searchParams.get('__hj_api_path');

      if (path) {
        url.searchParams.delete('__hj_api_path');
        request.url = `/api/${path}${url.search}`;
      }
    }
  }

  await ready;
  await new Promise<void>((resolve, reject) => {
    response.once('finish', resolve);
    response.once('close', resolve);
    response.once('error', reject);
    app.server.emit('request', request, response);
  });
}
