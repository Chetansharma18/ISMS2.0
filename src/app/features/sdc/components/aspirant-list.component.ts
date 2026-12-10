import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AspirantService } from '../services/aspirant.service';
import { BatchService } from '../services/batch.service';
import { SdcService } from '../services/sdc.service';
import { AspirantRecord, AspirantTrainingStatus, DROP_REASONS } from '../models/aspirant.model';
import { isBatchApproved } from '../utils/batch-approval.util';
import type { BatchRecord } from '../models/batch.model';
import { categoryLabel } from '../../eoi/pages/sanction-order-list/sanction-order-list.component';
import { downloadAspirantsCsv } from '../utils/aspirant-csv.util';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownOption,
  FilterEngineService,
  IconComponent,
  ListPageComponent,
  MasterFilterConfig,
  ModalComponent,
  TableColumn
} from '../../../shared';

/** A running approved batch: students can still be dropped from it. */
function isRunningApproved(b: BatchRecord | undefined): boolean {
  return !!b && isBatchApproved(b) && b.status !== 'COMPLETED' && b.status !== 'CANCELLED';
}

/** Training status in words, as the tables and the details show it. */
export const ASPIRANT_STATUS_LABEL: Record<AspirantTrainingStatus, string> = {
  ENROLLED: 'Enrolled',
  IN_TRAINING: 'In training',
  COMPLETED: 'Completed',
  CERTIFIED: 'Certified',
  DROPOUT: 'Dropout'
};

/** Colour of the status text (the same palette as the status of batches and SDCs). */
export function aspirantStatusClass(status: AspirantTrainingStatus): string {
  switch (status) {
    case 'IN_TRAINING':
      return 'text-sky-700';
    case 'COMPLETED':
    case 'CERTIFIED':
      return 'text-emerald-700';
    case 'DROPOUT':
      return 'text-red-600';
    default:
      return 'text-slate-700';
  }
}

/**
 * Aspirants Management: every aspirant registered in the partner's batches, with the details taken at registration,
 * the batch and center they are in, and their training status.
 */
@Component({
  selector: 'app-aspirant-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ListPageComponent, ButtonComponent, IconComponent, ModalComponent, DropdownComponent],
  template: `
    <app-list-page
      title="Aspirants Management"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Aspirants Management' }]"
      [searchable]="true"
      [filterState]="filterState"
      searchPlaceholder="Search Aspirant ID, Name, Aadhaar, Mobile, Batch, Center..."
      [tabs]="statusTabs()"
      [filters]="filterConfigs()"
      (resetFilters)="resetFilters()"
      [columns]="columns"
      [data]="filteredAspirants()"
      [pagination]="true"
      [pageSize]="pageSize"
      itemUnit="aspirants"
      emptyMessage="No aspirants match the selected filters or search."
      [customTemplates]="{
        aspirant: aspirantTemplate,
        person: personTemplate,
        background: backgroundTemplate,
        contact: contactTemplate,
        district: districtTemplate,
        batch: batchTemplate,
        center: centerTemplate,
        scheme: schemeTemplate,
        status: statusTemplate,
        actions: actionsTemplate
      }"
    >
      <button headerActions appButton size="sm" variant="outline" type="button" (click)="exportToCsv()" title="Export the list to CSV">
        <app-icon name="download" size="sm" />
        <span>Export CSV</span>
      </button>

      @if (message()) {
        <div beforeTable class="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 flex items-center justify-between text-xs">
          <span class="font-medium">{{ message() }}</span>
          <button appButton variant="ghost" size="sm" iconOnly aria-label="Dismiss" (click)="message.set('')"><app-icon name="close" size="xs" /></button>
        </div>
      }

      <!-- Aspirant: name with the ID below -->
      <ng-template #aspirantTemplate let-a>
        <div>
          <div class="font-normal text-slate-800 text-[13px] leading-tight">{{ a.aspirantName }}</div>
          <div class="text-[11px] text-secondary leading-tight mt-px tabular-nums">{{ a.id }}</div>
        </div>
      </ng-template>

      <!-- Gender and age, with the father / husband name below -->
      <ng-template #personTemplate let-a>
        <div>
          <div class="font-normal text-slate-800 text-[13px] leading-tight">{{ a.gender }}, {{ a.age }} yrs</div>
          <div class="text-[11px] text-secondary leading-tight mt-px">{{ a.relationType || 'Father' }}: {{ a.relationName || '—' }}</div>
        </div>
      </ng-template>

      <!-- Category, with the educational qualification below -->
      <ng-template #backgroundTemplate let-a>
        <div>
          <div class="font-normal text-slate-800 text-[13px] leading-tight">{{ a.category || '—' }}</div>
          <div class="text-[11px] text-secondary leading-tight mt-px">{{ a.educationalQualification || '—' }}</div>
        </div>
      </ng-template>

      <!-- Aadhaar (masked), with the mobile number below -->
      <ng-template #contactTemplate let-a>
        <div>
          <div class="font-normal text-slate-800 text-[13px] leading-tight tabular-nums">{{ a.aadhaarMasked }}</div>
          <div class="text-[11px] text-secondary leading-tight mt-px tabular-nums">{{ a.mobileNo }}</div>
        </div>
      </ng-template>

      <!-- District of the permanent address, with rural or urban below -->
      <ng-template #districtTemplate let-a>
        <div>
          <div class="font-normal text-slate-800 text-[13px] leading-tight">{{ a.permDistrict || '—' }}</div>
          <div class="text-[11px] text-secondary leading-tight mt-px">{{ a.areaType || '—' }}</div>
        </div>
      </ng-template>

      <!-- Batch code, with the course below -->
      <ng-template #batchTemplate let-a>
        <div>
          <div class="font-normal text-slate-800 text-[13px] leading-tight tabular-nums">{{ a.batchCode }}</div>
          <div class="text-[11px] text-secondary leading-tight mt-px">{{ a.courseName }}</div>
        </div>
      </ng-template>

      <!-- Center, with its code below -->
      <ng-template #centerTemplate let-a>
        <div>
          <div class="font-normal text-slate-800 text-[13px] leading-tight">{{ a.sdcName }}</div>
          <div class="text-[11px] text-secondary leading-tight mt-px tabular-nums">{{ a.sdcCode }}</div>
        </div>
      </ng-template>

      <!-- Scheme, with its category below -->
      <ng-template #schemeTemplate let-a>
        <div>
          <div class="font-normal text-slate-800 text-[13px] leading-tight">{{ a.scheme }}</div>
          <div class="text-[11px] text-secondary leading-tight mt-px">{{ schemeCategory(a) }}</div>
        </div>
      </ng-template>

      <ng-template #statusTemplate let-a>
        <span class="whitespace-nowrap font-normal text-[13px]" [class]="statusClass(a.trainingStatus)">{{ statusText(a.trainingStatus) }}</span>
      </ng-template>

      <ng-template #actionsTemplate let-a>
        <div class="flex items-center justify-center gap-1 sm:gap-1.5 py-1 whitespace-nowrap">
          <button
            appButton
            variant="ghost"
            size="sm"
            iconOnly
            type="button"
            (click)="viewDetails(a)"
            title="View Details"
            aria-label="View Details"
          >
            <app-icon name="eye" size="sm" />
          </button>

          @if (canDrop(a)) {
            <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>
            <button
              appButton
              variant="ghost"
              size="sm"
              iconOnly
              type="button"
              (click)="askToDrop(a)"
              title="Drop student from batch"
              aria-label="Drop student"
            >
              <app-icon name="close" size="sm" class="text-rose-600" />
            </button>
          } @else if (canReplace(a)) {
            <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>
            <button
              appButton
              variant="ghost"
              size="sm"
              iconOnly
              type="button"
              (click)="registerReplacement(a)"
              title="Register replacement student"
              aria-label="Register replacement"
            >
              <app-icon name="plus" size="sm" />
            </button>
          }
        </div>
      </ng-template>

    </app-list-page>

      @if (dropping(); as target) {
        <app-modal
          title="Drop Student"
          [subtitle]="target.aspirantName + ' · Batch ' + target.batchCode"
          widthOverride="max-w-[580px]"
          [closeOnBackdrop]="false"
          [showClose]="false"
          (close)="dropping.set(null)"
        >
          <div class="space-y-3 text-xs text-slate-700">
            <p class="m-0">
              The seat in batch <strong class="tabular-nums">{{ target.batchCode }}</strong> is freed. You can register a replacement now or later,
              also after registration for new aspirants has closed.
            </p>
            <div>
              <label for="drop-reason" class="block mb-1 font-semibold text-slate-700">Reason for dropping <span class="text-rose-500">*</span></label>
              <app-dropdown
                inputId="drop-reason"
                [options]="dropReasons"
                [value]="dropReason()"
                (valueChange)="dropReason.set($event)"
                placeholder="Select a reason"
                class="w-full"
              />
            </div>
          </div>
          <ng-container modalFooter>
            <button appButton variant="outline" type="button" (click)="dropping.set(null)">Cancel</button>
            <button appButton variant="outline" type="button" [disabled]="!dropReason()" (click)="confirmDrop(false)">Drop Only</button>
            <button appButton type="button" [disabled]="!dropReason()" (click)="confirmDrop(true)">Drop &amp; Register Replacement</button>
          </ng-container>
        </app-modal>
      }
  `
})
export class AspirantListComponent {
  readonly aspirantService = inject(AspirantService);
  readonly batchService = inject(BatchService);
  readonly sdcService = inject(SdcService);
  readonly router = inject(Router);
  private readonly filterEngine = inject(FilterEngineService);

  readonly filterState = this.filterEngine.createState({ scopeKey: 'aspirant-list', defaultTab: 'ALL' });
  readonly message = signal<string>('');
  readonly pageSize = 10;

  readonly columns: TableColumn<AspirantRecord>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'aspirant', label: 'Aspirant', type: 'custom', width: 'min-w-[150px]' },
    { key: 'person', label: 'Gender & Age', type: 'custom', width: 'min-w-[170px]' },
    { key: 'background', label: 'Category & Qualification', type: 'custom', width: 'min-w-[170px]' },
    { key: 'contact', label: 'Aadhaar & Mobile', type: 'custom', width: 'min-w-[140px]' },
    { key: 'district', label: 'District', type: 'custom', width: 'min-w-[110px]' },
    { key: 'batch', label: 'Batch & Course', type: 'custom', width: 'min-w-[200px]' },
    { key: 'center', label: 'Center (SDC)', type: 'custom', width: 'min-w-[170px]' },
    { key: 'scheme', label: 'Scheme & Category', type: 'custom', width: 'min-w-[140px]' },
    { key: 'enrollmentDate', label: 'Enrolled On', align: 'center', cellClass: 'whitespace-nowrap tabular-nums font-normal text-slate-800 text-[13px]', width: 'w-28' },
    { key: 'status', label: 'Status', type: 'custom', width: 'min-w-[110px]' },
    { key: 'actions', label: 'Actions', align: 'center', type: 'custom', width: 'w-28 min-w-[90px]' }
  ];

  readonly sdcOptions = computed(() => {
    const used = new Set(this.aspirantService.aspirants().map(a => a.sdcCode));
    return this.sdcService
      .sdcs()
      .filter(s => used.has(s.sdcCode))
      .map(s => ({ code: s.sdcCode, name: `${s.sdcName} (${s.sdcCode})` }));
  });

  readonly batchOptions = computed(() => {
    const used = new Set(this.aspirantService.aspirants().map(a => a.batchCode));
    return this.batchService
      .batches()
      .filter(b => used.has(b.batchCode))
      .map(b => ({ code: b.batchCode, course: b.courseName }));
  });

  readonly schemeOptions = computed(() => Array.from(new Set(this.aspirantService.aspirants().map(a => a.scheme).filter((s): s is string => !!s))));

  readonly filterConfigs = computed<MasterFilterConfig[]>(() => [
    {
      key: 'sdcCode',
      label: 'Center',
      placeholder: 'All Centers',
      choices: this.sdcOptions().map(s => ({ label: s.name, value: s.code }))
    },
    {
      key: 'batchCode',
      label: 'Batch',
      placeholder: 'All Batches',
      choices: this.batchOptions().map(b => ({ label: `${b.code} - ${b.course}`, value: b.code }))
    },
    {
      key: 'scheme',
      label: 'Scheme',
      placeholder: 'All Schemes',
      choices: this.schemeOptions().map(s => ({ label: s, value: s }))
    }
  ]);

  readonly statusTabs = computed(() => {
    const list = this.aspirantService.aspirants();
    const count = (status: AspirantTrainingStatus) => list.filter(a => a.trainingStatus === status).length;
    return [
      { id: 'ALL', label: 'All Aspirants', count: list.length },
      { id: 'ENROLLED', label: 'Enrolled', count: count('ENROLLED') },
      { id: 'IN_TRAINING', label: 'In Training', count: count('IN_TRAINING') },
      { id: 'COMPLETED', label: 'Completed', count: count('COMPLETED') },
      { id: 'CERTIFIED', label: 'Certified', count: count('CERTIFIED') },
      { id: 'DROPOUT', label: 'Dropout', count: count('DROPOUT') }
    ];
  });

  readonly filteredAspirants = computed(() => {
    let list = this.aspirantService.aspirants();
    const activeTab = this.filterState.tab();
    const fv = this.filterState.filterValues();
    if (activeTab && activeTab !== 'ALL') list = list.filter(a => a.trainingStatus === activeTab);
    if (fv['sdcCode']) list = list.filter(a => a.sdcCode === fv['sdcCode']);
    if (fv['batchCode']) list = list.filter(a => a.batchCode === fv['batchCode']);
    if (fv['scheme']) list = list.filter(a => a.scheme === fv['scheme']);

    const q = this.filterState.searchQuery().toLowerCase().trim();
    if (q) {
      list = list.filter(a =>
        [a.id, a.aspirantName, a.aadhaarMasked, a.aadhaarNo, a.mobileNo, a.email, a.sdcName, a.sdcCode, a.sdcDistrict, a.batchCode, a.courseName, a.scheme, a.relationName, a.permCity, a.permDistrict, a.janaadhaarId]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    return list;
  });

  resetFilters(): void {
    this.filterState.reset();
  }

  statusText(status: AspirantTrainingStatus): string {
    return ASPIRANT_STATUS_LABEL[status] ?? status;
  }

  statusClass(status: AspirantTrainingStatus): string {
    return aspirantStatusClass(status);
  }

  /** Scheme category of the center the aspirant's batch belongs to, in normal case. */
  schemeCategory(a: AspirantRecord): string {
    return categoryLabel(this.sdcService.getSdcById(a.sdcId)?.schemeCategory);
  }

  // ---- Drop and replace --------------------------------------------------------------------------

  protected readonly dropReasons = DROP_REASONS;
  /** The student the partner is about to drop (waiting for the reason and confirmation). */
  readonly dropping = signal<AspirantRecord | null>(null);
  readonly dropReason = signal<string>('');

  /** An active student of an approved batch that is still running can be dropped. */
  canDrop(a: AspirantRecord): boolean {
    return a.trainingStatus !== 'DROPOUT' && isRunningApproved(this.batchService.getBatchById(a.batchId));
  }

  /** A dropped student whose seat is still empty can be replaced. */
  canReplace(a: AspirantRecord): boolean {
    return this.aspirantService.canRegisterReplacementFor(a);
  }

  askToDrop(a: AspirantRecord): void {
    this.dropReason.set('');
    this.dropping.set(a);
  }

  confirmDrop(thenReplace: boolean): void {
    const target = this.dropping();
    if (!target) return;
    const dropped = this.aspirantService.dropAspirant(target.id, this.dropReason());
    this.dropping.set(null);
    if (!dropped) {
      this.message.set(`${target.aspirantName} could not be dropped.`);
      return;
    }
    if (thenReplace) {
      this.registerReplacement(target);
      return;
    }
    this.message.set(`${target.aspirantName} dropped from batch ${target.batchCode}. A seat is free for a replacement.`);
  }

  /** Opens the registration for the batch, to put a new student in the seat of the dropped one. */
  registerReplacement(a: AspirantRecord): void {
    this.router.navigate(['/batches', a.batchId, 'map-aspirant'], { queryParams: { replace: a.id } });
  }

  viewDetails(aspirant: AspirantRecord): void {
    this.router.navigate(['/aspirants', aspirant.id]);
  }

  exportToCsv(): void {
    const data = this.filteredAspirants().length > 0 ? this.filteredAspirants() : this.aspirantService.aspirants();
    if (!data.length) return;
    downloadAspirantsCsv(data);
    this.message.set(`Exported ${data.length} aspirant record${data.length === 1 ? '' : 's'} to CSV.`);
  }
}
