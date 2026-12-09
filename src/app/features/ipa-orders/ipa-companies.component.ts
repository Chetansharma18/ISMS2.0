import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import {
  BadgeVariant,
  ButtonComponent,
  IconComponent,
  ListPageComponent,
  OtpDialogComponent,
  StatusBadgeComponent,
  TableColumn,
  openBlob
} from '../../shared';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import { SanctionReasonModalComponent } from '../sanction-orders/components/sanction-reason-modal.component';
import { IpaApiService } from './ipa-api.service';
import type { IpaCompany, IpaListItem, IpaStatus, IpaSummary } from './ipa.models';
import { IPA_STATUS_BADGE, inr } from './ipa.util';

/**
 * The companies of one EOI (`?eoiRefNo=`) with their targets and IPAs. "Sign all" e-signs every ready draft with one
 * OTP; "Publish all" sends every signed IPA to its own company with one OTP. A company that backs out is recorded
 * here: its remaining target goes to the free pool, which additional IPAs of other companies can take.
 */
@Component({
  selector: 'app-ipa-companies',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ListPageComponent, ButtonComponent, IconComponent, StatusBadgeComponent, OtpDialogComponent, SanctionReasonModalComponent],
  template: `
    <app-list-page
      [title]="'IPA · ' + eoiRefNo"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'In-Principal Approval (IPA)', url: '/admin/ipa' }, { label: eoiRefNo }]"
      [(searchQuery)]="search"
      searchPlaceholder="Search company or application ID..."
      [columns]="columns"
      [data]="filtered()"
      [loading]="loading()"
      itemUnit="companies"
      [emptyMessage]="error() || 'No company is on this sanction order.'"
      [customTemplates]="{ company: companyTemplate, targets: targetsTemplate, ipas: ipasTemplate, action: actionTemplate }"
    >
      <button headerActions appButton variant="outline" size="sm" (click)="goBack()">
        <app-icon name="back" size="sm" />
        <span>All EOIs</span>
      </button>
      <button headerActions appButton variant="outline" size="sm" (click)="openTemplate()">
        <app-icon name="edit" size="sm" />
        <span>IPA Text</span>
      </button>
      @if (summary(); as s) {
        <ng-container headerActions>
          <button appButton variant="secondary" size="sm" [disabled]="busy() || !s.canSign" (click)="otp.set('sign')"
            [attr.title]="s.canSign ? null : 'No draft is ready to sign, or you do not have the IpaSign permission.'">
            <app-icon name="shield-check" size="sm" />
            <span>Sign All ({{ s.ready.length }})</span>
          </button>
          <button appButton size="sm" [disabled]="busy() || !s.canPublish" (click)="otp.set('publish')"
            [attr.title]="s.canPublish ? null : 'No signed IPA is waiting, or you do not have the IpaPublish permission.'">
            <app-icon name="upload" size="sm" />
            <span>Publish All ({{ s.toPublish.length }})</span>
          </button>
        </ng-container>
      }

      @if (summary(); as s) {
        <div beforeTable class="space-y-2 text-xs">
          <p class="m-0 text-slate-600">
            {{ s.schemeName }} · FY {{ s.financialYear }} · Sanction Order {{ s.sanctionOrderNo }} ({{ s.sanctionDate }}) ·
            <span class="tabular-nums">{{ inr(s.issuedTarget) }} of {{ inr(s.sanctionedTarget) }} issued</span>
            @if (s.poolFreed) { · free pool <span class="tabular-nums">{{ inr(s.poolAvailable) }} of {{ inr(s.poolFreed) }}</span> left }
          </p>
          @if (s.blocked.length) {
            <div class="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
              <span class="block font-semibold">Not ready to sign</span>
              @for (b of s.blocked; track b.ipa.id) {
                <span class="block">{{ b.ipa.agencyName }} {{ b.ipa.seqLabel }}: {{ messages(b.blockers) }}</span>
              }
            </div>
          }
          @for (w of s.withdrawals; track w.applicationId) {
            <p class="m-0 text-slate-600">{{ w.agencyName }} withdrew: {{ w.reason }} ({{ inr(w.freedTarget) }} to the free pool)</p>
          }
          @if (message()) { <p class="m-0 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800" role="status">{{ message() }}</p> }
        </div>
      }
    </app-list-page>

    <ng-template #companyTemplate let-row>
      <span class="block text-slate-900">{{ row.agencyName }}</span>
      <span class="block text-[11px] text-slate-500 tabular-nums">{{ row.applicationNo }} · MoU {{ row.mouStatus }}</span>
      @if (row.withdrawn) { <app-status-badge variant="danger">Withdrawn</app-status-badge> }
    </ng-template>
    <ng-template #targetsTemplate let-row>
      <span class="block text-xs tabular-nums">Sanctioned {{ inr(row.sanctioned) }} · issued {{ inr(row.issued) }} in {{ row.issuedCount }} IPA(s)</span>
      <span class="block text-[11px] text-slate-500 tabular-nums">
        Remaining {{ inr(row.remaining) }}@if (row.reserved) { · {{ inr(row.reserved) }} in the open draft }@if (row.receivedFromPool) { · {{ inr(row.receivedFromPool) }} from the pool }
      </span>
    </ng-template>
    <ng-template #ipasTemplate let-row>
      <div class="flex flex-col gap-1">
        @for (ipa of row.ipas; track ipa.id) {
          <span class="flex items-center gap-1.5 text-xs">
            <app-status-badge [variant]="badgeOf(ipa.status)">{{ ipa.seqLabel }} {{ ipa.status }}</app-status-badge>
            <span class="tabular-nums text-slate-600">{{ inr(ipa.totalTarget) }}</span>
            <button appButton variant="ghost" size="sm" iconOnly [title]="'View ' + ipa.seqLabel" [attr.aria-label]="'View ' + ipa.seqLabel" [disabled]="busy()" (click)="view(ipa)">
              <app-icon name="eye" size="sm" />
            </button>
          </span>
        } @empty {
          <span class="text-slate-400 text-xs">{{ row.mouStatus === 'Accepted' ? '-' : 'Waiting for the MoU' }}</span>
        }
      </div>
    </ng-template>
    <ng-template #actionTemplate let-row>
      <div class="flex items-center justify-center gap-1.5 flex-wrap">
        @if (row.openDraftId) {
          <button appButton size="sm" (click)="edit(row.openDraftId)">Edit Draft</button>
        } @else if (row.canCreate) {
          <button appButton variant="outline" size="sm" [disabled]="busy()" (click)="additional(row)">Additional IPA</button>
        }
        @if (summary()?.canCreate && !row.withdrawn) {
          <button appButton variant="ghost" size="sm" [disabled]="busy()" (click)="toWithdraw.set(row)">Withdraw</button>
        }
      </div>
    </ng-template>

    @if (otp() && summary(); as s) {
      <app-otp-dialog
        [title]="otp() === 'sign' ? 'Sign IPAs' : 'Publish IPAs'"
        [subtitle]="s.eoiRefNo + ' · ' + s.schemeName"
        [action]="otp() === 'sign' ? 'ipa-sign' : 'ipa-publish'" [refId]="s.eoiId"
        [submit]="otp() === 'sign' ? sign : publish" [confirmLabel]="otp() === 'sign' ? 'E-Sign All' : 'Publish All'"
        (done)="afterOtp($any($event))" (close)="otp.set(null)">
        @if (otp() === 'sign') {
          It signs {{ s.ready.length }} IPA draft(s): {{ names(s.ready) }}. Each gets its IPA No. and your e-signature. If a draft changes
          before you enter the OTP, request a new one.
        } @else {
          It publishes {{ s.toPublish.length }} signed IPA(s): {{ names(s.toPublish) }}. Each company gets only its own IPA, by portal
          notice, SMS and email. It cannot be undone.
        }
      </app-otp-dialog>
    }
    @if (toWithdraw(); as c) {
      <app-sanction-reason-modal
        [title]="c.agencyName + ' backs out'"
        [subtitle]="'Its open draft is discarded and its remaining target (' + inr(c.sanctioned - c.issuedOwn) + ') goes to the free pool. Issued IPAs stay.'"
        confirmLabel="Record Withdrawal"
        [danger]="true"
        [busy]="busy()"
        [error]="dialogError()"
        (confirm)="withdraw(c, $event)"
        (close)="toWithdraw.set(null)"
      />
    }
  `
})
export class IpaCompaniesComponent implements OnInit {
  private readonly api = inject(IpaApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected badgeOf(status: IpaStatus): BadgeVariant {
    return IPA_STATUS_BADGE[status];
  }
  protected readonly inr = inr;
  protected readonly eoiRefNo = this.route.snapshot.queryParamMap.get('eoiRefNo') ?? '';
  readonly summary = signal<IpaSummary | null>(null);
  readonly search = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly dialogError = signal('');
  readonly otp = signal<'sign' | 'publish' | null>(null);
  readonly toWithdraw = signal<IpaCompany | null>(null);

  readonly sign = (otp: string): Observable<IpaSummary> => this.api.sign(this.eoiRefNo, otp);
  readonly publish = (otp: string): Observable<IpaSummary> => this.api.publish(this.eoiRefNo, otp);

  readonly columns: TableColumn<IpaCompany>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'company', label: 'Company', type: 'custom', width: 'min-w-[220px]' },
    { key: 'targets', label: 'Target', type: 'custom', width: 'min-w-[230px]' },
    { key: 'ipas', label: 'IPAs', type: 'custom', width: 'min-w-[190px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[190px]' }
  ];

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const list = this.summary()?.companies ?? [];
    return q ? list.filter(c => c.agencyName.toLowerCase().includes(q) || c.applicationNo.toLowerCase().includes(q)) : list;
  });

  ngOnInit(): void {
    if (!this.eoiRefNo) {
      this.error.set('Open the companies from the IPA page.');
      this.loading.set(false);
      return;
    }
    this.load();
  }

  protected messages(blockers: { message: string }[]): string {
    return blockers.map(b => b.message).join(' ');
  }

  protected names(items: IpaListItem[]): string {
    return items.map(i => `${i.agencyName} ${i.seqLabel}`).join(', ');
  }

  afterOtp(summary: IpaSummary): void {
    const action = this.otp();
    this.otp.set(null);
    this.summary.set(summary);
    this.message.set(action === 'sign' ? 'The IPAs are e-signed. Publish them to send each to its company.' : 'The IPAs are published to their companies.');
  }

  view(ipa: IpaListItem): void {
    this.busy.set(true);
    this.api.pdf(ipa.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        openBlob(blob);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.message.set(errorText(e, 'The IPA could not be opened.'));
      }
    });
  }

  edit(id: number): void {
    void this.router.navigate(['/admin/ipa/edit', id]);
  }

  additional(company: IpaCompany): void {
    this.busy.set(true);
    this.api.create(company.applicationId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ipa => {
        this.busy.set(false);
        this.edit(ipa.ipa.id);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.message.set(errorText(e, 'The IPA could not be created.'));
      }
    });
  }

  withdraw(company: IpaCompany, reason: string): void {
    this.busy.set(true);
    this.dialogError.set('');
    this.api.withdraw(company.applicationId, reason).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: summary => {
        this.busy.set(false);
        this.toWithdraw.set(null);
        this.summary.set(summary);
        this.message.set(`${company.agencyName}'s withdrawal is recorded.`);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.dialogError.set(errorText(e, 'The withdrawal could not be recorded.'));
      }
    });
  }

  openTemplate(): void {
    void this.router.navigate(['/admin/ipa-template'], { queryParams: { eoiRefNo: this.eoiRefNo } });
  }

  goBack(): void {
    void this.router.navigate(['/admin/ipa']);
  }

  private load(): void {
    this.api.summary(this.eoiRefNo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: s => {
        this.summary.set(s);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.error.set(errorText(e, 'The IPAs could not be loaded.'));
        this.loading.set(false);
      }
    });
  }
}
