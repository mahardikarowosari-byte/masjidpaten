import type { MosqueProfile } from '../types/mosque';
import { notifyWarning } from './alerts';
import {
  F4_HEIGHT_MM,
  F4_WIDTH_MM,
  KOP_SURAT_FALLBACK_LINES,
  PAGE_MARGIN_MM,
  loadKopLogoDataUrl,
  loadPlusJakartaSansFonts,
} from './kopSurat';

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface PrintTabOptions {
  profile: MosqueProfile;
  documentTitle: string;
  subtitle?: string;
  bodyHtml: string;
  landscape?: boolean;
  signatures?: {
    leftTitle: string;
    leftName: string;
    rightDate: string;
    rightTitle: string;
    rightName: string;
  };
}

/**
 * Opens a clean `about:blank` print document in a new browser tab with the official
 * Masjid Baitul Mahmud Kop Surat (compact logo + Plus Jakarta Sans typography),
 * F4 paper size (215 x 330 mm), and 1 cm (10 mm) margins on all sides.
 */
export async function openPrintTab(options: PrintTabOptions): Promise<void> {
  const { profile, documentTitle, subtitle, bodyHtml, landscape = false, signatures } = options;

  // Must open synchronously inside user gesture to avoid popup blockers
  const printWin = window.open('about:blank', '_blank');
  if (!printWin) {
    await notifyWarning(
      'Popup Diblokir Browser',
      'Mohon izinkan jendela pop-up pada peramban Anda untuk membuka halaman cetak di tab baru.',
    );
    return;
  }

  const [kopLogoDataUrl, fontData] = await Promise.all([
    loadKopLogoDataUrl(),
    loadPlusJakartaSansFonts(),
  ]);

  const pageW = landscape ? F4_HEIGHT_MM : F4_WIDTH_MM;
  const pageH = landscape ? F4_WIDTH_MM : F4_HEIGHT_MM;
  const logoSrc = profile.logoDataUrl || kopLogoDataUrl;

  const fontFaceCss = fontData
    ? `
      @font-face {
        font-family: 'Plus Jakarta Sans';
        font-style: normal;
        font-weight: 400 500;
        font-display: swap;
        src: url(data:font/ttf;base64,${fontData.regular}) format('truetype');
      }
      @font-face {
        font-family: 'Plus Jakarta Sans';
        font-style: normal;
        font-weight: 600 800;
        font-display: swap;
        src: url(data:font/ttf;base64,${fontData.bold}) format('truetype');
      }
    `
    : '';

  const kopHtml = `
    <div class="kop-wrap">
      <div class="kop-row">
        <div class="kop-logo-slot">
          ${
            logoSrc
              ? `<img src="${logoSrc}" alt="Logo ${escapeHtml(profile.name)}" class="kop-logo" />`
              : ''
          }
        </div>
        <div class="kop-text">
          <div class="kop-title-kicker">${escapeHtml(KOP_SURAT_FALLBACK_LINES.titleLine1)}</div>
          <div class="kop-title-main">${escapeHtml(KOP_SURAT_FALLBACK_LINES.titleLine2)}</div>
          <div class="kop-sub">${escapeHtml(KOP_SURAT_FALLBACK_LINES.addressLine)}</div>
          <div class="kop-contact">${escapeHtml(KOP_SURAT_FALLBACK_LINES.contactLine)}</div>
        </div>
        <div class="kop-logo-spacer" aria-hidden="true"></div>
      </div>
      <div class="kop-rule" aria-hidden="true"></div>
    </div>
  `;

  const sigHtml = signatures
    ? `
      <div class="signatures">
        <div class="sig-col">
          <div>Mengetahui,</div>
          <div class="sig-role">${escapeHtml(signatures.leftTitle)}</div>
          <div class="sig-space"></div>
          <div class="sig-name">( ${escapeHtml(signatures.leftName)} )</div>
        </div>
        <div class="sig-col">
          <div>${escapeHtml(signatures.rightDate)}</div>
          <div class="sig-role">${escapeHtml(signatures.rightTitle)}</div>
          <div class="sig-space"></div>
          <div class="sig-name">( ${escapeHtml(signatures.rightName)} )</div>
        </div>
      </div>
    `
    : '';

  const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(documentTitle)} — ${escapeHtml(profile.name)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
      rel="stylesheet"
    />
    <style>
      ${fontFaceCss}
      @page {
        size: ${pageW}mm ${pageH}mm;
        margin: ${PAGE_MARGIN_MM}mm ${PAGE_MARGIN_MM}mm ${PAGE_MARGIN_MM}mm ${PAGE_MARGIN_MM}mm;
      }
      *, *::before, *::after {
        box-sizing: border-box;
        font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #f5f5f4;
        color: #1C1917;
        font-size: 10.5px;
        line-height: 1.42;
      }
      .page-sheet {
        width: ${pageW}mm;
        min-height: ${pageH}mm;
        margin: 12px auto 24px;
        padding: ${PAGE_MARGIN_MM}mm;
        background: #ffffff;
        box-shadow: 0 2px 14px rgba(0, 0, 0, 0.08);
      }
      .toolbar {
        width: ${pageW}mm;
        margin: 12px auto 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 14px;
        background: #ffffff;
        border: 1px solid #d6d3d1;
        border-radius: 8px;
      }
      .toolbar-info {
        font-size: 11.5px;
        color: #57534e;
        font-weight: 500;
      }
      .toolbar-actions {
        display: flex;
        gap: 8px;
      }
      .btn-print {
        background: #0F5132;
        color: #ffffff;
        border: none;
        padding: 8px 16px;
        border-radius: 6px;
        font-weight: 600;
        cursor: pointer;
        font-size: 12px;
      }
      .btn-close {
        background: #f5f5f4;
        color: #44403c;
        border: 1px solid #d6d3d1;
        padding: 8px 14px;
        border-radius: 6px;
        font-weight: 500;
        cursor: pointer;
        font-size: 12px;
      }
      .kop-wrap {
        width: 100%;
        margin: 0 0 14px 0;
        padding: 0;
      }
      .kop-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 0 4px 4px;
      }
      .kop-logo-slot,
      .kop-logo-spacer {
        width: ${landscape ? '48px' : '50px'};
        height: ${landscape ? '48px' : '50px'};
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .kop-logo {
        width: ${landscape ? '48px' : '50px'};
        height: ${landscape ? '48px' : '50px'};
        object-fit: contain;
        display: block;
      }
      .kop-text {
        flex: 1;
        text-align: center;
        color: #0F172A;
      }
      .kop-title-kicker {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.14em;
        line-height: 1.2;
        color: #0F5132;
      }
      .kop-title-main {
        font-size: ${landscape ? '19px' : '18px'};
        font-weight: 800;
        letter-spacing: 0.04em;
        line-height: 1.18;
        color: #111827;
      }
      .kop-sub {
        font-size: 9.2px;
        font-weight: 600;
        letter-spacing: 0.02em;
        line-height: 1.35;
        margin-top: 2px;
        color: #292524;
      }
      .kop-contact {
        font-size: 9px;
        font-weight: 500;
        line-height: 1.3;
        margin-top: 1px;
        color: #44403C;
      }
      .kop-rule {
        width: 100%;
        height: 5px;
        margin-top: 6px;
        border-top: 2.5px solid #111827;
        border-bottom: 1px solid #111827;
      }
      .doc-title {
        text-align: center;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        color: #111827;
        margin: 0 0 3px 0;
      }
      .doc-subtitle {
        text-align: center;
        font-size: 10px;
        font-weight: 500;
        color: #57534E;
        margin: 0 0 12px 0;
      }
      .summary-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        margin-bottom: 12px;
      }
      .summary-box {
        border: 1px solid #D6D3D1;
        background: #FAF9F5;
        border-radius: 6px;
        padding: 7px 11px;
      }
      .summary-label {
        font-size: 9.5px;
        font-weight: 500;
        color: #57534E;
      }
      .summary-val {
        font-size: 12.5px;
        font-weight: 700;
        margin-top: 2px;
        color: #1C1917;
        font-variant-numeric: tabular-nums;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 4px;
        table-layout: auto;
      }
      thead {
        display: table-header-group;
      }
      tfoot {
        display: table-footer-group;
      }
      tr {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      th, td {
        border: 1px solid #CBD5E1;
        padding: 6px 8px;
        vertical-align: top;
        font-size: 10px;
        line-height: 1.38;
        word-wrap: break-word;
      }
      th {
        background: #E8F3EE !important;
        color: #0B3D25 !important;
        border-top: 1.5px solid #0F5132;
        border-bottom: 1.5px solid #0F5132;
        font-weight: 700;
        font-size: 10px;
        text-align: left;
        vertical-align: middle;
      }
      tbody tr:nth-child(even) td {
        background: #FAFAF9;
      }
      tfoot td {
        background: #F5F5F4 !important;
        color: #1C1917 !important;
        border-top: 1.5px solid #44403C;
        font-weight: 700;
      }
      .text-left, .left { text-align: left; }
      .text-center, .center { text-align: center; }
      .text-right, .right { text-align: right; }
      .tabular { font-variant-numeric: tabular-nums; }
      .text-green { color: #0F5132; font-weight: 600; }
      .text-red { color: #B91C1C; font-weight: 600; }
      .signatures {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 32px;
        margin-top: 26px;
        text-align: center;
        font-size: 10.5px;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      .sig-role { font-weight: 600; margin-top: 2px; color: #1C1917; }
      .sig-space { height: 52px; }
      .sig-name { font-weight: 700; text-decoration: underline; color: #111827; }
      .org-tier {
        margin-bottom: 14px;
        text-align: center;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .org-tier-label {
        font-size: 9.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #57534E;
        margin-bottom: 6px;
      }
      .org-nodes {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px;
      }
      .org-node {
        border: 1px solid #0F5132;
        border-radius: 6px;
        padding: 8px 12px;
        min-width: 170px;
        max-width: 220px;
        background: #FAF9F5;
      }
      .org-node-top {
        background: #E8F3EE;
        color: #0B3D25;
        border: 1.5px solid #0F5132;
      }
      .org-role { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
      .org-name { font-size: 11.5px; font-weight: 700; margin-top: 2px; }
      .org-sec { font-size: 9.5px; color: #44403C; margin-top: 2px; }
      @media print {
        html, body {
          background: #ffffff !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        .page-sheet {
          width: auto !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          box-shadow: none !important;
        }
        .no-print-tab { display: none !important; }
      }
    </style>
  </head>
  <body>
    <div class="toolbar no-print-tab">
      <div class="toolbar-info">Ukuran Kertas: F4 (${pageW} × ${pageH} mm) · Margin 1 cm (${PAGE_MARGIN_MM} mm) di semua sisi · Font: Plus Jakarta Sans</div>
      <div class="toolbar-actions">
        <button class="btn-print" onclick="window.print()">Cetak Dokumen</button>
        <button class="btn-close" onclick="window.close()">Tutup Tab</button>
      </div>
    </div>

    <div class="page-sheet">
      ${kopHtml}

      <div class="doc-title">${escapeHtml(documentTitle)}</div>
      ${subtitle ? `<div class="doc-subtitle">${escapeHtml(subtitle)}</div>` : ''}

      ${bodyHtml}
      ${sigHtml}
    </div>

    <script>
      window.addEventListener('load', function () {
        var triggered = false;
        function runPrint() {
          if (triggered) return;
          triggered = true;
          window.print();
        }
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(function () {
            setTimeout(runPrint, 180);
          });
          setTimeout(runPrint, 1200);
        } else {
          setTimeout(runPrint, 300);
        }
      });
    </script>
  </body>
</html>`;

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
}
