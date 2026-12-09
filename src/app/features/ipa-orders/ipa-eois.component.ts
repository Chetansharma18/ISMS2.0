import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { ButtonComponent, ListPageComponent, TableColumn } from '../../shared';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import { IpaApiService } from './ipa-api.service';
import type { IpaEoi } from './ipa.models';
import { inr } from './ipa.util';

/** In-Principal Approval: the EOIs whose sanction order is released, with where their IPAs stand. */
@Component({
  selector: 'app-ipa-eois',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ListPageComponent, ButtonComponent],
  template: `
    <app-list-page
      title="In-Principal Approval (IPA)"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'In-Principal Approval (IPA)' }]"
      [(searchQuery)]="search"
      searchPlaceholder="Search EOI Ref No. or scheme..."
      [columns]="columns"
      [data]="filtered()"
      [loading]="loading()"
      itemUnit="EOIs"
      [emptyMessage]="error() || 'No sanction order has been released yet.'"
      [customTemplates]="{ eoiRefNo: refTemplate, ipas: ipasTemplate, target: targetTemplate, action: actionTemplate }"
    />
    <ng-template #refTemplate let-row>
      <span class="block font-semibold text-slate-900 tabular-nums">{{ row.eoiRefNo }}</span>
      <span class="block text-[11px] text-slate-500">{{ row.schemeName }} · FY {{ row.financialYear }} · {{ row.sanctionOrderNo }}</span>
    </ng-template>
    <ng-template #ipasTemplate let-row>
      <span class="text-xs tabular-nums">{{ row.drafts }} draft · {{ row.signed }} signed · {{ row.published }} published</span>
    </ng-template>
    <ng-template #targetTemplate let-row>
      <span class="block text-xs tabular-nums">{{ inr(row.issuedTarget) }} of {{ inr(row.sanctionedTarget) }} issued</span>
      @if (row.poolAvailable) { <span class="block text-[11px] text-slate-500">{{ inr(row.poolAvailable) }} in the free pool</span> }
    </ng-template>
    <ng-template #actionTemplate let-row>
      <div class="flex items-center justify-center gap-2">
        <button appButton variant="outline" size="sm" (click)="openTemplate(row)">IPA Text</button>
        @if (canIpas()) { <button appButton size="sm" (click)="open(row)">Companies</button> }
      </div>
    </ng-template>
  `
})
export class IpaEoisComponent implements OnInit {
  private readonly api = inject(IpaApiService);
  private readonly access = inject(TableAccessService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly inr = inr;
  readonly search = signal('');
  readonly eois = signal<IpaEoi[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  /** Role permissions: any IPA permission opens the companies; IpaTemplates alone only the text. */
  readonly canIpas = computed(() => ['Ipa', 'IpaSign', 'IpaPublish'].some(t => this.access.can(t, t === 'Ipa' ? 'GET' : 'POST')));

  readonly columns: TableColumn<IpaEoi>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'eoiRefNo', label: 'EOI Ref No. & Scheme', type: 'custom', width: 'min-w-[260px]' },
    { key: 'companies', label: 'Companies', align: 'center', format: (v, row) => `${v} (${row.mouAccepted} MoU accepted${row.withdrawn ? `, ${row.withdrawn} withdrawn` : ''})` },
    { key: 'ipas', label: 'IPAs', type: 'custom' },
    { key: 'target', label: 'Target', type: 'custom' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[200px]' }
  ];

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    return q ? this.eois().filter(e => [e.eoiRefNo, e.schemeName, e.sanctionOrderNo].some(v => v.toLowerCase().includes(q))) : this.eois();
  });

  ngOnInit(): void {
    this.api.eois().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.eois.set(list);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.error.set(errorText(e, 'The EOIs could not be loaded.'));
        this.loading.set(false);
      }
    });
  }

  open(row: IpaEoi): void {
    void this.router.navigate(['/admin/ipa/companies'], { queryParams: { eoiRefNo: row.eoiRefNo } });
  }

  openTemplate(row: IpaEoi): void {
    void this.router.navigate(['/admin/ipa-template'], { queryParams: { eoiRefNo: row.eoiRefNo } });
  }
}
