import { jsPDF } from 'jspdf';

export type PdfRgb = readonly [number, number, number];

export interface RsldcKeyValueRow {
  label: string;
  value: string;
  valueColor?: PdfRgb;
  boldValue?: boolean;
}

export const RSLDC_PDF_COLORS = {
  green: [46, 91, 39] as PdfRgb,
  navy: [30, 58, 95] as PdfRgb,
  text: [15, 23, 42] as PdfRgb,
  muted: [100, 116, 139] as PdfRgb,
  success: [21, 128, 61] as PdfRgb,
  danger: [185, 28, 28] as PdfRgb,
  rule: [203, 213, 225] as PdfRgb
};

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 18;
const FOOTER_LIMIT_Y = PAGE_H - 20;

const HINDI_TITLE = 'राजस्थान कौशल एवं आजीविका विकास निगम';
const OFFICE_ADDRESS = 'EMI Campus, J-8-A, Jhalana Institutional Area, Jaipur - 302004 (Rajasthan)';

let cachedLogoPromise: Promise<string | null> | undefined;
let cachedHindiImg: { dataUrl: string; widthMm: number; heightMm: number } | null | undefined;

/** Loads and caches `/rsldc-logo.png` once in memory for all RSLDC PDF documents. */
export function loadRsldcLogo(): Promise<string | null> {
  if (!cachedLogoPromise) {
    cachedLogoPromise = new Promise<string | null>(resolve => {
      if (typeof Image === 'undefined' || typeof document === 'undefined') return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const size = 240;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0, size, size);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = '/rsldc-logo.png';
    });
  }
  return cachedLogoPromise;
}

/** Renders the Hindi subtitle once via offscreen canvas so Devanagari glyphs stay crisp without bundling a font. */
function getHindiTitleImage(): { dataUrl: string; widthMm: number; heightMm: number } | null {
  if (cachedHindiImg !== undefined) return cachedHindiImg;
  if (typeof document === 'undefined') {
    cachedHindiImg = null;
    return null;
  }
  try {
    const scale = 3;
    const fontPx = 20 * scale;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      cachedHindiImg = null;
      return null;
    }
    const font = `600 ${fontPx}px "Kohinoor Devanagari", "Noto Sans Devanagari", "Devanagari Sangam MN", sans-serif`;
    ctx.font = font;
    const metrics = ctx.measureText(HINDI_TITLE);
    const padX = 10 * scale;
    const widthPx = Math.ceil(metrics.width + padX * 2);
    const heightPx = Math.ceil(fontPx * 1.5);

    canvas.width = widthPx;
    canvas.height = heightPx;
    ctx.font = font;
    ctx.fillStyle = '#4A3E36';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(HINDI_TITLE, widthPx / 2, heightPx / 2);

    const heightMm = 7.2;
    const widthMm = (widthPx / heightPx) * heightMm;
    cachedHindiImg = { dataUrl: canvas.toDataURL('image/png'), widthMm, heightMm };
  } catch {
    cachedHindiImg = null;
  }
  return cachedHindiImg;
}

/** Draws the official RSLDC letterhead (logo, green English title, Hindi subtitle, navy enterprise line, address). */
export async function drawRsldcLetterhead(doc: jsPDF): Promise<number> {
  const logo = await loadRsldcLogo();
  const hindiImg = getHindiTitleImage();

  if (logo) {
    try {
      doc.addImage(logo, 'PNG', 20, 12, 24, 24);
    } catch {
      // Ignore logo decode failures and keep text letterhead centered.
    }
  }

  const textCenterX = logo ? 118 : PAGE_W / 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...RSLDC_PDF_COLORS.green);
  doc.text('Rajasthan Skill and Livelihoods Development Corporation', textCenterX, 18.5, { align: 'center' });

  if (hindiImg) {
    doc.addImage(
      hindiImg.dataUrl,
      'PNG',
      textCenterX - hindiImg.widthMm / 2,
      20.5,
      hindiImg.widthMm,
      hindiImg.heightMm
    );
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...RSLDC_PDF_COLORS.navy);
  doc.text('A Government of Rajasthan Enterprise', textCenterX, 32.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...RSLDC_PDF_COLORS.text);
  doc.text(OFFICE_ADDRESS, PAGE_W / 2, 41, { align: 'center' });

  return 50;
}

/** Draws a centered bold underlined document title and returns the next Y position. */
export function drawUnderlinedTitle(doc: jsPDF, y: number, title: string): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...RSLDC_PDF_COLORS.text);
  doc.text(title, PAGE_W / 2, y, { align: 'center' });

  const width = doc.getTextWidth(title);
  doc.setDrawColor(...RSLDC_PDF_COLORS.text);
  doc.setLineWidth(0.4);
  doc.line(PAGE_W / 2 - width / 2, y + 1.3, PAGE_W / 2 + width / 2, y + 1.3);

  return y + 12;
}

/** Draws aligned `Label : Value` rows matching the official RSLDC receipt/notice format, paginating if needed. */
export function drawRsldcKeyValueRows(
  doc: jsPDF,
  startY: number,
  rows: readonly RsldcKeyValueRow[],
  options?: { labelX?: number; colonX?: number; valueX?: number; rowGap?: number }
): number {
  const labelX = options?.labelX ?? 52;
  const colonX = options?.colonX ?? 102;
  const valueX = options?.valueX ?? 110;
  const valueW = PAGE_W - valueX - MARGIN_X;
  const lineHeight = 5.2;
  const rowGap = options?.rowGap ?? 3.6;

  let y = startY;
  for (const row of rows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const labelLines = doc.splitTextToSize(row.label, colonX - labelX - 3) as string[];

    doc.setFont('helvetica', row.boldValue ? 'bold' : 'normal');
    doc.setFontSize(10);
    const valueLines = doc.splitTextToSize(row.value || '-', valueW) as string[];

    const firstChunkH = Math.max(labelLines.length, 1) * lineHeight;
    if (y + firstChunkH > FOOTER_LIMIT_Y) {
      doc.addPage();
      y = 20;
    }

    // Label and colon
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...RSLDC_PDF_COLORS.text);
    doc.text(labelLines, labelX, y);
    doc.text(':', colonX, y);

    // Value (paginates cleanly line-by-line if a multi-item value spans pages)
    doc.setFont('helvetica', row.boldValue ? 'bold' : 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...(row.valueColor ?? RSLDC_PDF_COLORS.text));

    let valueY = y;
    for (let i = 0; i < valueLines.length; i++) {
      if (i > 0 && valueY + lineHeight > FOOTER_LIMIT_Y) {
        doc.addPage();
        valueY = 20;
      }
      doc.text(valueLines[i], valueX, valueY);
      valueY += lineHeight;
    }

    const labelBottom = y + labelLines.length * lineHeight;
    y = Math.max(labelBottom, valueY) + rowGap;
  }

  return y;
}

/** Formats an ISO timestamp into `YYYY/MM/DD HH:mm:ss` (IST), matching RSLDC payment receipts. */
export function formatReceiptTimestamp(iso: string | null | undefined, fallback = '-'): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).formatToParts(date);
    const get = (t: string) => parts.find(p => p.type === t)?.value ?? '00';
    return `${get('year')}/${get('month')}/${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
  } catch {
    return fallback;
  }
}
