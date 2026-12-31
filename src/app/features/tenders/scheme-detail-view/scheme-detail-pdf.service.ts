import { Injectable } from '@angular/core';
import { jsPDF } from 'jspdf';
import { formatDateTime } from '../../../shared/utils';
import {
  RSLDC_PDF_COLORS,
  drawRsldcKeyValueRows,
  drawRsldcLetterhead,
  drawUnderlinedTitle,
  type RsldcKeyValueRow
} from '../../../shared/utils/rsldc-pdf.util';
import { EoiDocumentItem, EoiRequiredInfoItem, SchemeTender } from '../tenders.models';
import { isSubmissionClosed } from './scheme-detail-view.util';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 18;

/** Generates PDFs offered on the EOI / Scheme Detail screen in the official RSLDC letterhead format. */
@Injectable({ providedIn: 'root' })
export class SchemeDetailPdfService {
  /** Opens the statutory RFP document extract in a new tab. */
  generateRfpOrSopPdf(_s: SchemeTender, _docItem: EoiDocumentItem): void {
    window.open(encodeURI('/document/ISMS RFP.pdf'), '_blank', 'noopener');
  }

  /** Generates and downloads the official RSLDC-formatted EOI Notice Details PDF. */
  async generateOfficialPdf(
    scheme: SchemeTender,
    rfpDocs: readonly EoiDocumentItem[] = [],
    annexures: readonly EoiDocumentItem[] = [],
    requiredInfo: readonly EoiRequiredInfoItem[] = []
  ): Promise<void> {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    let y = await drawRsldcLetterhead(doc);
    y = drawUnderlinedTitle(doc, y, 'EOI NOTICE DETAILS');
    drawRsldcKeyValueRows(doc, y, this.buildDetailRows(scheme, rfpDocs, annexures, requiredInfo), {
      labelX: 36,
      colonX: 96,
      valueX: 104,
      rowGap: 3.6
    });

    this.drawFooters(doc);

    const safeRef = (scheme.refNo || scheme.schemeName || 'EOI').replace(/[^a-zA-Z0-9_-]/g, '_');
    doc.save(`EOI_Details_${safeRef}.pdf`);
  }

  private buildDetailRows(
    s: SchemeTender,
    rfpDocs: readonly EoiDocumentItem[],
    annexures: readonly EoiDocumentItem[],
    requiredInfo: readonly EoiRequiredInfoItem[]
  ): RsldcKeyValueRow[] {
    const closed = isSubmissionClosed(s);
    const statusLabel = (s.status || (closed ? 'Closed' : 'Open')).toUpperCase();
    const isPositiveStatus = statusLabel === 'OPEN' || statusLabel === 'ACTIVE';

    const rows: RsldcKeyValueRow[] = [
      { label: 'Scheme Name', value: cleanText(s.schemeTitle || s.schemeName) || '-' },
      { label: 'EOI Ref No', value: cleanText(s.refNo) || '-' },
      { label: 'Scheme Category', value: cleanText(s.schemeCategory || s.category) || '-' },
      { label: 'EOI Type', value: cleanText(s.eoiCategory) || '-' },
      { label: 'EOI Duration', value: cleanText(s.eoiDuration) || '-' },
      { label: 'Date of Opening', value: cleanText(s.datePublished) || '-' },
      { label: 'Date of Closing', value: cleanText(s.closingDate) || '-', valueColor: RSLDC_PDF_COLORS.danger, boldValue: true }
    ];

    if (s.isFeeExempted) {
      rows.push({ label: 'Bid Security / Process Fees', value: 'EXEMPTED', valueColor: RSLDC_PDF_COLORS.success, boldValue: true });
    } else {
      rows.push(
        { label: 'Bid Security Amount', value: `${formatPdfMoney(s.emdFee)} (Refundable)` },
        { label: 'Process Fees', value: `${formatPdfMoney(s.processFee)} (Non-Refundable)` }
      );
    }

    rows.push(
      { label: 'Status', value: statusLabel, valueColor: isPositiveStatus ? RSLDC_PDF_COLORS.success : RSLDC_PDF_COLORS.danger, boldValue: true },
      { label: 'Scheme Description', value: cleanText(s.eoiDescription) || 'No description provided.' }
    );

    for (const info of s.publishedInfo ?? []) {
      if (info.label) rows.push({ label: cleanText(info.label), value: cleanText(info.value) || '-' });
    }

    rows.push(
      {
        label: `Scheme Documents (${rfpDocs.length})`,
        value:
          rfpDocs.length > 0
            ? rfpDocs.map((d, i) => `${i + 1}. ${cleanText(d.name)}${d.size ? ` (${cleanText(d.size)})` : ''}`).join('\n')
            : 'No documents attached to this EOI.'
      },
      {
        label: `Prescribed Annexures (${annexures.length})`,
        value:
          annexures.length > 0
            ? annexures.map((a, i) => `${i + 1}. ${cleanText(a.name)}`).join('\n')
            : 'No prescribed annexures specified.'
      },
      {
        label: `Required Documents (${requiredInfo.length})`,
        value:
          requiredInfo.length > 0
            ? requiredInfo.map((r, i) => `${i + 1}. ${cleanText(r.name)}${r.note ? ` — ${cleanText(r.note)}` : ''}`).join('\n')
            : 'No required documents specified.'
      }
    );

    return rows;
  }

  private drawFooters(doc: jsPDF): void {
    const total = doc.getNumberOfPages();
    const generatedOn = formatDateTime(new Date());

    for (let page = 1; page <= total; page++) {
      doc.setPage(page);
      doc.setDrawColor(...RSLDC_PDF_COLORS.rule);
      doc.setLineWidth(0.2);
      doc.line(MARGIN_X, PAGE_H - 14, PAGE_W - MARGIN_X, PAGE_H - 14);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...RSLDC_PDF_COLORS.muted);
      doc.text(`Generated from ISMS 2.0 Portal on ${generatedOn}`, MARGIN_X, PAGE_H - 9.5);
      doc.text(`Page ${page} of ${total}`, PAGE_W - MARGIN_X, PAGE_H - 9.5, { align: 'right' });
    }
  }
}

function cleanText(value: string | null | undefined): string {
  return (value ?? '').replace(/\u20B9/g, 'Rs. ').replace(/\s+/g, ' ').trim();
}

function formatPdfMoney(fee: string | undefined): string {
  const cleaned = cleanText(fee);
  if (!cleaned) return '-';
  return cleaned.startsWith('Rs.') ? cleaned : `Rs. ${cleaned}`;
}
