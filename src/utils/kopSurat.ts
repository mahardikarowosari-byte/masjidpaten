// Tightly cropped Kop Surat content (logo + text, ZERO whitespace padding on all 4 sides)
// Double horizontal black border line is drawn in CSS / jsPDF vector so it is ALWAYS
// 100% flush with the table edges below in both Portrait and Landscape.
export const KOP_SURAT_IMAGE_PATH = '/assets/kop_content.png';
export const KOP_LOGO_IMAGE_PATH = '/assets/kop_logo.png';
export const KOP_SURAT_WIDTH_PX = 824;
export const KOP_SURAT_HEIGHT_PX = 123;
export const KOP_SURAT_ASPECT_RATIO = KOP_SURAT_WIDTH_PX / KOP_SURAT_HEIGHT_PX;

export const PRINT_FONT_REGULAR_PATH = '/assets/fonts/PlusJakartaSans-Regular.ttf';
export const PRINT_FONT_BOLD_PATH = '/assets/fonts/PlusJakartaSans-Bold.ttf';

// Ukuran kertas F4 (Folio Indonesia): 215 x 330 mm dengan margin 1 cm (10 mm) di semua sisi
export const F4_WIDTH_MM = 215;
export const F4_HEIGHT_MM = 330;
export const PAGE_MARGIN_MM = 10;

export const KOP_SURAT_FALLBACK_LINES = {
  titleLine1: 'MASJID',
  titleLine2: 'BAITUL MAHMUD',
  addressLine: 'DUKUH PATEN DESA ROWOSARI KECAMATAN LIMPUNG KABUPATEN BATANG',
  contactLine: 'POS 51271 TELP. 085228933988',
} as const;

let cachedKopDataUrl: string | null | undefined = undefined;
let cachedKopLogoDataUrl: string | null | undefined = undefined;
let cachedFontData: { regular: string; bold: string } | null | undefined = undefined;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchAsDataUrl(path: string): Promise<string | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error(`Gagal membaca aset ${path}.`));
        }
      };
      reader.onerror = () => reject(reader.error ?? new Error(`Gagal membaca aset ${path}.`));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function fetchAsBase64(path: string): Promise<string | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    return arrayBufferToBase64(buffer);
  } catch {
    return null;
  }
}

/**
 * Fetches the tightly cropped official Kop Surat PNG once and caches it as a base64 data URL
 * so `about:blank` print tabs and jsPDF exports render it crisply with no broken links.
 */
export async function loadKopSuratDataUrl(): Promise<string | null> {
  if (cachedKopDataUrl !== undefined) {
    return cachedKopDataUrl;
  }
  cachedKopDataUrl = await fetchAsDataUrl(KOP_SURAT_IMAGE_PATH);
  return cachedKopDataUrl;
}

/**
 * Fetches the tightly cropped mosque emblem PNG (without baked serif text) so HTML prints
 * and PDF exports can render a compact, proportional logo alongside Plus Jakarta Sans text.
 */
export async function loadKopLogoDataUrl(): Promise<string | null> {
  if (cachedKopLogoDataUrl !== undefined) {
    return cachedKopLogoDataUrl;
  }
  cachedKopLogoDataUrl = await fetchAsDataUrl(KOP_LOGO_IMAGE_PATH);
  return cachedKopLogoDataUrl;
}

/**
 * Loads Plus Jakarta Sans Regular & Bold TTF fonts as raw base64 strings (cached in memory)
 * so both `about:blank` print tabs and jsPDF render documents in the exact menu font.
 */
export async function loadPlusJakartaSansFonts(): Promise<{ regular: string; bold: string } | null> {
  if (cachedFontData !== undefined) {
    return cachedFontData;
  }
  const [regular, bold] = await Promise.all([
    fetchAsBase64(PRINT_FONT_REGULAR_PATH),
    fetchAsBase64(PRINT_FONT_BOLD_PATH),
  ]);
  if (!regular || !bold) {
    cachedFontData = null;
    return null;
  }
  cachedFontData = { regular, bold };
  return cachedFontData;
}
