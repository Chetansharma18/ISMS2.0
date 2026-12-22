const BLOCKED_EMBEDDED_EXTENSIONS = new Set([
  '.exe', '.dll', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.js', '.vbs', '.scr',
  '.php', '.asp', '.aspx', '.jsp', '.py', '.rb', '.pl', '.jar', '.com', '.pif',
  '.hta', '.svg', '.html', '.htm'
]);

const MAX_DOCUMENT_NAME_LENGTH = 120;

/** Returns the file name without its final extension (e.g. "report.pdf" -> "report"). */
export function stripFileExtension(fileName: string): string {
  const clean = (fileName || '').trim();
  const dot = clean.lastIndexOf('.');
  return dot > 0 ? clean.slice(0, dot) : clean;
}

/** Returns the lowercase extension including the leading dot (e.g. ".pdf"), or "". */
export function extractFileExtension(fileName: string): string {
  const clean = (fileName || '').trim();
  const dot = clean.lastIndexOf('.');
  return dot > 0 ? clean.slice(dot).toLowerCase() : '';
}

/** Validates the user-entered document name against filename safety rules. */
export function validateDocumentName(rawName: string): string | null {
  const name = (rawName || '').trim();
  if (!name) return 'Document name is required.';
  if (name.length > MAX_DOCUMENT_NAME_LENGTH) {
    return `Document name cannot exceed ${MAX_DOCUMENT_NAME_LENGTH} characters.`;
  }
  if (!/[a-zA-Z0-9]/.test(name)) {
    return 'Document name must contain at least one letter or digit.';
  }
  const parts = name.split('.').filter(Boolean);
  for (let i = 1; i < parts.length; i++) {
    const ext = `.${parts[i].toLowerCase()}`;
    if (BLOCKED_EMBEDDED_EXTENSIONS.has(ext)) {
      return `Document name cannot contain a disallowed extension (${ext}).`;
    }
  }
  return null;
}

/**
 * Computes the sanitized final filename using the user's custom document name
 * while preserving the selected file's original extension.
 */
export function buildCustomFileName(
  originalFileName: string,
  customName: string,
  index = 0,
  total = 1
): string {
  const ext = extractFileExtension(originalFileName);
  let base = (customName || '').trim();

  // Avoid duplicating the extension if the user typed it manually (e.g. "PAN.pdf" + ".pdf").
  if (ext && base.toLowerCase().endsWith(ext)) {
    base = base.slice(0, -ext.length).trim();
  }

  // Strip OS-unsafe characters while keeping readable names.
  base = base
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s-]+|[.\s-]+$/g, '');

  if (!base) {
    base = stripFileExtension(originalFileName) || 'document';
  }

  const suffix = total > 1 ? `_${index + 1}` : '';
  return `${base}${suffix}${ext}`;
}

/** Returns a new `File` with the same contents/type and the user's custom name + original extension. */
export function buildRenamedFile(file: File, customName: string, index = 0, total = 1): File {
  const finalName = buildCustomFileName(file.name, customName, index, total);
  return new File([file], finalName, {
    type: file.type,
    lastModified: file.lastModified
  });
}
