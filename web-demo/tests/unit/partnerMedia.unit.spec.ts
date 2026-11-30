import { expect, test } from '@playwright/test';
import {
  declaredPartnerImageMime,
  fitPartnerImageBounds,
  normalizePartnerMediaFile,
  PARTNER_MEDIA_MAX_RAW_BYTES,
  replaceImageExtension,
  sniffPartnerImageMime,
} from '../../src/modules/files/normalizePartnerMedia';

test('sniffPartnerImageMime distinguishes PNG, JPEG, WebP and rejects disguised files', () => {
  expect(sniffPartnerImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe('image/png');
  expect(sniffPartnerImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
  expect(sniffPartnerImageMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe('image/webp');
  expect(sniffPartnerImageMime(new Uint8Array([0x3c, 0x73, 0x76, 0x67]))).toBeNull();
});

test('declaredPartnerImageMime handles mime and extension fallbacks', () => {
  expect(declaredPartnerImageMime({ type: 'image/webp', name: 'logo.webp' })).toBe('image/webp');
  expect(declaredPartnerImageMime({ type: '', name: 'BANNER.JPEG' })).toBe('image/jpeg');
  expect(declaredPartnerImageMime({ type: 'image/svg+xml', name: 'logo.svg' })).toBeNull();
});

test('fitPartnerImageBounds preserves small bounds and scales oversized images proportionally', () => {
  expect(fitPartnerImageBounds(400, 400)).toEqual({ width: 400, height: 400 });
  expect(fitPartnerImageBounds(6000, 800, 1600)).toEqual({ width: 1600, height: 213 });
  expect(fitPartnerImageBounds(4000, 2000, 1600)).toEqual({ width: 1600, height: 800 });
  expect(fitPartnerImageBounds(1200, 3600, 1600)).toEqual({ width: 533, height: 1600 });
});

test('replaceImageExtension normalizes target image extension', () => {
  expect(replaceImageExtension('brand.webp', 'image/png')).toBe('brand.png');
  expect(replaceImageExtension('photo.PNG', 'image/jpeg')).toBe('photo.jpg');
});

test('normalizePartnerMediaFile rejects empty, oversized and disguised non-raster files', async () => {
  await expect(normalizePartnerMediaFile(new File([], 'empty.png', { type: 'image/png' }))).rejects.toThrow(/rỗng/);
  const big = new File([new Uint8Array(PARTNER_MEDIA_MAX_RAW_BYTES + 1)], 'huge.png', { type: 'image/png' });
  await expect(normalizePartnerMediaFile(big)).rejects.toThrow(/50 MiB/);
  const disguisedSvg = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'logo.png', { type: 'image/png' });
  await expect(normalizePartnerMediaFile(disguisedSvg)).rejects.toThrow(/SVG|không phải ảnh/);
  const jpegAsPng = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16])], 'logo.png', { type: 'image/png' });
  const repaired = await normalizePartnerMediaFile(jpegAsPng);
  expect(repaired.type).toBe('image/jpeg');
  expect(repaired.name).toBe('logo.jpg');
});
