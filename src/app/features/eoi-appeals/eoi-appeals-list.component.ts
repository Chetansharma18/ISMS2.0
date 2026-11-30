import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import {
  ButtonComponent,
  DropdownComponent,
  IconComponent,
  ListPageComponent,
  StatusBadgeComponent,
  TableColumn
} from '../../shared';
import { NotificationService } from '../../core/services/notification.service';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import type { AuthorityAppeal } from './eoi-appeals.model';
import { EoiAppealsService } from './eoi-appeals.service';
import { APPEAL_STATUS_FILTERS, appealStatusText, appealStatusVariant, resultText } from './eoi-appeals.util';

/**
 * EOI Appeals (Appeal Authority): applicants' appeals against published EOI results.
 * View opens the appeal on its own page (/admin/eoi-appeals/:id), where it is accepted or rejected.
 */
@Component({
  selector: 'app-eoi-appeals-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ListPageComponent, ButtonComponent, IconComponent, StatusBadgeComponent, DropdownComponent],
  template: `
    <app-list-page
      title="EOI Appeals"
      [(searchQuery)]="searchQuery"
      searchPlaceholder="Search application no., organisation, ref no., scheme..."
      [columns]="columns"
      [data]="filtered()"
      itemUnit="appeals"
      [emptyMessage]="loading() ? 'Loading appeals...' : 'No appeals found.'"
      [customTemplates]="{ status: statusTpl, result: resultTpl, submittedAt: dateTpl, action: actionTpl }"
    >
      <div beforeTable class="flex flex-wrap items-center gap-2 text-xs">
        <span class="font-semibold text-slate-700 uppercase tracking-wider text-[11px]">Status:</span>
        <app-dropdown
          size="sm"
          class="min-w-[220px]"
          [options]="statusOptions"
          [value]="status()"
          (valueChange)="onStatusChange($event)"
          placeholder="All"
        />
      </div>
    </app-list-page>

    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="statusVariant(row.status)">{{ statusText(row.status) }}</app-status-badge>
    </ng-template>

    <ng-template #resultTpl let-row>
      <span>{{ result(row.resultAtAppeal, row.gradeAtAppeal) }}</span>
    </ng-template>

    <ng-template #dateTpl let-row>
      <span class="whitespace-nowrap">{{ row.submittedAt | date: 'dd MMM yyyy, hh:mm a' }}</span>
    </ng-template>

    <ng-template #actionTpl let-row>
      <div class="flex justify-center">
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          tone="blue"
          type="button"
          (click)="$event.stopPropagation(); open(row)"
          title="View appeal"
          aria-label="View appeal"
        >
          <app-icon name="eye" size="sm" />
        </button>
      </div>
    </ng-template>
  `
})
export class EoiAppealsListComponent {
  private readonly api = inject(EoiAppealsService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly searchQuery = signal('');
  protected readonly status = signal('');
  protected readonly loading = signal(false);
  private readonly appeals = signal<AuthorityAppeal[]>([]);

  protected readonly statusOptions = APPEAL_STATUS_FILTERS;
  protected readonly statusText = appealStatusText;
  protected readonly statusVariant = appealStatusVariant;
  protected readonly result = resultText;

  protected readonly columns: TableColumn<AuthorityAppeal>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-16' },
    { key: 'applicationNo', label: 'Application No.' },
    { key: 'organisationName', label: 'Organisation' },
    { key: 'refNo', label: 'EOI Ref No.' },
    { key: 'schemeName', label: 'Scheme Name' },
    { key: 'result', label: 'Result at Appeal' },
    { key: 'submittedAt', label: 'Submitted On' },
    { key: 'status', label: 'Status', align: 'center' },
    { key: 'action', label: 'Action', align: 'center', width: 'w-20' }
  ];

  protected readonly filtered = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const rows = this.appeals();
    if (!q) return rows;
    return rows.filter(a =>
      [a.applicationNo, a.organisationName, a.refNo, a.schemeName].some(v => (v ?? '').toLowerCase().includes(q))
    );
  });

  constructor() {
    this.load();
  }

  protected onStatusChange(value: string): void {
    this.status.set(value ?? '');
    this.load();
  }

  protected open(row: AuthorityAppeal): void {
    this.router.navigate(['/admin/eoi-appeals', row.id]);
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .list(this.status() || null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: page => {
          this.appeals.set(page.items ?? []);
          this.loading.set(false);
        },
        error: (e: unknown) => {
          this.appeals.set([]);
          this.loading.set(false);
          this.notifications.error(errorText(e, 'The appeals could not be loaded.'));
        }
      });
  }
}
