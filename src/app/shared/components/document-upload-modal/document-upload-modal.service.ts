import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { buildRenamedFile } from '../../utils/file-rename.util';

export interface DocumentUploadRequest {
  targetInput: HTMLInputElement;
  accept: string;
  multiple: boolean;
}

/**
 * Central service that intercepts `<input type="file">` clicks across the entire application
 * (both static and dynamic upload controls) and routes them through the global Document Upload
 * popup so the user can enter a document name before selecting and uploading the local file.
 *
 * Inputs marked with `data-native-file-picker="true"` bypass interception (used by the modal's
 * own file picker and by modals that already collect a document name + file together).
 */
@Injectable({ providedIn: 'root' })
export class DocumentUploadModalService {
  private readonly doc = inject(DOCUMENT);
  private listening = false;
  private boundClickHandler?: (event: Event) => void;

  readonly activeRequest = signal<DocumentUploadRequest | null>(null);

  /** Registers the single global capture-phase click listener (idempotent). */
  registerGlobalInterceptor(): () => void {
    if (this.listening || !this.doc) return () => {};
    this.listening = true;

    this.boundClickHandler = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.type !== 'file') return;
      if (target.disabled || target.dataset['nativeFilePicker'] === 'true') return;

      event.preventDefault();
      event.stopImmediatePropagation();

      this.activeRequest.set({
        targetInput: target,
        accept: target.accept || '',
        multiple: target.multiple
      });
    };

    this.doc.addEventListener('click', this.boundClickHandler, true);

    return () => {
      if (this.boundClickHandler) {
        this.doc.removeEventListener('click', this.boundClickHandler, true);
      }
      this.listening = false;
    };
  }

  /** Cancels the active upload popup without modifying the target input. */
  cancel(): void {
    this.activeRequest.set(null);
  }

  /**
   * Renames the selected local file(s) using `documentName`, injects them into the original
   * `<input type="file">` via `DataTransfer`, and dispatches a real `change` event so the
   * caller's existing upload handler runs seamlessly with the renamed file(s).
   */
  confirm(documentName: string, files: readonly File[]): void {
    const req = this.activeRequest();
    this.activeRequest.set(null);
    if (!req || files.length === 0) return;

    const renamed = files.map((file, idx) => buildRenamedFile(file, documentName, idx, files.length));

    try {
      const dt = new DataTransfer();
      for (const file of renamed) dt.items.add(file);
      req.targetInput.files = dt.files;
      req.targetInput.dispatchEvent(new Event('change', { bubbles: true }));
    } catch {
      // Fallback if DataTransfer is unavailable in a non-standard environment.
      req.targetInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
}
