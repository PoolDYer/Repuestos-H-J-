import 'dotenv/config';
import os from 'node:os';
import { buildApp } from './app.js';

function resolvePort(): number {
  const idx = process.argv.findIndex((a) => a === '--port' || a === '-p');
  if (idx !== -1 && process.argv[idx + 1]) {
    const p = Number(process.argv[idx + 1]);
    if (Number.isInteger(p) && p > 0 && p < 65536) return p;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort < 65536) return envPort;
  return 4173;
}

function getLanUrls(port: number): Array<{ name: string; url: string }> {
  const nets = os.networkInterfaces();
  const primary: Array<{ name: string; url: string }> = [];
  for (const [name, list] of Object.entries(nets)) {
    for (const net of list || []) {
      if (net.family !== 'IPv4' || net.internal) continue;
      if (net.address.startsWith('169.254.')) continue;
      if (/vmware|virtualbox|vbox|vethernet|wsl|hyper-v|docker/i.test(name)) continue;
      primary.push({ name, url: `http://${net.address}:${port}/index.html` });
    }
  }
  return primary;
}

const PORT = resolvePort();
const app = buildApp({ serveStatic: true });

try {
  await app.listen({ port: PORT, host: '0.0.0.0' });
  console.log('');
  console.log('==============================================================');
  console.log('  Tienda de Repuestos H&J Motors — Servidor Activo (PC+Móvil)');
  console.log('==============================================================');
  console.log(`  Storefront PC:   http://localhost:${PORT}/index.html`);
  console.log(`  Acceso Interno:  http://localhost:${PORT}/login.html`);
  for (const lan of getLanUrls(PORT)) {
    console.log(`  Celular (${lan.name}): ${lan.url}`);
  }
  console.log('--------------------------------------------------------------');
  console.log('');
} catch (err) {
  console.error('No se pudo iniciar el servidor:', err);
  process.exit(1);
}
