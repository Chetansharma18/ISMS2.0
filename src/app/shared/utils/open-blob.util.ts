/**
 * Shows a downloaded file (a PDF) in a new tab, or saves it under `downloadName`. The object URL is released after a
 * minute, long enough for the tab to load it.
 */
export function openBlob(blob: Blob, downloadName?: string): void {
  const url = URL.createObjectURL(blob);
  if (downloadName) {
    const link = document.createElement('a');
    link.href = url;
    link.download = downloadName;
    link.click();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** A safe file name from a reference number: "IPA/RSLDC/EOI/01" -> "IPA-RSLDC-EOI-01.pdf". */
export function pdfFileName(...parts: (string | number | null | undefined)[]): string {
  const name = parts.filter(p => p !== null && p !== undefined && String(p).trim()).join('-').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-');
  return `${name.replace(/^-|-$/g, '') || 'document'}.pdf`;
}
