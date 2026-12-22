import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent,
  TableColumn,
  TableComponent
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { ApiLink, OrderApi, formatNumber, itemsOf, linkOf, openBlob, unwrap } from '../order-api';
import { OrderOtpModalComponent } from '../order-otp-modal.component';
import { IPA_STATUS_BADGE, IpaCompany, IpaDetail, IpaEoi, IpaListItem, IpaSummary } from './ipa.models';

/**
 * In-Principal Approvals (`/admin/ipa`), on `/api/ipa`:
 * - the EOIs whose sanction order is released, with their IPA counts;
 * - `?eoiRefNo=`: the companies (sanctioned, issued, remaining, their IPAs), the EOI's free pool, the drafts that
 *   cannot be signed yet (and why), and "Publish all". Each company's links (create an additional IPA, open its
 *   draft, withdraw), each IPA's own "sign" (with its OTP) and the EOI's publish come from the backend.
 * The first IPA of a company is created when its MoU is accepted.
 */
@Component({
  selector: 'app-ipa-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    IconComponent,
    InputDirective,
    ListPageComponent,
    OrderOtpModalComponent,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    TableComponent
  ],
  template: `
    @if (!eoiRefNo()) {
      <app-list-page
        title="In-Principal Approval (IPA)"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'EOI Management' }, { label: 'IPA' }]"
        [(searchQuery)]="searchQuery"
        searchPlaceholder="Search EOI ref no. or scheme..."
        [columns]="eoiColumns"
        [data]="eoiRows()"
        [loading]="loading()"
        itemUnit="EOIs"
        [emptyMessage]="loadError() || 'No EOI has a released sanction order yet.'"
        [customTemplates]="{ counts: countsTpl, sanctionedTarget: targetTpl, action: eoiActionTpl }"
      />
    } @else {
      <app-page-shell>
        <app-page-header
          [title]="'IPA · ' + eoiRefNo()"
          [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'IPA', url: '/admin/ipa' }, { label: eoiRefNo() }]"
          [showBack]="true"
          (back)="openEoi(null)"
          backTitle="Back to IPA"
        >
          @if (summary(); as s) {
            @if (s.canPublish && s.toPublish.length > 0) {
              <button appButton size="sm" type="button" [disabled]="busy()" (click)="otp.set('publish')">Publish All ({{ s.toPublish.length }})</button>
            }
          }
        </app-page-header>

        @if (loading() && !summary()) {
          <app-skeleton shape="cards" [items]="4" label="Loading the IPAs" />
        } @else if (loadError()) {
          <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
        } @else if (summary(); as s) {
          <div class="space-y-5">
            <app-section-card [title]="s.schemeName">
              <div class="grid grid-cols-2 lg:grid-cols-5 gap-x-6 gap-y-4">
                <app-detail-field label="Sanction Order" [value]="s.sanctionOrderNo + ' · ' + s.sanctionDate" />
                <app-detail-field label="Financial Year" [value]="s.financialYear" />
                <app-detail-field label="Sanctioned Target" [value]="num(s.sanctionedTarget)" />
                <app-detail-field label="Issued Target" [value]="num(s.issuedTarget)" />
                <app-detail-field label="Free Pool" [value]="num(s.poolAvailable) + ' of ' + num(s.poolFreed) + ' freed'" />
              </div>
            </app-section-card>

            <app-section-card title="Companies">
              <app-table [columns]="companyColumns" [data]="s.companies" itemUnit="companies"
                [customTemplates]="{ mouStatus: mouTpl, sanctioned: sanctionedTpl, issued: issuedTpl, remaining: remainingTpl, ipas: ipasTpl, action: companyActionTpl }" />
            </app-section-card>

            @if (s.blocked.length > 0) {
              <app-section-card title="Not Ready to Sign">
                <div class="space-y-2">
                  @for (b of s.blocked; track b.ipa.id) {
                    <div class="rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <p class="text-xs font-semibold text-amber-900">{{ b.ipa.agencyName }} · {{ b.ipa.seqLabel }}</p>
                      <ul class="mt-1 pl-5 list-disc text-xs text-amber-900">
                        @for (x of b.blockers; track $index) { <li>{{ x.message }}</li> }
                      </ul>
                    </div>
                  }
                </div>
              </app-section-card>
            }

            @if (s.withdrawals.length > 0) {
              <app-section-card title="Withdrawn Agencies">
                <app-table [columns]="withdrawalColumns" [data]="s.withdrawals" itemUnit="agencies" />
              </app-section-card>
            }
          </div>
        }
      </app-page-shell>
    }

    <ng-template #countsTpl let-row>
      <span class="text-[12px] whitespace-nowrap">{{ row.mouAccepted }} MoU · {{ row.drafts }} draft · {{ row.signed }} signed · {{ row.published }} published</span>
    </ng-template>
    <ng-template #targetTpl let-row><span class="tabular-nums">{{ num(row.issuedTarget) }} / {{ num(row.sanctionedTarget) }}</span></ng-template>
    <ng-template #eoiActionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open EOI" (click)="openEoi(row.eoiRefNo)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>
    <ng-template #mouTpl let-row>
      <app-status-badge [variant]="row.withdrawn ? 'neutral' : row.mouStatus === 'Accepted' ? 'success' : 'warning'">
        {{ row.withdrawn ? 'Withdrawn' : row.mouStatus }}
      </app-status-badge>
    </ng-template>
    <ng-template #sanctionedTpl let-row><span class="tabular-nums">{{ num(row.sanctioned) }}</span></ng-template>
    <ng-template #issuedTpl let-row>
      <span class="tabular-nums">{{ num(row.issued) }}</span>
      @if (row.receivedFromPool) { <span class="block text-[11px] text-slate-500">{{ num(row.receivedFromPool) }} from pool</span> }
    </ng-template>
    <ng-template #remainingTpl let-row><span class="tabular-nums">{{ num(row.remaining) }}</span></ng-template>
    <ng-template #ipasTpl let-row>
      <div class="flex flex-wrap gap-1">
        @for (ipa of row.ipas; track ipa.id) {
          <button appButton variant="ghost" size="sm" type="button" [title]="ipa.ipaNo || ipa.seqLabel" (click)="openIpa(ipa)">
            <app-status-badge [variant]="ipaBadge(ipa.status)">{{ ipa.seqLabel }} · {{ ipa.status }}</app-status-badge>
          </button>
        }
        @if (row.ipas.length === 0) { <span class="text-[11px] text-slate-400">-</span> }
      </div>
    </ng-template>
    <ng-template #companyActionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        @for (ipa of signable(row); track ipa.id) {
          <button appButton size="sm" type="button" [disabled]="busy()" (click)="startSign(ipa)">Sign {{ ipa.seqLabel }}</button>
        }
        @if (has(row, 'draft')) {
          <button appButton variant="outline" size="sm" type="button" (click)="openDraft(row)">Open Draft</button>
        }
        @if (has(row, 'create')) {
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="create(row)">Additional IPA</button>
        }
        @if (has(row, 'withdraw')) {
          <button appButton variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="openWithdraw(row)">Withdraw</button>
        }
      </div>
    </ng-template>

    <app-action-modal
      [isOpen]="withdrawing() !== null"
      title="Agency Withdrew"
      description="Its remaining target goes to the EOI's free pool for the other agencies."
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Record Withdrawal"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="withdraw()"
      (secondaryAction)="withdrawing.set(null)"
      (close)="withdrawing.set(null)"
    >
      <div class="mt-4 space-y-2 text-left text-[13px]">
        <label class="block font-semibold text-slate-700" for="ipa-reason">Reason*</label>
        <textarea appInput id="ipa-reason" rows="3" class="w-full" [(ngModel)]="reason"></textarea>
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>

    @if (summary(); as s) {
      <app-order-otp-modal
        [isOpen]="otp() !== null"
        [title]="otp() === 'sign' ? 'Sign ' + (signing()?.ipa?.seqLabel ?? 'IPA') : 'Publish IPAs'"
        [description]="otp() === 'sign' ? (signing()?.ipa?.agencyName ?? '') : 'Every signed IPA goes to its own company.'"
        [confirmLabel]="otp() === 'sign' ? 'Sign' : 'Publish All'"
        [otpAction]="otp() === 'sign' ? (signing()?.link?.otp?.action ?? 'ipa-sign') : 'ipa-publish'"
        [otpId]="otp() === 'sign' ? (signing()?.link?.otp?.id ?? 0) : s.eoiId"
        [busy]="busy()"
        [error]="otpError()"
        (confirmed)="confirmOtp($event)"
        (closed)="otp.set(null); signing.set(null); otpError.set('')"
      />
    }
  `
})
export class IpaPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.IPA;

  readonly eoiRefNo = signal('');
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly searchQuery = signal('');
  readonly eois = signal<IpaEoi[]>([]);
  readonly summary = signal<IpaSummary | null>(null);

  readonly withdrawing = signal<IpaCompany | null>(null);
  readonly dialogError = signal('');
  reason = '';
  readonly otp = signal<'sign' | 'publish' | null>(null);
  /** The IPA being signed and its backend `sign` link (POST with the OTP of `link.otp`). */
  readonly signing = signal<{ ipa: IpaListItem; link: ApiLink } | null>(null);
  readonly otpError = signal('');

  readonly eoiColumns: TableColumn<IpaEoi>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'eoiRefNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[160px]' },
    { key: 'sanctionOrderNo', label: 'Sanction Order', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'companies', label: 'Companies', align: 'center' },
    { key: 'sanctionedTarget', label: 'Issued / Sanctioned', type: 'custom', align: 'right' },
    { key: 'counts', label: 'IPAs', type: 'custom' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];
  readonly companyColumns: TableColumn<IpaCompany>[] = [
    { key: 'applicationNo', label: 'Application No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'agencyName', label: 'Company', cellClass: 'min-w-[170px]' },
    { key: 'mouStatus', label: 'MoU', type: 'custom', align: 'center' },
    { key: 'sanctioned', label: 'Sanctioned', type: 'custom', align: 'right' },
    { key: 'issued', label: 'Issued', type: 'custom', align: 'right' },
    { key: 'remaining', label: 'Remaining', type: 'custom', align: 'right' },
    { key: 'ipas', label: 'IPAs', type: 'custom', cellClass: 'min-w-[180px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];
  readonly withdrawalColumns: TableColumn<Record<string, unknown>>[] = [
    { key: 'applicationNo', label: 'Application No.', cellClass: 'tabular-nums' },
    { key: 'agencyName', label: 'Company' },
    { key: 'freedTarget', label: 'Target Freed', align: 'right' },
    { key: 'reason', label: 'Reason' },
    { key: 'by', label: 'By' }
  ];

  readonly eoiRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.eois()
      .filter(e => !q || [e.eoiRefNo, e.schemeName].some(v => v.toLowerCase().includes(q)))
      .map((e, i) => ({ ...e, sNo: i + 1 }));
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.eoiRefNo.set(params.get('eoiRefNo') ?? '');
      this.summary.set(null);
      this.load();
    });
  }

  num(v: number): string {
    return formatNumber(v);
  }

  ipaBadge(status: string) {
    return IPA_STATUS_BADGE[status] ?? 'neutral';
  }

  has(company: IpaCompany, action: string): boolean {
    return linkOf(company.actions, action) !== null;
  }

  /** The company's IPAs the backend offers to sign now. */
  signable(company: IpaCompany): IpaListItem[] {
    return company.ipas.filter(ipa => linkOf(ipa.actions, 'sign') !== null);
  }

  startSign(ipa: IpaListItem): void {
    const link = linkOf(ipa.actions, 'sign');
    if (!link || this.busy()) return;
    this.otpError.set('');
    this.signing.set({ ipa, link });
    this.otp.set('sign');
  }

  openEoi(refNo: string | null): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { eoiRefNo: refNo } });
  }

  openIpa(ipa: IpaListItem): void {
    if (ipa.status === 'Draft' && linkOf(ipa.actions, 'save')) {
      void this.router.navigate(['/admin/ipa', ipa.id]);
      return;
    }
    this.api.blob(this.e.PDF, ipa.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  openDraft(company: IpaCompany): void {
    if (company.openDraftId) void this.router.navigate(['/admin/ipa', company.openDraftId]);
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const fail = (err: unknown) => {
      this.loading.set(false);
      this.loadError.set(err instanceof ApiError ? err.message : 'The IPAs could not be loaded.');
    };
    const ref = this.eoiRefNo();
    if (!ref) {
      this.api.call<unknown>(this.e.EOIS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.eois.set(itemsOf<IpaEoi>(r));
          this.loading.set(false);
        },
        error: fail
      });
      return;
    }
    this.api
      .call<unknown>(this.e.SUMMARY, { params: { eoiRefNo: ref } })
      .pipe(map(r => unwrap<IpaSummary>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: s => {
          this.summary.set(s);
          this.loading.set(false);
        },
        error: fail
      });
  }

  create(company: IpaCompany): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.CREATE, { body: { applicationId: company.applicationId } })
      .pipe(map(r => unwrap<IpaDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.busy.set(false);
          this.notifications.success('Additional IPA draft created.');
          if (d?.ipa?.id) void this.router.navigate(['/admin/ipa', d.ipa.id]);
          else this.load();
        },
        error: () => this.busy.set(false)
      });
  }

  openWithdraw(company: IpaCompany): void {
    this.reason = '';
    this.dialogError.set('');
    this.withdrawing.set(company);
  }

  withdraw(): void {
    const company = this.withdrawing();
    if (!company || this.busy()) return;
    if (!this.reason.trim()) {
      this.dialogError.set('Enter the reason.');
      return;
    }
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.WITHDRAW, { body: { applicationId: company.applicationId, reason: this.reason.trim() } })
      .pipe(map(r => unwrap<IpaSummary>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: s => {
          this.busy.set(false);
          this.withdrawing.set(null);
          if (s && 'companies' in s) this.summary.set(s);
          else this.load();
          this.notifications.success('Withdrawal recorded. Its remaining target is in the free pool.');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The withdrawal could not be recorded.');
        }
      });
  }

  confirmOtp(code: string): void {
    const step = this.otp();
    const s = this.summary();
    if (!step || !s || this.busy()) return;
    const signing = this.signing();
    if (step === 'sign' && !signing) return;
    this.busy.set(true);
    this.otpError.set('');
    const request =
      step === 'sign' && signing
        ? this.api.follow<unknown>(signing.link, { otp: code })
        : this.api.call<unknown>(this.e.PUBLISH, { body: { eoiRefNo: s.eoiRefNo, otp: code } });
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.otp.set(null);
        this.signing.set(null);
        this.notifications.success(step === 'sign' ? `${signing?.ipa.seqLabel ?? 'IPA'} signed.` : 'IPAs published to the companies.');
        this.load();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.otpError.set(err instanceof ApiError ? err.message : step === 'sign' ? 'The IPA could not be signed.' : 'The IPAs could not be published.');
      }
    });
  }
}
