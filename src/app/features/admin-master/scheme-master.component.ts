import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  TemplateRef,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  MasterCrudPageComponent,
  MasterCrudConfig,
  TableColumn,
  ButtonComponent,
  IconComponent,
  SwitchComponent,
  PageShellComponent
} from '../../shared';
import { EoiCategoryItem, SchemeCategoryMasterItem, SchemeMasterItem } from '../../core/models/admin-masters.model';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataEngineService } from '../../core/services/data-engine.service';
import { SchemeRequirementsModalComponent } from './scheme-requirements-modal.component';

export type { SchemeMasterItem };

// Built-in choices until the Scheme Category master is loaded ('ALL' and 'na' always stay).
const DEFAULT_SCHEME_CATEGORIES = ['Rajvik', 'samarth', 'saksham'];
const schemeCategoryOptions = signal<string[]>(['ALL', ...DEFAULT_SCHEME_CATEGORIES, 'na']);

const COLUMNS: TableColumn<SchemeMasterItem>[] = [
  { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14 min-w-[55px]' },
  { key: 'schemeName', label: 'Scheme Name', cellClass: 'font-semibold text-slate-800 min-w-[200px]' },
  { key: 'schemeCategory', label: 'Scheme Category', cellClass: 'whitespace-nowrap font-medium text-slate-700 w-36' },
];

const CONFIG: MasterCrudConfig<SchemeMasterItem> = {
  dataKey: 'SCHEME_MASTERS',
  entityLabel: 'Scheme',
  title: 'Scheme Master',
  searchPlaceholder: 'Search by scheme name or category...',
  searchFields: ['schemeName', 'schemeCategory'],
  itemUnit: 'schemes',
  columns: COLUMNS,
  hasStatus: true,
  hideViewAction: true,
  actionColumnWidth: 'w-52 min-w-[205px]',
  modalWidthClass: 'max-w-[840px]',
  filters: [
    {
      key: 'schemeCategory',
      label: 'Scheme Category',
      placeholder: 'All Scheme Categories',
      // The categories of the Scheme Category master ('ALL' is a choice when adding, not a filter).
      options: () => schemeCategoryOptions().filter(o => o !== 'ALL')
    }
  ],
  fields: [
    { key: 'schemeName', label: 'Scheme Name', type: 'text', required: true, maxLength: 120, placeholder: 'Enter scheme name', colSpan: 1 },
    { key: 'schemeCategory', label: 'Scheme Category', type: 'multiselect', required: true, options: () => schemeCategoryOptions(), colSpan: 1 }
  ],
  createDefaults: () => ({
    schemeName: '',
    schemeCategory: []
  }),
  buildPayload: (formData) => ({
    schemeName: formData.schemeName.trim(),
    schemeCategory: Array.isArray(formData.schemeCategory)
      ? formData.schemeCategory.join(', ')
      : String(formData.schemeCategory || '').trim(),
    status: 'Active'
  }),
  deleteConfirmText: (item) => `Are you sure you want to delete scheme "${item.schemeName}"?`
};

@Component({
  selector: 'app-scheme-master',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    MasterCrudPageComponent,
    ButtonComponent,
    IconComponent,
    SwitchComponent,
    PageShellComponent,
    SchemeRequirementsModalComponent
  ],
  template: `
    @if (!isReqModalOpen()) {
      <app-master-crud-page [config]="config" [extraTemplates]="extraTemplates">
      </app-master-crud-page>
    } @else {
      <app-page-shell>
        <app-scheme-requirements-modal
          [isOpen]="true"
          [scheme]="selectedSchemeForReq()"
          (close)="closeRequirementsModal()"
        />
      </app-page-shell>
    }


    <!-- Action Cell Template: Requirements Manager + Edit + Switch -->
    <ng-template #actionTemplate let-item>
      <div class="flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap">
        <!-- Requirements Manager Button -->
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          type="button"
          (click)="$event.stopPropagation(); openRequirementsModal(item)"
          title="Manage Scheme Requirements (Docs, Annexures, Custom Fields)"
          aria-label="Manage Scheme Requirements"
        >
          <app-icon name="clipboard-check" size="sm" class="text-[#7C0E44]" />
        </button>

        <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>

        <!-- Payment Rules Button -->
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          type="button"
          (click)="$event.stopPropagation(); openPaymentRules(item)"
          title="Payment Rules"
          aria-label="Payment Rules"
        >
          <app-icon name="document" size="sm" class="text-[#7C0E44]" />
        </button>

        <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>

        <!-- Edit Button -->
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          type="button"
          (click)="$event.stopPropagation(); masterCrud?.openEditModal(item)"
          title="Edit"
          aria-label="Edit"
        >
          <app-icon name="edit" size="sm" />
        </button>

        <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>

        <!-- Active / Inactive Toggle -->
        <div
          class="inline-flex items-center"
          [title]="item.status === 'Inactive' ? 'Status: Inactive (Click to activate)' : 'Status: Active (Click to deactivate)'"
          (click)="$event.stopPropagation()"
        >
          <app-switch
            [checked]="item.status !== 'Inactive'"
            [label]="item.status === 'Inactive' ? 'Inactive' : 'Active'"
            [disabled]="!!masterCrud?.isStatusSaving(item)"
            (toggled)="masterCrud?.toggleStatus(item)"
          />
        </div>
      </div>
    </ng-template>
  `
})
export class SchemeMasterComponent {
  @ViewChild('actionTemplate', { static: true }) actionTemplate!: TemplateRef<unknown>;
  @ViewChild(MasterCrudPageComponent) masterCrud?: MasterCrudPageComponent<SchemeMasterItem>;

  private dataEngine = inject(DataEngineService);
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);

  readonly config = CONFIG;


  constructor() {
    // The dropdowns offer the active records of the Scheme Category and EOI Category masters.
    const activeNames = (rows: { status?: string }[], key: string): string[] =>
      [...new Set(rows.filter(r => r.status !== 'Inactive').map(r => String((r as Record<string, unknown>)[key] ?? '').trim()).filter(Boolean))];

    this.dataEngine
      .for<SchemeCategoryMasterItem>('SCHEME_CATEGORIES')
      .getAll()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: rows => {
          const names = activeNames(rows, 'categoryName').filter(n => n !== 'ALL' && n.toLowerCase() !== 'na');
          if (names.length > 0) schemeCategoryOptions.set(['ALL', ...names, 'na']);
        },
        error: () => { }
      });
  }

  readonly isReqModalOpen = signal<boolean>(false);
  readonly selectedSchemeForReq = signal<SchemeMasterItem | null>(null);

  get extraTemplates(): Record<string, TemplateRef<unknown>> {
    return {
      action: this.actionTemplate
    };
  }

  openRequirementsModal(item: SchemeMasterItem): void {
    this.selectedSchemeForReq.set(item);
    this.isReqModalOpen.set(true);
    this.cdr.markForCheck();
  }

  openPaymentRules(item: SchemeMasterItem): void {
    const schemeId = item.id ?? '';
    this.router.navigate(['/admin/master/payment-master'], {
      queryParams: schemeId ? { schemeId: String(schemeId) } : undefined
    });
  }

  closeRequirementsModal(): void {
    this.isReqModalOpen.set(false);
    this.selectedSchemeForReq.set(null);
    this.cdr.markForCheck();
  }

}
