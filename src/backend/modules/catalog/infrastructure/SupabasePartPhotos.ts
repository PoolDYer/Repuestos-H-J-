import { DomainError, ValidationError } from '../../../shared/domain/errors.js';

export const PART_PHOTO_MAX_BYTES = 1024 * 1024;

export async function uploadPartPhoto(encoded: string): Promise<string> {
  const image = Buffer.from(encoded, 'base64');
  const webp = image.length > 16 && image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP';
  const jpeg = image.length > 4 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
  if (image.length > PART_PHOTO_MAX_BYTES || image.toString('base64') !== encoded || (!webp && !jpeg)) {
    throw new ValidationError('La foto debe ser WebP o JPG y pesar como máximo 1 MB.');
  }

  const projectUrl = process.env.SUPABASE_URL;
  const uploadToken = process.env.SUPABASE_PHOTO_UPLOAD_TOKEN;
  if (!projectUrl || !uploadToken) {
    throw new DomainError('La carga de fotos todavía no está configurada.', 503, 'PHOTO_STORAGE_UNAVAILABLE');
  }

  try {
    const response = await fetch(new URL('/functions/v1/upload-part-photo', projectUrl), {
      method: 'POST',
      headers: { Authorization: `Bearer ${uploadToken}`, 'Content-Type': webp ? 'image/webp' : 'image/jpeg' },
      body: new Uint8Array(image),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) {
      const result = await response.json() as { path?: string };
      if (typeof result.path === 'string' && /^[a-f0-9]{64}\.(webp|jpg)$/.test(result.path)) {
        return new URL(`/storage/v1/object/public/fotos-repuestos/${result.path}`, projectUrl).href;
      }
    }
  } catch {
    // The panel can retry the same file without creating a duplicate object.
  }
  throw new DomainError('No se pudo guardar la foto. Vuelve a intentar.', 502, 'PHOTO_STORAGE_FAILED');
}
