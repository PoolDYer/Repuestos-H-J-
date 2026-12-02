const targetBytes = 300 * 1024;
const maxBytes = 1024 * 1024;

export async function preparePartPhoto(file: File): Promise<string> {
  const source = URL.createObjectURL(file);
  const image = new Image();
  image.src = source;

  try {
    await image.decode();
    const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Tu navegador no pudo preparar la foto.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    let mime = 'image/webp';
    for (const quality of [0.82, 0.68, 0.55, 0.42]) {
      let result = canvas.toDataURL(mime, quality);
      if (mime === 'image/webp' && !result.startsWith('data:image/webp;')) {
        mime = 'image/jpeg';
        result = canvas.toDataURL(mime, quality);
      }
      const maxSize = quality === 0.42 ? maxBytes : targetBytes;
      const prefix = `data:${mime};base64,`;
      if (result.startsWith(prefix) && result.length - prefix.length <= Math.floor(maxSize / 3) * 4) return result;
    }
    throw new Error('La foto es demasiado pesada. Selecciona una imagen más pequeña.');
  } catch (error) {
    if (error instanceof DOMException) throw new Error('No pudimos abrir la foto. Prueba con un archivo JPG, PNG o WebP.');
    throw error;
  } finally {
    URL.revokeObjectURL(source);
  }
}
