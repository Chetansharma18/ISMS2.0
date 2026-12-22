import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, forkJoin, of } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DropdownComponent,
  IconComponent,
  InputDirective,
  SkeletonComponent,
  StatusBadgeComponent,
  SubPageComponent
} from '../../../../shared';
import { ApiError } from '../../../../core/http/api-error';
import { NotificationService } from '../../../../core/services/notification.service';
import { DataEngineService } from '../../../../core/services/data-engine.service';
import type { GradingMasterItem } from '../../../../core/models/admin-masters.model';
import { OrderOtpModalComponent } from '../../../orders/order-otp-modal.component';
import { openBlob } from '../../../orders/order-api';
import { ResultOrdersService } from '../../components/generate-empanelment-order-modal/result-orders.service';
import {
  EOI_RESULTS_PUBLISH_OTP,
  ESignChallengeDto,
  OrderDto,
  OrderType,
  OrdersOverviewDto,
  ReadinessDto
} from '../../components/generate-empanelment-order-modal/result-orders.util';
import { AppealsService } from '../appeals/appeals.service';
import { APPEAL_STATUS_BADGE, EoiAppeal, appealStatusLabel } from '../appeals/appeals.util';

const TYPES: readonly OrderType[] = ['Empanelment', 'Rejection'];

/**
 * Supplementary result orders of one EOI (`/admin/supplementary-orders/:eoiId`): round 2, 3 ... after the appeals.
 *
 * The appeals are heard offline. Here the committee approver records each accepted appeal's decision, drafts the
 * round's Empanelment / Rejection Order once the appeal period of the latest published round is over, the order's
 * signing authority e-signs it and a publisher releases the round. Every rule is checked again by the backend; the
 * buttons only follow what it reports (canRedecide, draftableFrom, the orders' signer and the readiness).
 */
@Component({
  selector: 'app-supplementary-orders-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DropdownComponent,
    IconComponent,
    InputDirective,
    OrderOtpModalComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    SubPageComponent
  ],
  template: `
    <app-sub-page
      title="Supplementary Result Orders"
      [subtitle]="(overview()?.refNo || '') + (round() ? ' · Round ' + round() : '')"
      backLabel="Back to Appeals"
      (back)="back()"
    >
      <div headerActions class="flex flex-wrap items-center gap-2">
        @if (rounds().length > 1) {
          <app-dropdown
            inputId="supplementary-round"
            size="sm"
            ariaLabel="Round"
            [options]="roundOptions()"
            [value]="'' + round()"
            (valueChange)="selectRound($event)"
          />
        }
        <button appButton size="sm" variant="outline" type="button" [disabled]="loading()" (click)="load()">
          <app-icon name="refresh" size="sm" />
          <span>Refresh</span>
        </button>
      </div>

      @if (loading() && !overview()) {
        <app-skeleton shape="detail" [sections]="2" label="Loading the supplementary orders" />
      } @else if (loadError()) {
        <p class="p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium" role="alert">{{ loadError() }}</p>
      } @else if (overview(); as o) {
        <div class="space-y-6">
          @if (!o.resultsPublishedAt) {
            <p class="p-3 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
              Supplementary orders follow the published results. Publish the round 1 orders first.
            </p>
          } @else if (isNextRound()) {
            @if (canDraft()) {
              <p class="p-3 text-xs rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                The appeal period of the latest published round is over: the round {{ round() }} order can be drafted.
              </p>
            } @else {
              <p class="p-3 text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                The round {{ round() }} order can be drafted after the appeal period ends on
                <strong>{{ o.draftableFrom | date: 'dd/MM/yyyy hh:mm a' }}</strong>. Meanwhile, record the committee's decisions below.
              </p>
            }
          }

          <!-- Appeals decided by this round -->
          <section class="rounded-xl border border-slate-200 overflow-hidden" aria-labelledby="supp-appeals">
            <div class="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200">
              <h2 id="supp-appeals" class="text-sm font-semibold text-slate-800">Appeals ({{ appeals().length }})</h2>
              <span class="text-xs text-slate-500">Heard offline; the approver records each decision.</span>
            </div>
            @if (appeals().length === 0) {
              <p class="px-4 py-4 text-xs text-slate-500">No accepted appeal is waiting for this round.</p>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-[13px]">
                  <thead class="text-left text-xs text-slate-500">
                    <tr>
                      <th class="px-4 py-2 font-semibold">Applicant</th>
                      <th class="px-4 py-2 font-semibold">Result Appealed</th>
                      <th class="px-4 py-2 font-semibold text-center">Status</th>
                      <th class="px-4 py-2 font-semibold">Committee Decision</th>
                      <th class="px-4 py-2 font-semibold text-center w-px">Action</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    @for (a of appeals(); track a.id) {
                      <tr>
                        <td class="px-4 py-2.5">
                          <span class="block font-medium text-slate-800">{{ a.organisationName || a.applicationNo }}</span>
                          <span class="block text-[11px] text-slate-500 tabular-nums">{{ a.applicationNo }} · against round {{ a.round }}</span>
                        </td>
                        <td class="px-4 py-2.5">{{ a.resultAtAppeal }}{{ a.gradeAtAppeal ? ' (' + a.gradeAtAppeal + ')' : '' }}</td>
                        <td class="px-4 py-2.5 text-center">
                          <app-status-badge [variant]="badge(a.status)">{{ statusLabel(a.status) }}</app-status-badge>
                        </td>
                        <td class="px-4 py-2.5">
                          @if (a.redecidedStatus) {
                            {{ a.redecidedStatus }}{{ a.redecidedStatus === 'Approved' ? ' (' + (a.redecidedGrade || 'grade in the sanction order') + ')' : '' }}
                            @if (a.outcome) { <span class="text-[11px] text-slate-500">· {{ a.outcome }}</span> }
                          } @else {
                            <span class="text-slate-400">Not recorded yet</span>
                          }
                        </td>
                        <td class="px-4 py-2.5 text-center whitespace-nowrap">
                          @if (a.canRedecide) {
                            <button appButton size="sm" variant="outline" type="button" [disabled]="busy()" (click)="openDecision(a)">
                              {{ a.redecidedStatus ? 'Change' : 'Record' }}
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>

          <!-- The round's two orders -->
          <section class="grid grid-cols-1 lg:grid-cols-2 gap-4" aria-label="Orders">
            @for (type of types; track type) {
              <div class="rounded-xl border border-slate-200 p-4 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-sm font-semibold text-slate-800">{{ type }} Order · round {{ round() }}</h3>
                  @if (latest(type); as order) {
                    <app-status-badge [variant]="order.isStale ? 'warning' : order.status === 'Published' ? 'success' : order.status === 'Signed' ? 'info' : 'submitted'">
                      {{ order.isStale ? 'Out of date' : order.status }} · v{{ order.version }}
                    </app-status-badge>
                  }
                </div>
                <p class="text-xs text-slate-600">
                  {{ changedCount(type) }} changed appeal result{{ changedCount(type) === 1 ? '' : 's' }}
                  to {{ type === 'Empanelment' ? 'Approved' : 'Rejected' }} waiting for this order.
                </p>
                @if (latest(type); as order) {
                  <p class="text-[11px] text-slate-500 tabular-nums">
                    {{ order.orderNo }} · {{ order.applicationCount }} row(s) · generated {{ order.generatedAt | date: 'dd/MM/yyyy hh:mm a' }}
                    @if (order.signer?.name) { · signing authority {{ order.signer?.name }} }
                  </p>
                }
                <div class="flex flex-wrap gap-2">
                  @if (isNextRound() && (!latest(type) || latest(type)!.status === 'Draft')) {
                    <button appButton size="sm" type="button" [disabled]="busy() || !canDraft() || changedCount(type) === 0" (click)="generate(type)">
                      {{ latest(type) ? 'Generate Again' : 'Generate Draft' }}
                    </button>
                  }
                  @if (latest(type); as order) {
                    <button appButton size="sm" variant="outline" type="button" (click)="viewFile(order)">
                      <app-icon name="eye" size="sm" />
                      <span>{{ order.status === 'Signed' || order.status === 'Published' ? 'Signed PDF' : 'Draft PDF' }}</span>
                    </button>
                    @if (order.status === 'Draft') {
                      <button appButton size="sm" variant="outline" type="button" (click)="editText(order)">Edit Text</button>
                    }
                    @if (order.signer?.canESign && !order.isStale) {
                      <button appButton size="sm" type="button" [disabled]="busy()" (click)="startESign(order)">E-sign</button>
                    }
                  }
                </div>
              </div>
            }
          </section>

          <!-- Release the round -->
          @if (readiness(); as r) {
            <section class="rounded-xl border border-slate-200 p-4 space-y-2" aria-labelledby="supp-release">
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <h3 id="supp-release" class="text-sm font-semibold text-slate-800">Publish round {{ round() }}</h3>
                @if (r.ready && r.canPublish && isNextRound()) {
                  <button appButton size="sm" type="button" [disabled]="busy()" (click)="publishing.set(true)">Publish to Applicants</button>
                }
              </div>
              @if (r.ready) {
                <p class="text-xs text-emerald-800">Every required order of the round is signed.</p>
              } @else {
                <ul class="list-disc pl-5 text-xs text-slate-600 space-y-0.5">
                  @for (m of r.missing; track m) { <li>{{ m }}</li> }
                </ul>
              }
            </section>
          }
        </div>
      }
    </app-sub-page>

    <!-- Record the committee's decision of an appeal -->
    <app-action-modal
      [isOpen]="deciding() !== null"
      title="Record the Committee's Decision"
      [description]="(deciding()?.organisationName || deciding()?.applicationNo || '') + ': the decision taken after the offline hearing.'"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Save Decision"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      maxWidthClass="max-w-[520px]"
      (primaryAction)="saveDecision()"
      (secondaryAction)="closeDecision()"
      (close)="closeDecision()"
    >
      <div class="mt-4 space-y-4 text-left text-[13px]">
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="supp-decision">Decision*</label>
          <app-dropdown inputId="supp-decision" [options]="decisionOptions()" [(value)]="form.decision" placeholder="Select decision" />
        </div>
        @if (form.decision === 'Approved') {
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="supp-grade">
              Grade{{ deciding()?.gradeOptional ? ' (optional: can be given in the sanction order)' : '*' }}
            </label>
            @if (gradeOptions().length > 0) {
              <app-dropdown inputId="supp-grade" [options]="gradeOptions()" [(value)]="form.grade" placeholder="Select grade" [clearable]="true" />
            } @else {
              <input appInput id="supp-grade" class="w-full" [(ngModel)]="form.grade" placeholder="Grade" />
            }
          </div>
        }
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="supp-remark">Remark{{ form.decision === 'Rejected' ? '*' : '' }}</label>
          <textarea appInput id="supp-remark" rows="3" class="w-full" [(ngModel)]="form.remark"></textarea>
        </div>
        @if (actionError()) {
          <p class="text-xs font-medium text-rose-700" role="alert">{{ actionError() }}</p>
        }
      </div>
    </app-action-modal>

    <!-- E-sign one order with the signing authority's OTP -->
    <app-action-modal
      [isOpen]="signing() !== null"
      [title]="'E-sign ' + (signing()?.order?.orderNo || '')"
      [description]="signing()?.challenge ? 'An OTP was sent to ' + signing()!.challenge!.mobileMasked + '.' : 'Sending the OTP to your mobile...'"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="E-sign"
      [primaryLoading]="busy()"
      [disablePrimary]="busy() || !signing()?.challenge || otp.trim().length < 4"
      secondaryLabel="Cancel"
      maxWidthClass="max-w-[440px]"
      (primaryAction)="confirmESign()"
      (secondaryAction)="signing.set(null)"
      (close)="signing.set(null)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        @if (signing()?.challenge?.tempOtp) {
          <p class="text-xs text-amber-700">Test system: the OTP is <strong class="tabular-nums">{{ signing()!.challenge!.tempOtp }}</strong>.</p>
        }
        <label class="block mb-1 font-semibold text-slate-700" for="supp-otp">OTP*</label>
        <input appInput id="supp-otp" class="w-full tabular-nums" inputmode="numeric" maxlength="8" autocomplete="one-time-code" [(ngModel)]="otp" />
        @if (actionError()) {
          <p class="text-xs font-medium text-rose-700" role="alert">{{ actionError() }}</p>
        }
      </div>
    </app-action-modal>

    @if (eoiId(); as id) {
      <app-order-otp-modal
        [isOpen]="publishing()"
        [title]="'Publish round ' + round()"
        description="The revised results reach the applicants listed on this round's orders."
        confirmLabel="Publish"
        [otpAction]="publishOtp"
        [otpId]="id"
        [busy]="busy()"
        [error]="actionError()"
        (confirmed)="publish($event)"
        (closed)="publishing.set(false); actionError.set('')"
      />
    }
  `
})
export class SupplementaryOrdersPageComponent {
  private readonly orders = inject(ResultOrdersService);
  private readonly appealsApi = inject(AppealsService);
  private readonly notifications = inject(NotificationService);
  private readonly dataEngine = inject(DataEngineService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly types = TYPES;
  protected readonly publishOtp = EOI_RESULTS_PUBLISH_OTP;

  readonly eoiId = signal(0);
  /** The round shown; the next one to draft unless another is picked. */
  readonly round = signal(0);
  /** The round the next supplementary order is for (from the backend). */
  readonly nextRound = signal(0);
  readonly overview = signal<OrdersOverviewDto | null>(null);
  readonly readiness = signal<ReadinessDto | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly actionError = signal('');

  readonly deciding = signal<EoiAppeal | null>(null);
  form = { decision: '', grade: '', remark: '' };
  readonly signing = signal<{ order: OrderDto; challenge: ESignChallengeDto | null } | null>(null);
  otp = '';
  readonly publishing = signal(false);
  private readonly grades = signal<GradingMasterItem[]>([]);

  readonly appeals = computed(() => this.overview()?.appeals ?? []);
  readonly isNextRound = computed(() => this.round() > 1 && this.round() === this.nextRound());
  readonly canDraft = computed(() => {
    const from = this.overview()?.draftableFrom;
    return !!this.overview()?.resultsPublishedAt && (!from || Date.now() > Date.parse(from));
  });
  /** Supplementary rounds 2 .. the next one, newest first. */
  readonly rounds = computed(() => Array.from({ length: Math.max(0, this.nextRound() - 1) }, (_, i) => this.nextRound() - i));
  readonly roundOptions = computed(() => this.rounds().map(r => ({ value: '' + r, label: `Round ${r}${r === this.nextRound() ? ' (next)' : ''}` })));
  readonly decisionOptions = computed(() =>
    // An approved applicant's appeal can only change the grade (the backend refuses a rejection).
    this.deciding()?.resultAtAppeal === 'Approved'
      ? [{ value: 'Approved', label: 'Approve (grade)' }]
      : [{ value: 'Approved', label: 'Approve' }, { value: 'Rejected', label: 'Reject' }]
  );
  readonly gradeOptions = computed(() => {
    const scheme = (this.deciding()?.schemeName ?? '').trim().toLowerCase();
    const active = this.grades().filter(g => g.status !== 'Inactive');
    const forScheme = active.filter(g => (g.schemeName ?? '').trim().toLowerCase() === scheme);
    const list = forScheme.length > 0 ? forScheme : active.filter(g => !g.schemeName);
    return Array.from(new Set(list.map(g => g.grade).filter(Boolean))).map(g => ({ value: g, label: g }));
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = Number(params.get('eoiId'));
      this.eoiId.set(Number.isInteger(id) && id > 0 ? id : 0);
      this.round.set(0);
      this.load();
    });
  }

  back(): void {
    void this.router.navigate(['/admin/appeals'], { queryParams: { eoiId: this.eoiId() || null } });
  }

  selectRound(value: string): void {
    const r = Number(value);
    if (!Number.isInteger(r) || r < 2 || r === this.round()) return;
    this.round.set(r);
    this.load();
  }

  load(): void {
    const eoiId = this.eoiId();
    if (!eoiId) {
      this.loading.set(false);
      this.loadError.set('Open this page from the appeals of an EOI.');
      return;
    }
    this.loading.set(true);
    this.loadError.set('');
    // Round 1's overview says which supplementary round comes next; then the chosen round is read with its readiness.
    this.orders
      .overview(eoiId, 1)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: main => {
          const next = main.nextSupplementaryRound ?? 2;
          this.nextRound.set(next);
          const round = this.round() > 1 && this.round() <= next ? this.round() : next;
          this.round.set(round);
          forkJoin({
            overview: this.orders.overview(eoiId, round),
            readiness: this.orders.readiness(eoiId, round).pipe(catchError(() => of(null)))
          })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: ({ overview, readiness }) => {
                this.overview.set({ ...overview, draftableFrom: overview.draftableFrom ?? main.draftableFrom ?? null });
                this.readiness.set(readiness);
                this.loading.set(false);
              },
              error: (err: unknown) => this.failLoad(err)
            });
        },
        error: (err: unknown) => this.failLoad(err)
      });
  }

  private failLoad(err: unknown): void {
    this.loading.set(false);
    this.loadError.set(err instanceof ApiError ? err.message : 'The supplementary orders could not be loaded.');
  }

  latest(type: OrderType): OrderDto | null {
    return (
      this.overview()?.orders.find(o => o.type === type && o.isLatest && o.status !== 'Discarded' && o.status !== 'Superseded') ?? null
    );
  }

  /** Changed appeal results of this type waiting for the order (round 2+: the overview's counts). */
  changedCount(type: OrderType): number {
    const o = this.overview();
    return o ? (type === 'Empanelment' ? o.approved : o.rejected) : 0;
  }

  statusLabel(status: string): string {
    return appealStatusLabel(status);
  }

  badge(status: string) {
    return APPEAL_STATUS_BADGE[appealStatusLabel(status)] ?? 'neutral';
  }

  // ---- decisions ------------------------------------------------------------------------------

  openDecision(appeal: EoiAppeal): void {
    this.actionError.set('');
    this.form = {
      decision: appeal.redecidedStatus ?? (appeal.resultAtAppeal === 'Approved' ? 'Approved' : ''),
      grade: appeal.redecidedGrade ?? appeal.gradeAtAppeal ?? '',
      remark: appeal.redecidedRemark ?? ''
    };
    if (this.grades().length === 0) this.loadGrades();
    this.deciding.set(appeal);
  }

  closeDecision(): void {
    if (!this.busy()) this.deciding.set(null);
  }

  saveDecision(): void {
    const appeal = this.deciding();
    if (!appeal || this.busy()) return;
    const decision = this.form.decision;
    if (decision !== 'Approved' && decision !== 'Rejected') return this.actionError.set('Choose the decision.');
    if (decision === 'Rejected' && !this.form.remark.trim()) return this.actionError.set('Enter the reason for rejecting.');
    if (decision === 'Approved' && !appeal.gradeOptional && !this.form.grade) return this.actionError.set('Choose the grade.');
    this.run(
      this.appealsApi.redecide(this.eoiId(), appeal.id, { decision, grade: decision === 'Approved' ? this.form.grade : '', remark: this.form.remark }),
      'Decision recorded. Generate the draft again if it is out of date.',
      () => this.deciding.set(null)
    );
  }

  // ---- orders ---------------------------------------------------------------------------------

  generate(type: OrderType): void {
    this.run(this.orders.generate(this.eoiId(), type, this.round()), `${type} Order draft generated.`);
  }

  editText(order: OrderDto): void {
    void this.router.navigate(['/admin/result-orders', this.eoiId(), order.id]);
  }

  viewFile(order: OrderDto): void {
    const signed = order.status === 'Signed' || order.status === 'Published';
    this.orders
      .file(this.eoiId(), order.id, signed)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => openBlob(blob),
        error: (err: unknown) => this.notifications.error(err instanceof ApiError ? err.message : 'The PDF could not be opened.')
      });
  }

  startESign(order: OrderDto): void {
    this.actionError.set('');
    this.otp = '';
    this.signing.set({ order, challenge: null });
    this.orders
      .requestOrderESignOtp(this.eoiId(), order.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: challenge => this.signing.set({ order, challenge }),
        error: (err: unknown) => this.actionError.set(err instanceof ApiError ? err.message : 'The OTP could not be sent.')
      });
  }

  confirmESign(): void {
    const s = this.signing();
    if (!s?.challenge) return;
    this.run(
      this.orders.eSignOrder(this.eoiId(), s.order.id, s.challenge.challengeId, this.otp.trim()),
      `${s.order.orderNo} e-signed.`,
      () => this.signing.set(null)
    );
  }

  publish(otp: string): void {
    this.run(this.orders.publish(this.eoiId(), otp, this.round()), `Round ${this.round()} published to the applicants.`, () => {
      this.publishing.set(false);
      this.round.set(0);
    });
  }

  // ---- helpers --------------------------------------------------------------------------------

  private run<T>(call$: Observable<T>, success: string, done?: () => void): void {
    this.busy.set(true);
    this.actionError.set('');
    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        done?.();
        this.notifications.success(success);
        this.load();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        const message = err instanceof ApiError ? err.message : 'The change could not be saved.';
        // Errors of the modals stay in them; others are shown as a toast.
        if (this.deciding() || this.signing() || this.publishing()) this.actionError.set(message);
        else this.notifications.error(message);
      }
    });
  }

  private loadGrades(): void {
    this.dataEngine
      .for<GradingMasterItem>('GRADING_MASTERS')
      .getAll()
      .pipe(
        catchError(() => of([] as GradingMasterItem[])),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(list => this.grades.set(list));
  }
}
