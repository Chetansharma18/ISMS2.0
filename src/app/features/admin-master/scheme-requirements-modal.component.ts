import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, Observable } from 'rxjs';
import {
  ButtonComponent,
  IconComponent,
  InputDirective
} from '../../shared';
import { SkeletonComponent } from '../../shared';
import { SchemeRequirementsService } from '../../core/services/scheme-requirements.service';
import {
  SchemeRequirementMapping,
  SchemeCustomField
} from '../../core/models/scheme-requirements.model';
<<<<<<< HEAD
import { SchemeMasterItem, DocMasterItem, AnnexureMasterItem, SchemeLinkedMasterFields } from '../../core/models/admin-masters.model';
=======
import { SchemeMasterItem, DocMasterItem, AnnexureMasterItem } from '../../core/models/admin-masters.model';
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
import { DataEngineService } from '../../core/services/data-engine.service';
import { NotificationService } from '../../core/services/notification.service';

@Component({
  selector: 'app-scheme-requirements-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent, 
    CommonModule,
    FormsModule,
    ButtonComponent,
    IconComponent,
    InputDirective
  ],
  template: `
    <div class="space-y-5 animate-in fade-in duration-150">
      <!-- Top Navigation Bar: Back & Done -->
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <button
          appButton
          variant="outline"
          size="sm"
          type="button"
          [disabled]="isSaving()"
          (click)="closeModal()"
          class="group inline-flex items-center gap-2"
        >
          <app-icon name="back" size="sm" />
          <span>Back to Scheme Master</span>
        </button>

        <button
          appButton
          size="sm"
          type="button"
          [disabled]="isLoading() || isSaving()"
          (click)="saveAndClose()"
          class="inline-flex items-center gap-1.5"
        >
          <app-icon name="check" size="xs" />
          <span>{{ isSaving() ? 'Saving...' : 'Done' }}</span>
        </button>
      </div>

      <!-- Main White Container Card -->
      <div class="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5 sm:p-7 space-y-6">
        <!-- Header -->
        <div class="border-b border-slate-200 pb-4">
<<<<<<< HEAD
          <div>
            <h1 class="text-xl sm:text-2xl font-bold text-[#7C0E44] tracking-tight leading-tight">
              Scheme Documents, Annexures &amp; Field Configuration
            </h1>
            <div class="flex items-center gap-2.5 mt-2 flex-wrap">
              <span class="text-xs text-slate-500 font-medium">Scheme:</span>
              <span class="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold bg-[#F8EDF1] text-[#7C0E44] border border-[#EADCE2]">
                {{ scheme()?.schemeName }}
              </span>
              @if (scheme()?.schemeCategory) {
                <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
                  Category: {{ scheme()?.schemeCategory }}
                </span>
              }
              @if (scheme()?.categoryName) {
                <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
                  EOI Category: {{ scheme()?.categoryName }}
                </span>
              }
=======
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <div class="flex items-center gap-3">
              <span class="w-10 h-10 rounded-lg bg-[#FDEEF4] text-[#0B2A6B] flex items-center justify-center shrink-0">
                <app-icon name="clipboard-check" size="lg" />
              </span>
              <div class="min-w-0">
                <h1 class="m-0 text-xl sm:text-2xl font-bold text-[#0B2A6B] tracking-tight leading-tight">
                  Scheme Documents, Annexures &amp; Field Configuration
                </h1>
                <div class="flex items-center gap-2.5 mt-1.5 flex-wrap">
                  <span class="text-xs text-slate-500 font-medium">Scheme:</span>
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold bg-[#FDEEF4] text-[#0B2A6B] border border-[#E4E7F1]">
                    {{ scheme()?.schemeName }}
                  </span>
                  @if (scheme()?.schemeCategory) {
                    <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
                      Category: {{ scheme()?.schemeCategory }}
                    </span>
                  }
                  @if (scheme()?.categoryName) {
                    <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
                      EOI Category: {{ scheme()?.categoryName }}
                    </span>
                  }
                </div>
              </div>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            </div>
          </div>

          <!-- Tab Bar -->
          <div class="mt-5 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
            <button
              appButton
              [variant]="activeTab() === 'docs' ? 'primary' : 'ghost'"
              size="sm"
              type="button"
              (click)="activeTab.set('docs')"
            >
              Documents ({{ documents().length }})
            </button>
            <button
              appButton
              [variant]="activeTab() === 'annexures' ? 'primary' : 'ghost'"
              size="sm"
              type="button"
              (click)="activeTab.set('annexures')"
            >
              Annexures ({{ annexures().length }})
            </button>
            <button
              appButton
              [variant]="activeTab() === 'fields' ? 'primary' : 'ghost'"
              size="sm"
              type="button"
              (click)="activeTab.set('fields')"
            >
              Proposal Fields ({{ customFields().length }})
            </button>
            <button
              appButton
              [variant]="activeTab() === 'snapshots' ? 'primary' : 'ghost'"
              size="sm"
              type="button"
              (click)="activeTab.set('snapshots')"
            >
              EOI Usage &amp; History
            </button>
          </div>
        </div>

      <!-- Tab 1: Documents -->
      @if (activeTab() === 'docs') {
        <div class="space-y-4 pt-3">
          <!-- Selected Documents (Top) -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-[#7C0E44] uppercase tracking-wider">
                Selected Documents ({{ documents().length }})
              </span>
            </div>
            <div class="max-h-[38vh] overflow-y-auto divide-y divide-slate-100 border border-[#EADCE2] rounded-lg shadow-2xs bg-white">
              @if (isLoading()) {
                <app-skeleton shape="list" [items]="3" label="Loading documents" />
              } @else if (documents().length === 0) {
                <div class="p-5 text-center text-xs text-slate-500">
                  No documents selected yet. Select from the available documents below.
                </div>
              } @else {
                @for (doc of documents(); track doc.id; let idx = $index) {
                  <div class="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="w-5 h-5 rounded-full bg-[#F8EDF1] text-[#7C0E44] text-[11px] font-semibold flex items-center justify-center shrink-0">
                        {{ idx + 1 }}
                      </span>
                      <div class="min-w-0">
                        <span class="text-xs font-semibold text-slate-800 block truncate" [title]="doc.masterItemName">
                          {{ doc.masterItemName }}
                        </span>
                        <span class="text-[11px] text-slate-400">
                          Max size: {{ doc.maxSizeMb || 25 }} MB &bull; Formats: {{ (doc.acceptedFormats || ['PDF']).join(', ') }}
                        </span>
                      </div>
                    </div>

                    <div class="flex items-center gap-2.5 shrink-0">
                      <button
                        appButton
                        [variant]="doc.isMandatory ? 'primary' : 'outline'"
                        size="xs"
                        type="button"
                        (click)="toggleDocMandatory(doc)"
                      >
                        <span>{{ doc.isMandatory ? 'Mandatory' : 'Optional' }}</span>
                      </button>

                      <button
                        appButton
                        variant="ghost"
                        size="xs"
                        iconOnly
                        type="button"
                        (click)="removeDocMapping(doc)"
                        title="Remove document"
                        aria-label="Remove document"
                      >
                        <app-icon name="trash" size="xs" class="text-rose-500 hover:text-rose-700" />
                      </button>
                    </div>
                  </div>
                }
              }
            </div>
          </div>

          <!-- Available Documents (Remaining Non-Selected) -->
          <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-800">
                Available Documents ({{ unselectedDocs().length }})
              </span>
              <div class="flex flex-wrap items-center gap-2">
                <input
<<<<<<< HEAD
                  appInput
                  size="sm"
                  type="text"
                  [ngModel]="docSearch()"
                  (ngModelChange)="docSearch.set($event)"
                  placeholder="Search documents..."
                  class="w-full sm:w-52 text-xs"
=======
                  type="checkbox"
                  [(ngModel)]="newDocMandatory"
                  class="w-3.5 h-3.5 rounded border-slate-300 text-[#0B2A6B] focus:ring-[#0B2A6B]"
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                />
                @if (filteredUnselectedDocs().length > 0) {
                  <button
                    appButton
                    variant="outline"
                    size="xs"
                    type="button"
                    (click)="toggleSelectAllDocs()"
                  >
                    {{ areAllDocsSelected() ? 'Clear' : 'Select All' }}
                  </button>
                }
                <label class="flex items-center gap-1.5 text-xs text-slate-700 select-none cursor-pointer whitespace-nowrap px-1">
                  <input
                    type="checkbox"
                    [(ngModel)]="newDocMandatory"
                    class="w-3.5 h-3.5 rounded border-slate-300 text-[#7C0E44] focus:ring-[#7C0E44]"
                  />
                  <span>Mandatory</span>
                </label>
                <button
                  appButton
                  size="sm"
                  type="button"
                  [disabled]="selectedDocNames().length === 0"
                  (click)="addSelectedDocumentsToScheme()"
                  class="shrink-0"
                >
                  <app-icon name="plus" size="xs" />
                  <span>Add Selected ({{ selectedDocNames().length }})</span>
                </button>
              </div>
            </div>

            <div class="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md bg-white">
              @for (d of filteredUnselectedDocs(); track d.id) {
                <label class="px-3 py-2 flex items-center gap-2.5 text-xs text-slate-700 hover:bg-[#FCF8FA] cursor-pointer select-none transition-colors">
                  <input
                    type="checkbox"
                    [checked]="isDocChecked(d.docName)"
                    (change)="toggleDocCheckbox(d.docName)"
                    class="w-3.5 h-3.5 rounded border-slate-300 text-[#7C0E44] focus:ring-[#7C0E44] shrink-0"
                  />
                  <span class="font-medium text-slate-800 truncate">{{ d.docName }}</span>
                </label>
              } @empty {
                <div class="p-4 text-center text-xs text-slate-500">
                  {{ unselectedDocs().length === 0 ? 'All documents from the library are selected.' : 'No matching documents found.' }}
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- Tab 2: Annexures -->
      @if (activeTab() === 'annexures') {
        <div class="space-y-4 pt-3">
          <!-- Selected Annexures (Top) -->
          <div class="space-y-2">
            <span class="text-xs font-bold text-[#7C0E44] uppercase tracking-wider block">
              Selected Annexures ({{ annexures().length }})
            </span>
            <div class="max-h-[38vh] overflow-y-auto divide-y divide-slate-100 border border-[#EADCE2] rounded-lg shadow-2xs bg-white">
              @if (isLoading()) {
                <app-skeleton shape="list" [items]="3" label="Loading annexures" />
              } @else if (annexures().length === 0) {
                <div class="p-5 text-center text-xs text-slate-500">
                  No annexures selected yet. Select from the available annexures below.
                </div>
              } @else {
                @for (annex of annexures(); track annex.id; let idx = $index) {
                  <div class="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="w-5 h-5 rounded-full bg-[#F8EDF1] text-[#7C0E44] text-[11px] font-semibold flex items-center justify-center shrink-0">
                        {{ idx + 1 }}
                      </span>
                      <div class="min-w-0">
                        <span class="text-xs font-semibold text-slate-800 block truncate" [title]="annex.masterItemName">
                          {{ annex.masterItemName }}
                        </span>
                        <span class="text-[11px] text-emerald-700 font-medium">
                          &check; Official Template Attached (PDF) &bull; Mode: Download &amp; Upload
                        </span>
                      </div>
                    </div>

                    <div class="flex items-center gap-2.5 shrink-0">
                      <button
                        appButton
                        [variant]="annex.isMandatory ? 'primary' : 'outline'"
                        size="xs"
                        type="button"
                        (click)="toggleAnnexMandatory(annex)"
                      >
                        <span>{{ annex.isMandatory ? 'Mandatory' : 'Optional' }}</span>
                      </button>

                      <button
                        appButton
                        variant="ghost"
                        size="xs"
                        iconOnly
                        type="button"
                        (click)="removeAnnexMapping(annex)"
                        title="Remove annexure"
                        aria-label="Remove annexure"
                      >
                        <app-icon name="trash" size="xs" class="text-rose-500 hover:text-rose-700" />
                      </button>
                    </div>
                  </div>
                }
              }
            </div>
          </div>

          <!-- Available Annexures (Remaining Non-Selected) -->
          <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-800">
                Available Annexures ({{ unselectedAnnexures().length }})
              </span>
              <div class="flex flex-wrap items-center gap-2">
                <input
<<<<<<< HEAD
                  appInput
                  size="sm"
                  type="text"
                  [ngModel]="annexSearch()"
                  (ngModelChange)="annexSearch.set($event)"
                  placeholder="Search annexures..."
                  class="w-full sm:w-52 text-xs"
=======
                  type="checkbox"
                  [(ngModel)]="newAnnexMandatory"
                  class="w-3.5 h-3.5 rounded border-slate-300 text-[#0B2A6B] focus:ring-[#0B2A6B]"
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                />
                @if (filteredUnselectedAnnexures().length > 0) {
                  <button
                    appButton
                    variant="outline"
                    size="xs"
                    type="button"
                    (click)="toggleSelectAllAnnexures()"
                  >
                    {{ areAllAnnexuresSelected() ? 'Clear' : 'Select All' }}
                  </button>
                }
                <label class="flex items-center gap-1.5 text-xs text-slate-700 select-none cursor-pointer whitespace-nowrap px-1">
                  <input
                    type="checkbox"
                    [(ngModel)]="newAnnexMandatory"
                    class="w-3.5 h-3.5 rounded border-slate-300 text-[#7C0E44] focus:ring-[#7C0E44]"
                  />
                  <span>Mandatory</span>
                </label>
                <button
                  appButton
                  size="sm"
                  type="button"
                  [disabled]="selectedAnnexNames().length === 0"
                  (click)="addSelectedAnnexuresToScheme()"
                  class="shrink-0"
                >
                  <app-icon name="plus" size="xs" />
                  <span>Add Selected ({{ selectedAnnexNames().length }})</span>
                </button>
              </div>
            </div>

            <div class="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md bg-white">
              @for (a of filteredUnselectedAnnexures(); track a.id) {
                <label class="px-3 py-2 flex items-center gap-2.5 text-xs text-slate-700 hover:bg-[#FCF8FA] cursor-pointer select-none transition-colors">
                  <input
                    type="checkbox"
                    [checked]="isAnnexChecked(a.annexureName)"
                    (change)="toggleAnnexCheckbox(a.annexureName)"
                    class="w-3.5 h-3.5 rounded border-slate-300 text-[#7C0E44] focus:ring-[#7C0E44] shrink-0"
                  />
                  <span class="font-medium text-slate-800 truncate">{{ a.annexureName }}</span>
                </label>
              } @empty {
                <div class="p-4 text-center text-xs text-slate-500">
                  {{ unselectedAnnexures().length === 0 ? 'All annexures from the library are selected.' : 'No matching annexures found.' }}
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- Tab 3: Custom Proposal Dynamic Fields -->
      @if (activeTab() === 'fields') {
        <div class="space-y-4 pt-3">
          <!-- Selected Proposal Fields (Top) -->
          <div class="space-y-2">
            <span class="text-xs font-bold text-[#7C0E44] uppercase tracking-wider block">
              Selected Proposal Fields ({{ customFields().length }})
            </span>
            <div class="max-h-[38vh] overflow-y-auto divide-y divide-slate-100 border border-[#EADCE2] rounded-lg shadow-2xs bg-white">
              @if (customFields().length === 0) {
                <div class="p-5 text-center text-xs text-slate-500">
                  No proposal fields selected yet. Add fields below to display Step 2 "Scheme Proposal Details" in the EOI form.
                </div>
              } @else {
                @for (field of customFields(); track field.id; let idx = $index) {
                  <div class="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="w-5 h-5 rounded-full bg-[#F8EDF1] text-[#7C0E44] text-[11px] font-semibold flex items-center justify-center shrink-0">
                        {{ idx + 1 }}
                      </span>
                      <div class="min-w-0">
                        <span class="text-xs font-semibold text-slate-800 block truncate" [title]="field.label">
                          {{ field.label }}
                          @if (field.mandatory) {
                            <span class="text-rose-600 font-bold">*</span>
                          }
                        </span>
                        <span class="text-[11px] text-slate-400">
                          Type: <strong class="text-slate-600">{{ field.type }}</strong> &bull; Key: <code>{{ field.fieldKey }}</code>
                          @if (field.options && field.options.length) {
                            &bull; Options: ({{ field.options.length }})
                          }
                        </span>
                      </div>
                    </div>

                    <div class="flex items-center gap-2.5 shrink-0">
                      <button
                        appButton
                        [variant]="field.mandatory ? 'primary' : 'outline'"
                        size="xs"
                        type="button"
                        (click)="toggleFieldMandatory(field)"
                      >
                        <span>{{ field.mandatory ? 'Mandatory' : 'Optional' }}</span>
                      </button>

                      <button
                        appButton
                        variant="ghost"
                        size="xs"
                        iconOnly
                        type="button"
                        (click)="deleteField(field)"
                        title="Remove proposal field"
                        aria-label="Remove proposal field"
                      >
                        <app-icon name="trash" size="xs" class="text-rose-500 hover:text-rose-700" />
                      </button>
                    </div>
                  </div>
                }
              }
            </div>
          </div>

          <!-- Add Custom Field Form -->
          <div class="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
            <span class="font-bold text-slate-800 block">Add Scheme-Specific Custom Field</span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Field Label *</label>
                <input
                  appInput
                  size="sm"
                  [(ngModel)]="newFieldLabel"
                  placeholder="e.g. Center Training Capacity"
                  class="w-full text-xs"
                />
              </div>

              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Field Key (Identifier) *</label>
                <input
                  appInput
                  size="sm"
                  [(ngModel)]="newFieldKey"
                  placeholder="e.g. centerCapacity"
                  class="w-full text-xs"
                />
              </div>

              <div>
                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Field Type *</label>
                <select
                  appInput
                  size="sm"
                  [(ngModel)]="newFieldType"
                  class="w-full text-xs"
                >
                  <option value="text">Text Input</option>
                  <option value="number">Number Input</option>
                  <option value="dropdown">Dropdown (Select)</option>
                  <option value="switch">Yes/No Switch (Boolean)</option>
                  <option value="textarea">Textarea (Multiline)</option>
                </select>
              </div>

              @if (newFieldType === 'dropdown') {
                <div>
                  <label class="block text-[11px] font-semibold text-slate-600 mb-1">Options (comma-separated)</label>
                  <input
                    appInput
                    size="sm"
                    [(ngModel)]="newFieldOptionsText"
                    placeholder="Option 1, Option 2, Option 3"
                    class="w-full text-xs"
                  />
                </div>
              }

              <div class="sm:col-span-2 flex items-center justify-between pt-1">
                <label class="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    [(ngModel)]="newFieldMandatory"
                    class="w-3.5 h-3.5 rounded border-slate-300 text-[#0B2A6B] focus:ring-[#0B2A6B]"
                  />
                  <span class="font-medium text-slate-700">Mandatory (Applicant must complete)</span>
                </label>

                <button
                  appButton
                  size="sm"
                  type="button"
                  [disabled]="!newFieldLabel || !newFieldKey"
                  (click)="createCustomField()"
                >
                  <app-icon name="plus" size="xs" />
                  <span>Add Field</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Tab 4: EOI Usage & History -->
      @if (activeTab() === 'snapshots') {
        <div class="space-y-3 pt-3 text-xs">
          <div class="p-3 bg-sky-50 border border-sky-200 rounded-lg text-sky-900 leading-relaxed">
            <strong>Immutable Tender Protection:</strong> When an EOI is published for this scheme, an immutable requirement snapshot is frozen. Subsequent edits to master templates will not distort active tenders.
          </div>

          <div class="max-h-[300px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
            @if (schemeSnapshots().length === 0) {
              <div class="p-6 text-center text-slate-500">
                No tenders currently published under this scheme.
              </div>
            } @else {
              @for (snap of schemeSnapshots(); track snap.eoiRefNo) {
                <div class="p-3 flex items-center justify-between gap-3 hover:bg-slate-50">
                  <div>
                    <span class="font-bold text-slate-900 block">{{ snap.eoiRefNo }}</span>
                    <span class="text-[11px] text-slate-500">
                      Snapshotted on {{ snap.publishedAt | date:'medium' }}
                    </span>
                  </div>
                  <div class="text-right">
                    <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {{ snap.documents.length }} Docs &bull; {{ snap.annexures.length }} Annexures &bull; {{ snap.customFields.length }} Custom
                    </span>
                  </div>
                </div>
              }
            }
          </div>
        </div>
      }
      </div>
    </div>
  `
})
export class SchemeRequirementsModalComponent {
  private schemeReqService = inject(SchemeRequirementsService);
  private dataEngine = inject(DataEngineService);
<<<<<<< HEAD
  private notificationService = inject(NotificationService);
  private destroyRef = inject(DestroyRef);

  private docRepo = this.dataEngine.for<DocMasterItem>('DOC_MASTERS', { idKey: 'id' });
  private annexureRepo = this.dataEngine.for<AnnexureMasterItem>('ANNEXURE_MASTERS', { idKey: 'id' });
=======
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

  readonly isOpen = input<boolean>(false);
  readonly scheme = input<SchemeMasterItem | null>(null);
  readonly close = output<void>();

  readonly activeTab = signal<'docs' | 'annexures' | 'fields' | 'snapshots'>('docs');
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);

  readonly documents = signal<SchemeRequirementMapping[]>([]);
  readonly annexures = signal<SchemeRequirementMapping[]>([]);
  readonly customFields = signal<SchemeCustomField[]>([]);

<<<<<<< HEAD
  // Baseline master libraries & initial scheme mappings loaded from API/store
  private readonly allDocsLibrary = signal<DocMasterItem[]>([]);
  private initialDocMandatory = new Map<string, boolean>();

  private readonly allAnnexuresLibrary = signal<AnnexureMasterItem[]>([]);
  private initialAnnexMandatory = new Map<string, boolean>();

  // Add Document State
  readonly availableDocsLibrary = computed(() =>
    this.allDocsLibrary().filter(d => d.status !== 'Inactive')
  );
  readonly docSearch = signal('');
  readonly selectedDocNames = signal<string[]>([]);
  newDocMandatory = true;

  readonly unselectedDocs = computed(() => {
    const selectedIds = new Set(this.documents().map(d => d.masterItemId));
    const selectedNames = new Set(this.documents().map(d => d.masterItemName.trim().toLowerCase()));
    return this.availableDocsLibrary().filter(
      d => !selectedIds.has(d.id) && !selectedNames.has(d.docName.trim().toLowerCase())
    );
  });

  readonly filteredUnselectedDocs = computed(() => {
    const q = this.docSearch().trim().toLowerCase();
    const list = this.unselectedDocs();
    return q ? list.filter(d => d.docName.toLowerCase().includes(q)) : list;
  });

  // Add Annexure State
  readonly availableAnnexuresLibrary = computed(() =>
    this.allAnnexuresLibrary().filter(a => a.status !== 'Inactive')
  );
  readonly annexSearch = signal('');
  readonly selectedAnnexNames = signal<string[]>([]);
=======
  // Add Document State: the Doc Master (loaded when the dialog opens)
  readonly availableDocsLibrary = signal<DocMasterItem[]>([]);
  selectedDocToAdd = '';
  newDocMandatory = true;

  // Add Annexure State: the Annexure Master (loaded when the dialog opens)
  readonly availableAnnexuresLibrary = signal<AnnexureMasterItem[]>([]);
  selectedAnnexToAdd = '';
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  newAnnexMandatory = true;

  readonly unselectedAnnexures = computed(() => {
    const selectedIds = new Set(this.annexures().map(a => a.masterItemId));
    const selectedNames = new Set(this.annexures().map(a => a.masterItemName.trim().toLowerCase()));
    return this.availableAnnexuresLibrary().filter(
      a => !selectedIds.has(a.id) && !selectedNames.has(a.annexureName.trim().toLowerCase())
    );
  });

  readonly filteredUnselectedAnnexures = computed(() => {
    const q = this.annexSearch().trim().toLowerCase();
    const list = this.unselectedAnnexures();
    return q ? list.filter(a => a.annexureName.toLowerCase().includes(q)) : list;
  });

  // Add Custom Field State
  newFieldLabel = '';
  newFieldKey = '';
  newFieldType: SchemeCustomField['type'] = 'text';
  newFieldOptionsText = '';
  newFieldMandatory = true;

  readonly schemeSnapshots = computed(() => {
    const sName = this.scheme()?.schemeName?.trim().toLowerCase();
    if (!sName) return [];
    return this.schemeReqService.snapshots().filter(s => s.schemeName.trim().toLowerCase() === sName);
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const s = this.scheme();
      if (open && s) {
        this.loadSchemeRequirements(s);
      }
    });
    effect(() => {
      if (this.isOpen()) untracked(() => this.loadLibraries());
    });
  }

  private loadLibraries(): void {
    this.dataEngine.for<DocMasterItem>('DOC_MASTERS').getAll().subscribe({
      next: items => this.availableDocsLibrary.set(items),
      error: () => this.availableDocsLibrary.set([])
    });
    this.dataEngine.for<AnnexureMasterItem>('ANNEXURE_MASTERS').getAll().subscribe({
      next: items => this.availableAnnexuresLibrary.set(items),
      error: () => this.availableAnnexuresLibrary.set([])
    });
  }

  private loadSchemeRequirements(s: SchemeMasterItem): void {
    this.docSearch.set('');
    this.annexSearch.set('');
    this.selectedDocNames.set([]);
    this.selectedAnnexNames.set([]);
    this.loadCustomFields(s);

    this.isLoading.set(true);
    forkJoin({
      docs: this.docRepo.getAll(),
      annexures: this.annexureRepo.getAll()
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ docs, annexures }) => {
          this.allDocsLibrary.set(docs);
          this.allAnnexuresLibrary.set(annexures);

          const mappedDocs = docs
            .filter(d => d.status !== 'Inactive' && this.isItemMappedToScheme(d, s))
            .map((d, idx) => this.docToMapping(d, s, idx + 1));
          this.initialDocMandatory = new Map(mappedDocs.map(d => [d.masterItemId, d.isMandatory]));
          this.documents.set(mappedDocs);

          const mappedAnnexures = annexures
            .filter(a => a.status !== 'Inactive' && this.isItemMappedToScheme(a, s))
            .map((a, idx) => this.annexToMapping(a, s, idx + 1));
          this.initialAnnexMandatory = new Map(mappedAnnexures.map(a => [a.masterItemId, a.isMandatory]));
          this.annexures.set(mappedAnnexures);

          this.isLoading.set(false);
        },
        error: (err: unknown) => {
          this.isLoading.set(false);
          if ((err as { status?: number })?.status === undefined) {
            this.notificationService.error('Failed to load document and annexure masters.');
          }
        }
      });
  }

  private loadCustomFields(s: SchemeMasterItem): void {
    const reqs = this.schemeReqService.getRequirementsForScheme(s.schemeName);
    this.customFields.set(reqs.customFields);
  }

  private isItemMappedToScheme(item: SchemeLinkedMasterFields, scheme: SchemeMasterItem): boolean {
    const numericId = Number(scheme.id);
    if (Number.isFinite(numericId) && numericId > 0 && Array.isArray(item.schemeIds) && item.schemeIds.length > 0) {
      if (item.schemeIds.includes(numericId)) return true;
    }
    const targetName = (scheme.schemeName || '').trim().toLowerCase();
    if (!targetName) return false;
    return (item.schemes || []).some(name => name.trim().toLowerCase() === targetName);
  }

  private parseFormats(allowedExtensions: string | undefined, fallback: string[]): string[] {
    if (!allowedExtensions) return fallback;
    const list = allowedExtensions
      .split(',')
      .map(ext => ext.trim().replace(/^\./, '').toUpperCase())
      .filter(Boolean);
    return list.length > 0 ? list : fallback;
  }

  private docToMapping(
    doc: DocMasterItem,
    scheme: SchemeMasterItem,
    order: number,
    isMandatoryOverride?: boolean
  ): SchemeRequirementMapping {
    return {
      id: `doc-${doc.id}`,
      schemeId: scheme.id,
      schemeName: scheme.schemeName,
      schemeCode: scheme.categoryName || 'GENERAL',
      requirementType: 'DOCUMENT',
      masterItemId: doc.id,
      masterItemCode: `DOC-${doc.id}`,
      masterItemName: doc.docName,
      category: doc.category || 'Standard',
      isMandatory: isMandatoryOverride ?? (doc.isMandatory ?? doc.mandatory === 'Yes'),
      applicantCategory: 'ALL',
      displayOrder: order,
      maxSizeMb: doc.maxFileSizeMb ?? 5,
      acceptedFormats: this.parseFormats(doc.allowedExtensions, ['PDF', 'JPG', 'JPEG', 'PNG']),
      status: doc.status
    };
  }

  private annexToMapping(
    annex: AnnexureMasterItem,
    scheme: SchemeMasterItem,
    order: number,
    isMandatoryOverride?: boolean
  ): SchemeRequirementMapping {
    return {
      id: `annex-${annex.id}`,
      schemeId: scheme.id,
      schemeName: scheme.schemeName,
      schemeCode: scheme.categoryName || 'GENERAL',
      requirementType: 'ANNEXURE',
      masterItemId: annex.id,
      masterItemCode: `ANNEX-${annex.id}`,
      masterItemName: annex.annexureName,
      category: 'Official Format',
      isMandatory: isMandatoryOverride ?? (annex.isMandatory ?? annex.mandatory === 'Yes'),
      applicantCategory: 'ALL',
      displayOrder: order,
      templateFileName: `${annex.annexureName.replace(/[^a-zA-Z0-9_-]/g, '_')}_Format.pdf`,
      templateVersion: '1.0',
      completionMethod: 'DOWNLOAD_UPLOAD',
      maxSizeMb: annex.maxFileSizeMb ?? 5,
      acceptedFormats: this.parseFormats(annex.allowedExtensions, ['PDF']),
      status: annex.status
    };
  }

  toggleDocMandatory(doc: SchemeRequirementMapping): void {
    this.documents.update(list =>
      list.map(d => (d.id === doc.id ? { ...d, isMandatory: !d.isMandatory } : d))
    );
  }

  removeDocMapping(doc: SchemeRequirementMapping): void {
    this.documents.update(list => list.filter(d => d.id !== doc.id));
  }

  isDocChecked(docName: string): boolean {
    return this.selectedDocNames().includes(docName);
  }

  toggleDocCheckbox(docName: string): void {
    this.selectedDocNames.update(list =>
      list.includes(docName) ? list.filter(n => n !== docName) : [...list, docName]
    );
  }

  areAllDocsSelected(): boolean {
    const visible = this.filteredUnselectedDocs();
    return visible.length > 0 && visible.every(d => this.selectedDocNames().includes(d.docName));
  }

  toggleSelectAllDocs(): void {
    const visibleNames = this.filteredUnselectedDocs().map(d => d.docName);
    if (this.areAllDocsSelected()) {
      const visibleSet = new Set(visibleNames);
      this.selectedDocNames.update(list => list.filter(n => !visibleSet.has(n)));
    } else {
      this.selectedDocNames.update(list => Array.from(new Set([...list, ...visibleNames])));
    }
  }

  addSelectedDocumentsToScheme(): void {
    const s = this.scheme();
    const names = this.selectedDocNames();
    if (!s || names.length === 0) return;

    const byName = new Map(
      this.allDocsLibrary().map(d => [d.docName.trim().toLowerCase(), d])
    );
    const baseOrder = this.documents().length;
    const additions: SchemeRequirementMapping[] = [];

    names.forEach((docName, idx) => {
      const masterDoc = byName.get(docName.trim().toLowerCase());
      if (!masterDoc) return;
      additions.push(this.docToMapping(masterDoc, s, baseOrder + idx + 1, this.newDocMandatory));
    });

    if (additions.length > 0) {
      this.documents.update(list => [...list, ...additions]);
    }
    this.selectedDocNames.set([]);
  }

  toggleAnnexMandatory(annex: SchemeRequirementMapping): void {
    this.annexures.update(list =>
      list.map(a => (a.id === annex.id ? { ...a, isMandatory: !a.isMandatory } : a))
    );
  }

  removeAnnexMapping(annex: SchemeRequirementMapping): void {
    this.annexures.update(list => list.filter(a => a.id !== annex.id));
  }

  isAnnexChecked(annexName: string): boolean {
    return this.selectedAnnexNames().includes(annexName);
  }

  toggleAnnexCheckbox(annexName: string): void {
    this.selectedAnnexNames.update(list =>
      list.includes(annexName) ? list.filter(n => n !== annexName) : [...list, annexName]
    );
  }

  areAllAnnexuresSelected(): boolean {
    const visible = this.filteredUnselectedAnnexures();
    return visible.length > 0 && visible.every(a => this.selectedAnnexNames().includes(a.annexureName));
  }

  toggleSelectAllAnnexures(): void {
    const visibleNames = this.filteredUnselectedAnnexures().map(a => a.annexureName);
    if (this.areAllAnnexuresSelected()) {
      const visibleSet = new Set(visibleNames);
      this.selectedAnnexNames.update(list => list.filter(n => !visibleSet.has(n)));
    } else {
      this.selectedAnnexNames.update(list => Array.from(new Set([...list, ...visibleNames])));
    }
  }

  addSelectedAnnexuresToScheme(): void {
    const s = this.scheme();
    const names = this.selectedAnnexNames();
    if (!s || names.length === 0) return;

    const byName = new Map(
      this.allAnnexuresLibrary().map(a => [a.annexureName.trim().toLowerCase(), a])
    );
    const baseOrder = this.annexures().length;
    const additions: SchemeRequirementMapping[] = [];

    names.forEach((annexName, idx) => {
      const masterAnnex = byName.get(annexName.trim().toLowerCase());
      if (!masterAnnex) return;
      additions.push(this.annexToMapping(masterAnnex, s, baseOrder + idx + 1, this.newAnnexMandatory));
    });

    if (additions.length > 0) {
      this.annexures.update(list => [...list, ...additions]);
    }
    this.selectedAnnexNames.set([]);
  }

  toggleFieldMandatory(field: SchemeCustomField): void {
    this.schemeReqService.saveCustomField({ ...field, mandatory: !field.mandatory });
    const s = this.scheme();
    if (s) this.loadCustomFields(s);
  }

  createCustomField(): void {
    const s = this.scheme();
    if (!s || !this.newFieldLabel || !this.newFieldKey) return;

    const options = this.newFieldType === 'dropdown' && this.newFieldOptionsText
      ? this.newFieldOptionsText.split(',').map(o => o.trim()).filter(Boolean)
      : undefined;

    this.schemeReqService.createCustomField({
      schemeId: s.id,
      schemeCode: s.categoryName || 'GENERAL',
      schemeName: s.schemeName,
      fieldKey: this.newFieldKey.trim(),
      label: this.newFieldLabel.trim(),
      type: this.newFieldType,
      mandatory: this.newFieldMandatory,
      options,
      order: this.customFields().length + 1,
      status: 'Active'
    });

    this.newFieldLabel = '';
    this.newFieldKey = '';
    this.newFieldOptionsText = '';
    this.loadCustomFields(s);
  }

  deleteField(field: SchemeCustomField): void {
    this.schemeReqService.deleteCustomField(field.id);
    const s = this.scheme();
    if (s) this.loadCustomFields(s);
  }

  saveAndClose(): void {
    const s = this.scheme();
    if (!s) {
      this.closeModal();
      return;
    }

    const docRequests = this.buildUpdateRequests<DocMasterItem>(
      'DOC_MASTERS',
      this.allDocsLibrary(),
      this.initialDocMandatory,
      this.documents(),
      s,
      (id, patch) => this.docRepo.update(id, patch),
      id => this.dataEngine.setStatus<DocMasterItem>('DOC_MASTERS', id, false)
    );

    const annexRequests = this.buildUpdateRequests<AnnexureMasterItem>(
      'ANNEXURE_MASTERS',
      this.allAnnexuresLibrary(),
      this.initialAnnexMandatory,
      this.annexures(),
      s,
      (id, patch) => this.annexureRepo.update(id, patch),
      id => this.dataEngine.setStatus<AnnexureMasterItem>('ANNEXURE_MASTERS', id, false)
    );

    const requests = [...docRequests, ...annexRequests];
    if (requests.length === 0) {
      this.closeModal();
      return;
    }

    this.isSaving.set(true);
    forkJoin(requests)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.notificationService.success(
            `Updated document and annexure mappings for "${s.schemeName}".`
          );
          this.closeModal();
        },
        error: (err: unknown) => {
          this.isSaving.set(false);
          if ((err as { status?: number })?.status === undefined) {
            this.notificationService.error('Failed to update document and annexure mappings.');
          }
        }
      });
  }

  /**
   * Computes the minimal set of master update calls (add scheme, remove scheme, deactivate when
   * removing the sole scheme, or toggle isMandatory) required to persist edits for this scheme.
   */
  private buildUpdateRequests<T extends SchemeLinkedMasterFields & { id: string }>(
    dataKey: 'DOC_MASTERS' | 'ANNEXURE_MASTERS',
    library: T[],
    initialMandatory: Map<string, boolean>,
    currentMappings: SchemeRequirementMapping[],
    scheme: SchemeMasterItem,
    updateFn: (id: string, patch: Partial<T>) => Observable<T>,
    deactivateFn: (id: string) => Observable<T>
  ): Observable<T>[] {
    const currentByMasterId = new Map(currentMappings.map(m => [m.masterItemId, m]));
    const numericSchemeId = Number(scheme.id);
    const hasNumericSchemeId = Number.isFinite(numericSchemeId) && numericSchemeId > 0;
    const schemeNameLower = (scheme.schemeName || '').trim().toLowerCase();
    const requests: Observable<T>[] = [];

    for (const item of library) {
      const wasMapped = initialMandatory.has(item.id);
      const current = currentByMasterId.get(item.id);
      const isNowMapped = !!current;

      if (!wasMapped && !isNowMapped) continue;

      const useIds = hasNumericSchemeId && (Array.isArray(item.schemeIds) && (item.schemeIds.length > 0 || (item.schemes?.length ?? 0) === 0));

      if (!wasMapped && isNowMapped) {
        const patch: Partial<SchemeLinkedMasterFields> = {
          isMandatory: current.isMandatory,
          mandatory: current.isMandatory ? 'Yes' : 'No'
        };
        if (useIds) {
          patch.schemeIds = Array.from(new Set([...(item.schemeIds ?? []), numericSchemeId]));
        } else {
          const existing = item.schemes ?? [];
          const hasName = existing.some(n => n.trim().toLowerCase() === schemeNameLower);
          patch.schemes = hasName ? existing : [...existing, scheme.schemeName];
        }
        requests.push(updateFn(item.id, patch as Partial<T>));
      } else if (wasMapped && !isNowMapped) {
        const remainingIds = (item.schemeIds ?? []).filter(id => id !== numericSchemeId);
        const remainingNames = (item.schemes ?? []).filter(n => n.trim().toLowerCase() !== schemeNameLower);
        if ((useIds ? remainingIds.length : remainingNames.length) === 0) {
          // A Doc/Annexure Master with zero links becomes global in EOI options, so deactivate it instead.
          requests.push(deactivateFn(item.id));
        } else {
          const patch: Partial<SchemeLinkedMasterFields> = useIds
            ? { schemeIds: remainingIds }
            : { schemes: remainingNames };
          requests.push(updateFn(item.id, patch as Partial<T>));
        }
      } else if (wasMapped && isNowMapped) {
        const prevMandatory = initialMandatory.get(item.id);
        if (prevMandatory !== current.isMandatory) {
          const patch: Partial<SchemeLinkedMasterFields> = {
            isMandatory: current.isMandatory,
            mandatory: current.isMandatory ? 'Yes' : 'No'
          };
          requests.push(updateFn(item.id, patch as Partial<T>));
        }
      }
    }

    return requests;
  }

  closeModal(): void {
    this.close.emit();
  }
}
