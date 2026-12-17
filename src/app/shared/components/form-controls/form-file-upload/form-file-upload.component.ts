import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy, OnChanges, SimpleChanges, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FileDoc } from '../../../../features/registration/models/otr-form.model';
import { DocumentViewerService } from '../../../../core/services/document-viewer.service';
import { ButtonComponent } from '../../button/button.component';
import { IconComponent } from '../../icon/icon.component';
import { LoaderComponent } from '../../loader/loader.component';

@Component({
  selector: 'app-form-file-upload',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, ButtonComponent, IconComponent, LoaderComponent],
  template: `
    <div class="w-full flex flex-col font-sans">
      <!-- Label -->
      <div class="flex items-center justify-between mb-1.5">
        <label class="text-xs sm:text-[13px] font-semibold text-[#1A2240] select-none">
          {{ label }}
          @if (required) {
            <span class="text-rose-500 font-bold ml-0.5">*</span>
          }
        </label>
        @if (hint) {
          <span class="text-[11px] text-[#8A90A6] font-normal">{{ hint }}</span>
        }
      </div>

      <!-- Hidden native file input -->
      <input
        #fileInput
        type="file"
        [accept]="effectiveAccept"
        [disabled]="disabled"
        (change)="onFileSelected($event)"
        class="hidden"
      />

      <!-- 0. UPLOADING / IDENTIFYING ANIMATION STATE -->
      @if (uploading) {
        <div
          class="relative overflow-hidden w-full flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-lg border border-[#7C0E44]/35 bg-[#FCF8FA] shadow-2xs"
          role="status"
          aria-live="polite"
        >
          <div class="doc-scan-beam pointer-events-none absolute inset-y-0 w-1/3" aria-hidden="true"></div>
          <div class="relative z-10 flex items-center gap-3 min-w-0">
            <div class="w-8.5 h-8.5 rounded-md bg-[#FCF0F2] text-[#7C0E44] flex items-center justify-center shrink-0">
              <app-icon [name]="identifying ? 'identification' : 'document'" size="sm" [stroke]="2" class="animate-pulse" />
            </div>
            <div class="min-w-0">
              <span class="block text-xs sm:text-[13px] font-semibold text-[#7C0E44] truncate">
                {{ uploadPrompt || (identifying ? 'Identifying document...' : 'Uploading & validating document...') }}
              </span>
              <span class="block text-[11px] text-[#625663] font-normal mt-0.5 truncate">
                {{ identifying ? 'Checking identity proof format and validity' : 'Checking file format and signature' }}
              </span>
            </div>
          </div>
          <div class="relative z-10 flex items-center gap-2 shrink-0 w-24">
            <app-loader activity="file-upload" scope="inline" />
          </div>
        </div>
      } @else if (!fileDoc || fileDoc.status !== 'uploaded') {
        <!-- 1. EMPTY STATE: Compact & Professional Upload Button or Dropzone Card -->
        @if (dropzoneStyle) {
          <div
            (click)="triggerFileSelect(fileInput)"
            [class.opacity-50]="disabled"
            [class.cursor-not-allowed]="disabled"
            class="w-full flex items-center justify-between p-3 sm:p-3.5 rounded-lg border border-[#E4E7F1] bg-white hover:bg-[#F8F9FD] transition-colors cursor-pointer shadow-2xs group"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-8.5 h-8.5 rounded-md bg-[#F8F9FD] flex items-center justify-center text-[#525B76] group-hover:text-[#0B2A6B] group-hover:bg-[#FDEEF4] transition-colors shrink-0">
                <app-icon name="document" size="sm" [stroke]="2" />
              </div>
              <div class="min-w-0 text-left">
                <span class="block text-xs sm:text-[13px] font-semibold text-[#1A2240] group-hover:text-[#0B2A6B] truncate">
                  {{ uploadPrompt || ('Upload ' + (label || 'document')) }}
                </span>
<<<<<<< HEAD
                <span class="block text-[11px] text-[#625663] font-normal mt-0.5">
                  Allowed: {{ allowedTypesLabel }} &bull; Max {{ maxSizeMb }} MB
=======
                <span class="block text-[11px] text-[#525B76] font-normal mt-0.5">
                  PDF, JPG, PNG &bull; Max {{ maxSizeMb }} MB
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                </span>
              </div>
            </div>
            <app-icon name="upload" size="sm" [stroke]="2" class="text-slate-400 group-hover:text-[#0B2A6B] shrink-0" />
          </div>
        } @else {
          <div class="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              (click)="triggerFileSelect(fileInput)"
              [disabled]="disabled"
              class="px-3 py-1.5 rounded border border-[#E4E7F1] bg-white hover:bg-[#F8F9FD] text-xs font-semibold text-[#1A2240] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs shrink-0 flex items-center gap-1.5"
            >
              <app-icon name="upload" size="sm" [stroke]="2" class="text-slate-600" />
              <span>Upload Document</span>
            </button>
<<<<<<< HEAD
            <span class="text-[11px] text-[#625663] truncate">
              (Allowed: {{ allowedTypesLabel }} &bull; Max {{ maxSizeMb }} MB)
            </span>
          </div>
        }
      } @else {
        <!-- 2. UPLOADED STATE: Document Name, Size, View & Change Actions -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3 py-2 bg-[#FCF8FA] border border-[#EADCE2] rounded-md text-xs shadow-2xs">
          <!-- File info: Extension Icon, Name and Size Badge -->
=======
            <span class="text-[11px] text-[#525B76] truncate">
              (PDF, JPG, PNG &bull; Max {{ maxSizeMb }}MB)
            </span>
          </div>
        }
      }

      <!-- 2. UPLOADED STATE: Document Name, Size, View & Change Actions -->
      @if (fileDoc && fileDoc.status === 'uploaded') {
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3 py-2 bg-[#F8F9FD] border border-[#E4E7F1] rounded-md text-xs shadow-2xs">
          <!-- File info: Icon, Name and Size Badge -->
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            @switch (fileKind(fileDoc.fileName)) {
              @case ('pdf') {
                <app-icon name="pdf-badge" solid size="auto" class="w-4.5 h-4.5 text-[#E5252A] select-none shrink-0" />
              }
              @case ('image') {
                <app-icon name="camera" size="sm" class="text-sky-700 select-none shrink-0" />
              }
              @default {
                <app-icon name="document" size="sm" class="text-[#7C0E44] select-none shrink-0" />
              }
            }

            <div class="flex items-center gap-2 min-w-0 flex-wrap">
              <span class="font-medium text-[#1A2240] truncate max-w-[180px] sm:max-w-xs" [title]="fileDoc.fileName">
                {{ fileDoc.fileName }}
              </span>
              <!-- Prominent Size Badge -->
              <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-white border border-[#E4E7F1] text-[#1A2240] shadow-2xs shrink-0">
                {{ fileDoc.fileSize }}
              </span>
            </div>
          </div>

          <!-- Actions Toolbar: View, Replace, Remove matching Image 2 -->
          <div class="flex items-center gap-1.5 shrink-0 sm:ml-auto">
            <!-- View Option -> Opens in Chrome Tab -->
            <button
              appButton
              variant="ghost"
              size="sm"
              iconOnly
              type="button"
              (click)="openPreview()"
              title="View Document"
              aria-label="View Document"
            >
              <app-icon name="eye" size="sm" />
            </button>

            @if (!disabled) {
              <!-- Replace Option -->
              <button
                appButton
                variant="ghost"
                size="sm"
                iconOnly
                type="button"
                (click)="triggerFileSelect(fileInput)"
                title="Replace Document"
                aria-label="Replace Document"
              >
                <app-icon name="refresh" size="sm" />
              </button>

              <!-- Remove Option -->
              <button
                appButton
                variant="ghost"
                size="sm"
                iconOnly
                type="button"
                (click)="removeFile(fileInput)"
                title="Remove Document"
                aria-label="Remove Document"
              >
                <app-icon name="trash" size="sm" class="text-rose-600" />
              </button>
            }
          </div>
        </div>
      }

      <!-- Error message -->
      @if (displayError) {
        <div class="form-error-text text-rose-600 font-medium mt-0.5 flex items-center gap-1 leading-tight animate-fade-in" style="font-size: 11px !important; line-height: 14px !important;">
          <app-icon name="error" size="xs" [stroke]="2.5" />
          <span style="font-size: 11px !important; line-height: 14px !important;">{{ displayError }}</span>
        </div>
      }
    </div>
  `,
  styles: [`
    .form-error-text {
      font-size: 11px !important;
      line-height: 14px !important;
    }
    .doc-scan-beam {
      background: linear-gradient(90deg, transparent 0%, rgba(124, 14, 68, 0.14) 50%, transparent 100%);
      animation: docScanBeam 1.25s ease-in-out infinite;
    }
    @keyframes docScanBeam {
      0% { transform: translateX(-120%); }
      100% { transform: translateX(320%); }
    }
  `]
})
export class FormFileUploadComponent implements OnChanges {
  private docViewer = inject(DocumentViewerService);
  private readonly blockedEmbeddedExtensions = new Set([
    '.exe', '.dll', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.js', '.vbs', '.scr',
    '.php', '.asp', '.aspx', '.jsp', '.py', '.rb', '.pl', '.jar', '.com', '.pif',
    '.hta', '.svg', '.html', '.htm'
  ]);
  readonly localError = signal<string | null>(null);

  @Input() label: string = '';
  @Input() fileDoc: FileDoc | null = null;
  @Input() accept: string = '.pdf,.png,.jpg,.jpeg';
  @Input() maxSizeMb: number = 25;
  @Input() required: boolean = false;
  @Input() disabled: boolean = false;
  @Input() uploading: boolean = false;
  @Input() identifying: boolean = false;
  @Input() dropzoneStyle: boolean = false;
  @Input() uploadPrompt?: string;
  @Input() hint?: string;
  @Input() error?: string;

  /**
   * The parent uploads to the backend: the control only emits `fileSelected` / `removeRequested` / `viewRequested`
   * after checking file type, filename safety and size limits locally.
   */
  @Input() serverUpload: boolean = false;

  @Output() fileChange = new EventEmitter<FileDoc | null>();
  @Output() fileDocChange = new EventEmitter<FileDoc | null>();
  @Output() fileSelected = new EventEmitter<File>();
  @Output() removeRequested = new EventEmitter<void>();
  @Output() viewRequested = new EventEmitter<void>();

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['error'] || changes['fileDoc']) {
      this.localError.set(null);
    }
  }

  get effectiveAccept(): string {
    const raw = (this.accept ?? '').trim();
    return raw || '.pdf,.jpg,.jpeg,.png';
  }

  get allowedExtensions(): string[] {
    const parsed = this.effectiveAccept
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(s => s.startsWith('.'));
    return parsed.length > 0 ? Array.from(new Set(parsed)) : ['.pdf', '.jpg', '.jpeg', '.png'];
  }

  get allowedTypesLabel(): string {
    return this.allowedExtensions.map(ext => ext.replace(/^\./, '').toUpperCase()).join(', ');
  }

  get displayError(): string | undefined {
    return this.error || this.localError() || undefined;
  }

  triggerFileSelect(input: HTMLInputElement): void {
    if (!this.disabled) {
      input.click();
    }
  }

  openPreview(): void {
    if (this.serverUpload) {
      this.viewRequested.emit();
      return;
    }
    if (this.fileDoc) {
      this.docViewer.openDocument(this.fileDoc, this.label);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) {
      return;
    }

    const file = input.files[0];
    const validationError = this.validateSelectedFile(file);
    if (validationError) {
      this.localError.set(validationError);
      input.value = '';
      return;
    }

    this.localError.set(null);
    if (this.serverUpload) {
      this.fileSelected.emit(file);
      input.value = '';
      return;
    }

    const sizeInMb = file.size / (1024 * 1024);
    const objectUrl = this.docViewer.registerFile(file.name, file);

    const doc: FileDoc = {
      fileName: file.name,
      fileSize: `${sizeInMb.toFixed(2)} MB`,
      uploadDate: new Date().toLocaleDateString('en-GB'),
      status: 'uploaded',
      fileUrl: objectUrl
    };

    this.fileDoc = doc;
    this.fileChange.emit(doc);
    this.fileDocChange.emit(doc);
    input.value = '';
  }

  private validateSelectedFile(file: File): string | null {
    const name = (file.name ?? '').trim();
    if (!name) return 'Please select a valid file.';

    const dotIdx = name.lastIndexOf('.');
    const ext = dotIdx >= 0 ? name.slice(dotIdx).toLowerCase() : '';
    const stem = dotIdx >= 0 ? name.slice(0, dotIdx) : name;

    if (!stem.trim() || !/[a-zA-Z0-9]/.test(stem)) {
      return 'File name must contain letters or digits before the extension.';
    }

    const innerParts = stem.split('.').filter(Boolean);
    for (let i = 1; i < innerParts.length; i++) {
      const innerExt = `.${innerParts[i].toLowerCase()}`;
      if (this.blockedEmbeddedExtensions.has(innerExt)) {
        return `File name contains a disallowed embedded extension (${innerExt}).`;
      }
    }

    const allowed = this.allowedExtensions;
    if (!ext || !allowed.includes(ext)) {
      return `Only ${this.allowedTypesLabel} files are allowed.`;
    }

    if (file.size === 0) {
      return 'The selected file is empty.';
    }

    const maxBytes = this.maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return `File size (${sizeMb} MB) exceeds the maximum limit of ${this.maxSizeMb} MB.`;
    }

    return null;
  }

  removeFile(input: HTMLInputElement): void {
    input.value = '';
    if (this.serverUpload) {
      this.removeRequested.emit();
      return;
    }
    this.fileDoc = null;
    this.fileChange.emit(null);
    this.fileDocChange.emit(null);
    input.value = '';
  }

  fileKind(fileName: string): 'pdf' | 'image' | 'other' {
    const ext = (fileName ?? '').trim().toLowerCase().split('.').pop();
    if (ext === 'pdf') return 'pdf';
    if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') return 'image';
    return 'other';
  }
}
