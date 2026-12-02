import { timingSafeEqual } from 'node:crypto';

const expectedTokenHash = 'd65b161dab743f332169759cfe7491b11ccbd1fe7de5592048e17767a1aba0f5';
const maxBytes = 1024 * 1024;

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });

  const authorization = request.headers.get('Authorization') ?? '';
  if (!/^Bearer [a-f0-9]{64}$/.test(authorization) || !/^[a-f0-9]{64}$/.test(expectedTokenHash)) {
    return new Response(null, { status: 401 });
  }
  const encoder = new TextEncoder();
  const tokenHash = await sha256(encoder.encode(authorization.slice(7)));
  if (!timingSafeEqual(encoder.encode(tokenHash), encoder.encode(expectedTokenHash))) {
    return new Response(null, { status: 401 });
  }

  const contentType = request.headers.get('Content-Type');
  if (contentType !== 'image/webp' && contentType !== 'image/jpeg') return new Response(null, { status: 415 });
  if (Number(request.headers.get('Content-Length')) > maxBytes) return new Response(null, { status: 413 });

  const buffer = new Uint8Array(await request.arrayBuffer());
  if (!buffer.length || buffer.length > maxBytes) return new Response(null, { status: 413 });
  const extension = contentType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${await sha256(buffer)}.${extension}`;

  const origin = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!origin || !serviceKey) return new Response(null, { status: 503 });

  const upload = await fetch(new URL(`/storage/v1/object/fotos-repuestos/${path}`, origin), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      'Content-Type': contentType,
      'cache-control': 'max-age=31536000',
      'x-upsert': 'true',
    },
    body: buffer,
    signal: AbortSignal.timeout(15_000),
  });
  if (!upload.ok) return new Response(null, { status: 502 });
  return Response.json({ path });
});
