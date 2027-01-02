export class PartnerMediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PartnerMediaError';
  }
}

export const PARTNER_MEDIA_MAX_RAW_BYTES = 50 * 1024 * 1024;
export const PARTNER_MEDIA_SERVER_BYTES = 2 * 1024 * 1024;
export const PARTNER_MEDIA_MAX_EDGE = 1600;
const PARTNER_MEDIA_PASSTHROUGH_BYTES = 250 * 1024;
const PARTNER_MEDIA_PASSTHROUGH_PIXELS = 450_000;
const PARTNER_MEDIA_SAFE_PNG_BYTES = 350 * 1024;
const PARTNER_MEDIA_SAFE_JPEG_BYTES = 900 * 1024;

type SupportedImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

export function sniffPartnerImageMime(header: Uint8Array): SupportedImageMime | null {
  if (header.length >= 4
    && header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47) {
    return 'image/png';
  }
  if (header.length >= 3
    && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg';
  }
  if (header.length >= 12
    && header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46
    && header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50) {
    return 'image/webp';
  }
  return null;
}

export function declaredPartnerImageMime(file: Pick<File, 'type' | 'name'>): SupportedImageMime | null {
  const normalizedType = (file.type || '').trim().toLowerCase();
  if (normalizedType === 'image/png' || normalizedType === 'image/jpeg' || normalizedType === 'image/webp') return normalizedType;
  if (normalizedType === 'image/jpg') return 'image/jpeg';
  if (!normalizedType) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
  }
  return null;
}

export function fitPartnerImageBounds(width: number, height: number, maxEdge = PARTNER_MEDIA_MAX_EDGE): { width: number; height: number } {
  const safeMax = Number.isFinite(maxEdge) && maxEdge >= 1 ? maxEdge : PARTNER_MEDIA_MAX_EDGE;
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 1;
  const longest = Math.max(safeWidth, safeHeight);
  if (longest <= safeMax) return { width: Math.max(1, Math.round(safeWidth)), height: Math.max(1, Math.round(safeHeight)) };
  const scale = safeMax / longest;
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  };
}

export function replaceImageExtension(name: string, mime: 'image/png' | 'image/jpeg'): string {
  const ext = mime === 'image/png' ? '.png' : '.jpg';
  const stripped = name.replace(/\.[a-z0-9]+$/i, '');
  return (stripped || 'partner-media') + ext;
}

type DecodedImage = {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  close: () => void;
};

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close?.(),
      };
    } catch {
      // Fallback to HTMLImageElement below for codecs createImageBitmap rejects.
    }
  }
  if (typeof Image !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load error'));
        el.src = url;
      });
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      return {
        width,
        height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        close: () => URL.revokeObjectURL(url),
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
  throw new PartnerMediaError('Trình duyệt không hỗ trợ xử lý ảnh.');
}

function canvasHasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const data = ctx.getImageData(0, 0, width, height).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) return true;
  }
  return false;
}

function renderToCanvas(decoded: DecodedImage, width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PartnerMediaError('Không thể khởi tạo bộ xử lý ảnh trên trình duyệt.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, width, height);
  decoded.draw(ctx, width, height);
  return { canvas, ctx };
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: 'image/png' | 'image/jpeg', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new PartnerMediaError('Không thể nén lại ảnh trước khi tải lên.'));
    }, mime, quality);
  });
}

function renderOpaqueJpeg(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const opaque = document.createElement('canvas');
  opaque.width = canvas.width;
  opaque.height = canvas.height;
  const ctx = opaque.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, opaque.width, opaque.height);
  ctx.drawImage(canvas, 0, 0);
  return opaque;
}

export async function normalizePartnerMediaFile(file: File): Promise<File> {
  const declared = declaredPartnerImageMime(file);
  if (!declared) {
    throw new PartnerMediaError('Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP (hệ thống tự tối ưu về ≤ 2 MiB).');
  }
  if (file.size === 0 || file.size > PARTNER_MEDIA_MAX_RAW_BYTES) {
    throw new PartnerMediaError('Ảnh không được rỗng và tối đa 50 MiB trước khi tự động tối ưu.');
  }

  const headerBytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const sniffed = sniffPartnerImageMime(headerBytes);
  if (!sniffed) {
    throw new PartnerMediaError('Tệp không phải ảnh PNG, JPEG hoặc WebP hợp lệ (có thể bị đổi đuôi từ SVG hoặc tệp khác).');
  }

  const canUseCanvas = typeof document !== 'undefined' && (typeof createImageBitmap === 'function' || typeof Image !== 'undefined');
  if (!canUseCanvas) {
    if ((sniffed === 'image/png' || sniffed === 'image/jpeg') && file.size <= PARTNER_MEDIA_SERVER_BYTES) {
      return sniffed === file.type ? file : new File([file], replaceImageExtension(file.name, sniffed), { type: sniffed });
    }
    throw new PartnerMediaError('Ảnh PNG/JPEG vượt quá 2 MiB và môi trường hiện tại không hỗ trợ thu gọn tự động.');
  }

  let decoded: DecodedImage;
  try {
    decoded = await decodeImage(file);
  } catch {
    throw new PartnerMediaError('Không thể đọc nội dung ảnh này. Hãy thử lưu lại thành PNG hoặc JPEG chuẩn rồi tải lên.');
  }

  try {
    if (decoded.width < 1 || decoded.height < 1) {
      throw new PartnerMediaError('Kích thước ảnh không hợp lệ.');
    }

    // Preserve already-clean compact PNG/JPEG files untouched for zero quality loss.
    if ((sniffed === 'image/png' || sniffed === 'image/jpeg')
      && sniffed === declared
      && file.size <= PARTNER_MEDIA_PASSTHROUGH_BYTES
      && decoded.width <= PARTNER_MEDIA_MAX_EDGE
      && decoded.height <= PARTNER_MEDIA_MAX_EDGE
      && (decoded.width * decoded.height) <= PARTNER_MEDIA_PASSTHROUGH_PIXELS) {
      return file.type === sniffed ? file : new File([file], replaceImageExtension(file.name, sniffed), { type: sniffed });
    }

    const initial = fitPartnerImageBounds(decoded.width, decoded.height, PARTNER_MEDIA_MAX_EDGE);
    const { canvas: baseCanvas, ctx: baseCtx } = renderToCanvas(decoded, initial.width, initial.height);
    const transparent = canvasHasTransparency(baseCtx, initial.width, initial.height);

    // Try transparent PNG (or compact opaque PNG) with edge step-down so Java's 32-bit ARGB re-encode stays <= 2 MiB.
    if (transparent || sniffed === 'image/png') {
      const steps = [1, 0.78, 0.6, 0.45];
      const pngBudget = transparent ? PARTNER_MEDIA_SAFE_PNG_BYTES : PARTNER_MEDIA_PASSTHROUGH_BYTES;
      for (const ratio of steps) {
        const w = Math.max(1, Math.round(initial.width * ratio));
        const h = Math.max(1, Math.round(initial.height * ratio));
        const { canvas } = ratio === 1 ? { canvas: baseCanvas } : renderToCanvas(decoded, w, h);
        const pngBlob = await canvasToBlob(canvas, 'image/png');
        if (pngBlob.size <= pngBudget) {
          return new File([pngBlob], replaceImageExtension(file.name, 'image/png'), { type: 'image/png' });
        }
        // If opaque PNG stays bulky after first resize, prefer clean high-quality JPEG.
        if (!transparent) break;
      }
      if (transparent) {
        const tiny = fitPartnerImageBounds(decoded.width, decoded.height, 512);
        const { canvas } = renderToCanvas(decoded, tiny.width, tiny.height);
        const fallbackPng = await canvasToBlob(canvas, 'image/png');
        if (fallbackPng.size <= PARTNER_MEDIA_SAFE_PNG_BYTES * 2) {
          return new File([fallbackPng], replaceImageExtension(file.name, 'image/png'), { type: 'image/png' });
        }
      }
    }

    // Opaque logo/banner (JPEG, WebP, or bulky opaque PNG): encode cleanly as JPEG well under 2 MiB.
    const jpegScales = [1, 0.78, 0.58];
    const jpegQualities = [0.9, 0.82, 0.72];
    for (const ratio of jpegScales) {
      const w = Math.max(1, Math.round(initial.width * ratio));
      const h = Math.max(1, Math.round(initial.height * ratio));
      const { canvas } = ratio === 1 ? { canvas: baseCanvas } : renderToCanvas(decoded, w, h);
      const opaque = renderOpaqueJpeg(canvas);
      for (const quality of jpegQualities) {
        const jpegBlob = await canvasToBlob(opaque, 'image/jpeg', quality);
        if (jpegBlob.size <= PARTNER_MEDIA_SAFE_JPEG_BYTES) {
          return new File([jpegBlob], replaceImageExtension(file.name, 'image/jpeg'), { type: 'image/jpeg' });
        }
      }
    }

    throw new PartnerMediaError('Ảnh vẫn quá nặng sau khi thu gọn. Vui lòng chọn ảnh có kích thước nhỏ hơn.');
  } finally {
    decoded.close();
  }
}
