import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActionModalComponent } from '../action-modal/action-modal.component';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';
import { InputDirective } from '../form-controls/input/input.directive';
import { buildCustomFileName, stripFileExtension, validateDocumentName } from '../../utils/file-rename.util';
import { DocumentUploadModalService } from './document-upload-modal.service';

/**
 * Global Document Upload popup mounted once in `AppComponent`.
 * 1. Top field: enter the Document Name.
 * 2. Below: select the document from the local system.
 * On Upload, the selected file is renamed to match the entered Document Name (preserving its extension).
 */
@Component({
  selector: 'app-document-upload-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ActionModalComponent, ButtonComponent, IconComponent, InputDirective],
  template: `
    <app-action-modal
      [isOpen]="isOpen()"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Upload"
      [showPrimaryArrow]="false"
      secondaryLabel="Cancel"
      maxWidthClass="max-w-[480px]"
      (primaryAction)="submit()"
      (secondaryAction)="close()"
      (close)="close()"
    >
      <div class="text-left space-y-4 font-sans">
        <div class="space-y-0.5">
          <h2 class="text-lg font-bold text-[#1E3A5F] leading-tight">Upload Document</h2>
          <p class="text-xs text-slate-500">Enter the document name and select the file from your device.</p>
        </div>

        <!-- 1. Document Name -->
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1.5" for="globalUploadDocName">
            Document Name <span class="text-rose-600">*</span>
          </label>
          <input
            id="globalUploadDocName"
            appInput
            type="text"
            maxlength="120"
            placeholder="Enter document name"
            [ngModel]="documentName()"
            (ngModelChange)="onNameChange($event)"
            [invalid]="!!nameError()"
            class="w-full"
          />
          @if (nameError(); as err) {
            <p class="text-[11px] text-rose-600 mt-1" role="alert">{{ err }}</p>
          } @else if (previewFileName(); as preview) {
            <p class="text-[11px] text-slate-500 mt-1 truncate" [title]="preview">
              Saved as: <span class="font-medium text-slate-700">{{ preview }}</span>
            </p>
          }
        </div>

        <!-- 2. Select Document from Local System -->
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1.5">
            Select Document <span class="text-rose-600">*</span>
          </label>
          <input
            #nativePicker
            type="file"
            data-native-file-picker="true"
            [attr.accept]="acceptAttr() || null"
            [multiple]="isMultiple()"
            (change)="onFilesChosen($event)"
            class="hidden"
          />
          <div class="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-3.5 space-y-2.5">
            <div class="flex items-center justify-between gap-3 flex-wrap">
              <button
                appButton
                variant="outline"
                size="sm"
                type="button"
                (click)="nativePicker.click()"
              >
                <app-icon name="upload" size="sm" />
                <span>{{ selectedFiles().length ? 'Change File' : 'Choose File' }}</span>
              </button>
              @if (acceptHint(); as hint) {
                <span class="text-[11px] text-slate-500">{{ hint }}</span>
              }
            </div>

            @if (selectedFiles().length > 0) {
              <ul class="space-y-1 text-xs text-slate-700">
                @for (file of selectedFiles(); track $index) {
                  <li class="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-slate-200">
                    <span class="flex items-center gap-1.5 min-w-0">
                      <app-icon name="document" size="xs" class="text-[#7C0E44] shrink-0" />
                      <span class="truncate font-medium" [title]="file.name">{{ file.name }}</span>
                    </span>
                    <span class="text-[11px] text-slate-500 tabular-nums shrink-0">{{ formatSize(file.size) }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-[11px] text-slate-500 m-0">No file selected yet.</p>
            }
          </div>
          @if (fileError(); as err) {
            <p class="text-[11px] text-rose-600 mt-1" role="alert">{{ err }}</p>
          }
        </div>
      </div>
    </app-action-modal>
  `
})
export class DocumentUploadModalComponent {
  private readonly service = inject(DocumentUploadModalService);
  private readonly destroyRef = inject(DestroyRef);

  readonly isOpen = computed(() => this.service.activeRequest() !== null);
  readonly acceptAttr = computed(() => this.service.activeRequest()?.accept ?? '');
  readonly isMultiple = computed(() => this.service.activeRequest()?.multiple ?? false);

  readonly documentName = signal('');
  readonly selectedFiles = signal<File[]>([]);
  readonly submitted = signal(false);

  readonly nameError = computed(() => {
    if (!this.submitted()) return null;
    return validateDocumentName(this.documentName());
  });

  readonly fileError = computed(() => {
    if (!this.submitted()) return null;
    return this.selectedFiles().length === 0 ? 'Please select a document from your device.' : null;
  });

  readonly acceptHint = computed(() => {
    const raw = this.acceptAttr().trim();
    if (!raw) return '';
    const tokens = raw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => (s.startsWith('.') ? s.slice(1).toUpperCase() : s));
    return tokens.length > 0 ? `Allowed: ${Array.from(new Set(tokens)).join(', ')}` : '';
  });

  readonly previewFileName = computed(() => {
    const files = this.selectedFiles();
    const name = this.documentName().trim();
    if (files.length === 0 || !name) return '';
    return buildCustomFileName(files[0].name, name, 0, files.length);
  });

  constructor() {
    const unregister = this.service.registerGlobalInterceptor();
    this.destroyRef.onDestroy(unregister);

    // Reset modal fields each time a new upload request opens.
    effect(() => {
      if (this.service.activeRequest()) {
        this.documentName.set('');
        this.selectedFiles.set([]);
        this.submitted.set(false);
      }
    });
  }

  onNameChange(value: string): void {
    this.documentName.set(value);
  }

  onFilesChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';
    if (files.length === 0) return;

    this.selectedFiles.set(files);
    // Convenience: if user picks a file before typing a name, pre-fill the input so they can edit or accept it.
    if (!this.documentName().trim()) {
      this.documentName.set(stripFileExtension(files[0].name));
    }
  }

  submit(): void {
    this.submitted.set(true);
    if (validateDocumentName(this.documentName()) || this.selectedFiles().length === 0) {
      return;
    }
    this.service.confirm(this.documentName(), this.selectedFiles());
  }

  close(): void {
    this.service.cancel();
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
