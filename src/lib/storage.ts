import { supabase } from './supabase';

const MAX_PRODUCT_IMAGE_EDGE = 1800;
const WEBP_QUALITY = 0.88;

function extensionFor(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '');
  return fromName || file.type.split('/')[1] || 'bin';
}

function optimizedFileName(file: File): string {
  const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9-_]/g, '-').slice(0, 60) || 'product-image';
  return `${baseName}.webp`;
}

/**
 * Creates a proportional WebP derivative for display without cropping or stretching.
 * The original upload is never modified.
 */
async function createProductDisplayFile(file: File): Promise<File | null> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.decoding = 'async';
    image.src = objectUrl;
    await image.decode();

    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight) return null;

    const scale = Math.min(1, MAX_PRODUCT_IMAGE_EDGE / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY);
    });
    if (!blob) return null;

    return new File([blob], optimizedFileName(file), {
      type: 'image/webp',
      lastModified: Date.now(),
    });
  } catch (error) {
    console.warn('Product image optimization skipped; the original will be used.', error);
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Uploads a product original plus a non-destructive optimized display derivative.
 * Returns the optimized public URL when available, otherwise the original URL.
 */
export async function uploadFile(file: File, bucket: string = 'products'): Promise<string> {
  const uploadId = `${Math.random().toString(36).substring(2)}-${Date.now()}`;
  const originalPath = `${uploadId}-original.${extensionFor(file)}`;

  const { error: originalError } = await supabase.storage
    .from(bucket)
    .upload(originalPath, file, { cacheControl: '31536000', upsert: false });

  if (originalError) {
    throw new Error(`File upload failed: ${originalError.message}`);
  }

  const { data: { publicUrl: originalUrl } } = supabase.storage
    .from(bucket)
    .getPublicUrl(originalPath);

  const displayFile = await createProductDisplayFile(file);
  if (!displayFile) return originalUrl;

  const displayPath = `${uploadId}-display.webp`;
  const { error: displayError } = await supabase.storage
    .from(bucket)
    .upload(displayPath, displayFile, { cacheControl: '31536000', upsert: false, contentType: 'image/webp' });

  if (displayError) {
    console.warn('Optimized product image upload failed; using the preserved original.', displayError);
    return originalUrl;
  }

  const { data: { publicUrl: displayUrl } } = supabase.storage
    .from(bucket)
    .getPublicUrl(displayPath);

  return displayUrl;
}
