import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, forkJoin, of } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  IconComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent,
  TableColumn,
  TableComponent
} from '../../../shared';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { FormSchema, formatNumber, linkOf, openBlob } from '../order-api';
import { OrderFieldsComponent } from '../order-fields.component';
import { OrderOtpModalComponent } from '../order-otp-modal.component';
import {
  SANCTION_STATUS_BADGE,
  SanctionCandidate,
  SanctionCompany,
  SanctionContent,
  SanctionDetail,
  SanctionLine,
  SanctionOptions,
  canDo
} from './sanction.models';
import { SanctionService } from './sanction.service';

type Dialog =
  | { kind: 'line'; company: SanctionCompany | null; line: SanctionLine | null }
  | { kind: 'exclude'; company: SanctionCompany }
  | { kind: 'cancel' }
  | { kind: 'discard' };

/**
 * One sanction order (`/admin/sanction-orders/:id`), from GET /api/sanction-orders/{id}. The order lists what the
 * signed-in user may do (`actions`: edit, generate, discard, esign, publish, cancel) and each agency row its own links,
 * so the buttons follow the backend. E-sign and publish take the OTP sent to the user's own mobile.
 */
@Component({
  selector: 'app-sanction-order-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    DropdownComponent,
    IconComponent,
    InputDirective,
    OrderFieldsComponent,
    OrderOtpModalComponent,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="order()?.orderNo || 'Sanction Order'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Sanction Orders', url: '/admin/sanction-orders' }, { label: order()?.eoiRefNo || 'Order' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to Sanction Orders"
      >
        @if (order(); as o) {
          <!-- First Generate Draft; once a draft exists it is edited (and regenerated) in the draft editor. -->
          @if (o.status === 'Draft' && o.drafts.length > 0) {
            <button appButton variant="outline" size="sm" type="button" (click)="editDraft()">
              <app-icon name="edit" size="sm" /><span>{{ can('edit') ? 'Edit Draft' : 'Open Draft' }}</span>
            </button>
          }
          @if (o.drafts.length > 0) {
            <button appButton variant="outline" size="sm" type="button" (click)="viewDraft()">
              <app-icon name="eye" size="sm" /><span>Draft PDF</span>
            </button>
          }
          @if (o.signedUrl) {
            <button appButton variant="outline" size="sm" type="button" (click)="viewSigned()">
              <app-icon name="download" size="sm" /><span>Signed PDF</span>
            </button>
          }
          @if (can('generate')) {
            <button appButton size="sm" type="button" [variant]="o.drafts.length > 0 ? 'outline' : 'primary'" [disabled]="busy()"
              (click)="run(service.generate(o), o.drafts.length > 0 ? 'Draft PDF generated again.' : 'Draft generated. Edit it with Edit Draft.')">
              {{ o.drafts.length > 0 ? 'Regenerate Draft' : 'Generate Draft' }}
            </button>
          }
          @if (can('discard')) {
            <button appButton variant="danger" size="sm" type="button" [disabled]="busy()" (click)="dialog.set({ kind: 'discard' })">Discard</button>
          }
          @if (can('cancel')) {
            <button appButton variant="danger" size="sm" type="button" [disabled]="busy()" (click)="openReason({ kind: 'cancel' })">Cancel Order</button>
          }
          @if (can('esign')) {
            <button appButton size="sm" type="button" [disabled]="busy()" (click)="otp.set('sign')">E-sign</button>
          }
          @if (can('publish')) {
            <button appButton size="sm" type="button" [disabled]="busy()" (click)="otp.set('publish')">Release</button>
          }
        }
      </app-page-header>

      @if (loading() && !order()) {
        <app-skeleton shape="detail" [sections]="3" label="Loading the sanction order" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (order(); as o) {
        <div class="space-y-5">
          <app-section-card title="Order">
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-5">
              <app-detail-field label="Status">
                <app-status-badge [variant]="badge(o.status)">{{ o.status }}</app-status-badge>
              </app-detail-field>
              <app-detail-field label="EOI Reference No." [value]="o.eoiRefNo" />
              <app-detail-field label="Scheme" [value]="o.schemeName" />
              <app-detail-field label="Financial Year" [value]="o.financialYear" />
              <app-detail-field label="Total Target" [value]="num(o.totalTarget)" />
              <app-detail-field label="Signing Authority" [value]="o.signer?.name || '-'" />
              <app-detail-field label="Prepared" [value]="o.preparedBy + ' · ' + (o.preparedAt | date: 'dd/MM/yyyy')" />
              @if (o.signedAt) {
                <app-detail-field label="E-signed" [value]="(o.signedByName || '') + ' · ' + (o.signedAt | date: 'dd/MM/yyyy')" />
              }
              @if (o.publishedAt) {
                <app-detail-field label="Released" [value]="(o.publishedAt | date: 'dd/MM/yyyy hh:mm a') || '-'" />
              }
              @if (o.cancelReason) {
                <app-detail-field label="Cancel Reason" [value]="o.cancelReason" [span]="2" />
              }
            </div>
            @if (o.resultsChanged) {
              <p class="mt-4 text-xs font-medium text-amber-700">The EOI's results changed after this order was opened. Check the agencies before e-signing.</p>
            }
            @if (o.blockers.length > 0) {
              <div class="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p class="mb-1 text-xs font-semibold text-amber-900">Before it can be e-signed</p>
                <ul class="pl-5 list-disc text-xs text-amber-900 space-y-0.5">
                  @for (b of o.blockers; track $index) { <li>{{ b.message }}</li> }
                </ul>
              </div>
            }
          </app-section-card>

          <app-section-card title="Empanelled Agencies">
            <app-table [columns]="companyColumns" [data]="o.companies" itemUnit="agencies" emptyMessage="No empanelled agency."
              [customTemplates]="{ state: stateTpl, target: targetTpl, action: companyActionTpl }" />
          </app-section-card>

          <app-section-card title="Sanction Rows">
            @if (can('edit')) {
              <!-- Any applicant of the EOI with a published result can be given a row (also one not empanelled). -->
              <div class="mb-4 flex flex-wrap items-end gap-2 text-[13px]">
                <div class="min-w-[240px] flex-1">
                  <label class="block mb-1 font-semibold text-slate-700" for="so-lookup">Add another applicant</label>
                  <input appInput id="so-lookup" class="w-full" placeholder="Application ID or SSO ID" [(ngModel)]="lookupKey" (keyup.enter)="lookup()" />
                </div>
                <button appButton variant="outline" size="sm" type="button" [disabled]="busy() || !lookupKey.trim()" (click)="lookup()">Find</button>
                @if (candidate(); as c) {
                  <span class="text-xs text-slate-700">
                    {{ c.agencyName }} ({{ c.applicationNo }}) · {{ c.empanelled ? 'empanelled' : 'not empanelled' }}{{ c.grade ? ' · grade ' + c.grade : '' }}
                    · {{ c.state === 'OnOrder' ? 'already on the order' : c.state === 'Excluded' ? 'left out (bring it back above)' : 'no row yet' }}
                  </span>
                  @if (c.state === 'Missing') {
                    <button appButton size="sm" type="button" [disabled]="busy()" (click)="addCandidate(c)">Add Row</button>
                  }
                }
                @if (lookupError()) { <span class="text-xs font-medium text-rose-700" role="alert">{{ lookupError() }}</span> }
              </div>
            }
            <app-table [columns]="lineColumns" [data]="o.lines" itemUnit="rows" emptyMessage="No rows yet."
              [customTemplates]="{ sectors: sectorsTpl, target: lineTargetTpl, action: lineActionTpl }" />
          </app-section-card>

          @if (o.exclusions.length > 0) {
            <app-section-card title="Left Out">
              <app-table [columns]="exclusionColumns" [data]="o.exclusions" itemUnit="agencies" [customTemplates]="{ at: exclusionDateTpl }" />
            </app-section-card>
          }

          <app-section-card title="Order Text">
            @if (contentSchema(); as schema) {
              <div class="space-y-4">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 text-[13px]">
                  <div>
                    <label class="block mb-1 font-semibold text-slate-700" for="so-signer">Signing Authority</label>
                    <app-dropdown inputId="so-signer" [searchable]="true" [options]="signerOptions()" [disabled]="!can('edit')"
                      [value]="signerSsoId" (valueChange)="signerSsoId = $event" placeholder="Select signing authority" />
                  </div>
                  <div>
                    <label class="block mb-1 font-semibold text-slate-700" for="so-fy">Financial Year</label>
                    <app-dropdown inputId="so-fy" [options]="fyOptions()" [disabled]="!can('edit')"
                      [value]="financialYear" (valueChange)="financialYear = $event" placeholder="Select year" />
                  </div>
                </div>
                <app-order-fields [fields]="schema.fields" [values]="content" [disabled]="!can('edit')" (valuesChange)="content = $event" />
                @if (o.placeholders.length > 0) {
                  <p class="text-[11px] text-slate-500">Placeholders filled in when printed: {{ o.placeholders.join(', ') }}</p>
                }
                @if (can('edit')) {
                  <div class="flex flex-wrap justify-end gap-2">
                    <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="run(service.reloadTemplate(o), 'Text reloaded from the template.')">Reload Template</button>
                    <button appButton size="sm" type="button" [loading]="busy()" (click)="saveContent()">Save Text</button>
                  </div>
                }
              </div>
            } @else {
              <app-skeleton shape="form" [items]="6" label="Loading the order text" />
            }
          </app-section-card>

          @if (o.timeline.length > 0) {
            <app-section-card title="Timeline">
              <ol class="pl-5 list-decimal space-y-1 text-xs text-slate-700">
                @for (t of o.timeline; track $index) {
                  <li>{{ t.at | date: 'dd/MM/yyyy hh:mm a' }} · {{ t.action }} {{ t.toStatus ? '→ ' + t.toStatus : '' }} · {{ t.byName || t.by }}{{ t.remark ? ' · ' + t.remark : '' }}</li>
                }
              </ol>
            </app-section-card>
          }
        </div>
      }
    </app-page-shell>

    <ng-template #stateTpl let-row>
      <app-status-badge [variant]="row.state === 'OnOrder' ? 'success' : row.state === 'Excluded' ? 'neutral' : 'warning'">
        {{ row.state === 'OnOrder' ? 'On Order' : row.state }}
      </app-status-badge>
    </ng-template>
    <ng-template #targetTpl let-row><span class="tabular-nums">{{ num(row.target) }}</span></ng-template>
    <ng-template #companyActionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        @if (link(row.actions, 'add')) {
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="openLine(row, null)">Add Row</button>
        }
        @if (link(row.actions, 'exclude')) {
          <button appButton variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="openReason({ kind: 'exclude', company: row })">Leave Out</button>
        }
        @if (link(row.actions, 'include')) {
          <button appButton variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="run(service.include(order()!, row.applicationId), 'Agency brought back.')">Bring Back</button>
        }
      </div>
    </ng-template>
    <ng-template #sectorsTpl let-row>{{ sectorNames(row) }}</ng-template>
    <ng-template #lineTargetTpl let-row>
      <span class="tabular-nums">{{ num(row.target ?? 0) }}</span>
      @if (row.gradeRange) { <span class="block text-[11px] text-slate-500">Range {{ row.gradeRange }}</span> }
    </ng-template>
    <ng-template #lineActionTpl let-row>
      <div class="flex items-center justify-center gap-1">
        @if (link(row.actions, 'save')) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Edit" aria-label="Edit row" [disabled]="busy()" (click)="openLine(null, row)">
            <app-icon name="edit" size="sm" />
          </button>
        }
        @if (link(row.actions, 'delete')) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Delete" aria-label="Delete row" [disabled]="busy()" (click)="run(service.deleteLine(order()!, row.id), 'Row deleted.')">
            <app-icon name="trash" size="sm" />
          </button>
        }
      </div>
    </ng-template>
    <ng-template #exclusionDateTpl let-row>{{ row.at | date: 'dd/MM/yyyy' }}</ng-template>

    <!-- Row / reason / discard dialogs -->
    <app-action-modal
      [isOpen]="dialog() !== null"
      [title]="dialogTitle()"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      [primaryLabel]="dialog()?.kind === 'discard' ? 'Discard' : 'Save'"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      maxWidthClass="max-w-[540px]"
      (primaryAction)="submitDialog()"
      (secondaryAction)="closeDialog()"
      (close)="closeDialog()"
    >
      <div class="mt-4 space-y-4 text-left text-[13px]">
        @switch (dialog()?.kind) {
          @case ('line') {
            <div>
              <label class="block mb-1 font-semibold text-slate-700" for="so-district">Sanction District*</label>
              <app-dropdown inputId="so-district" [searchable]="true" [options]="districtOptions()" [value]="lineForm.districtId" (valueChange)="lineForm.districtId = $event" placeholder="Select district" />
            </div>
            <div>
              <label class="block mb-1 font-semibold text-slate-700">Sanction Sector(s)*</label>
              <app-dropdown multiple [searchable]="true" [options]="sectorOptions()" [values]="lineForm.sectorIds" (valuesChange)="lineForm.sectorIds = $event" placeholder="Select sectors" />
            </div>
            <div>
              <label class="block mb-1 font-semibold text-slate-700" for="so-grade">Grade</label>
              <app-dropdown inputId="so-grade" [options]="gradeOptions()" [value]="lineForm.grade" (valueChange)="setGrade($event)" [clearable]="true" placeholder="No grade" />
              <p class="mt-1 text-[11px] text-slate-500">
                The grade printed on the sanction order and its target range. An agency approved on appeal without a grade gets it here.
              </p>
            </div>
            <div>
              <label class="block mb-1 font-semibold text-slate-700" for="so-target">Sanction Target*</label>
              <input appInput id="so-target" type="number" min="0" class="w-full tabular-nums" [(ngModel)]="lineForm.target" />
              @if (lineForm.range) { <p class="mt-1 text-[11px] text-slate-500">Within the grade's range {{ lineForm.range }}.</p> }
            </div>
          }
          @case ('discard') {
            <p class="text-slate-700">Discard this draft order? A new order can be opened for the EOI afterwards.</p>
          }
          @default {
            <div>
              <label class="block mb-1 font-semibold text-slate-700" for="so-reason">Reason*</label>
              <textarea appInput id="so-reason" rows="3" class="w-full" [(ngModel)]="reason"></textarea>
            </div>
          }
        }
        @if (dialogError()) {
          <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p>
        }
      </div>
    </app-action-modal>

    @if (order(); as o) {
      <app-order-otp-modal
        [isOpen]="otp() !== null"
        [title]="otp() === 'sign' ? 'E-sign Sanction Order' : 'Release Sanction Order'"
        [description]="otp() === 'sign' ? 'Enter the OTP sent to your mobile to e-sign this order.' : 'Releasing sends the order to every agency on it.'"
        [confirmLabel]="otp() === 'sign' ? 'E-sign' : 'Release'"
        [otpAction]="otp() === 'sign' ? 'sanction-sign' : 'sanction-publish'"
        [otpId]="o.id"
        [busy]="busy()"
        [error]="otpError()"
        (confirmed)="confirmOtp($event)"
        (closed)="otp.set(null); otpError.set('')"
      />
    }
  `
})
export class SanctionOrderDetailComponent {
  protected readonly service = inject(SanctionService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly order = signal<SanctionDetail | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly contentSchema = signal<FormSchema | null>(null);
  private readonly options = signal<SanctionOptions | null>(null);
  private readonly signers = signal<{ ssoId: string; name: string }[]>([]);

  content: SanctionContent = {};
  signerSsoId = '';
  financialYear = '';

  readonly dialog = signal<Dialog | null>(null);
  readonly dialogError = signal('');
  reason = '';
  lineForm: { districtId: string; sectorIds: string[]; target: number | null; range: string; grade: string } = {
    districtId: '',
    sectorIds: [],
    target: null,
    range: '',
    grade: ''
  };
  lookupKey = '';
  readonly candidate = signal<SanctionCandidate | null>(null);
  readonly lookupError = signal('');

  readonly otp = signal<'sign' | 'publish' | null>(null);
  readonly otpError = signal('');

  readonly companyColumns: TableColumn<SanctionCompany>[] = [
    { key: 'applicationNo', label: 'Application No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'agencyName', label: 'Agency', cellClass: 'min-w-[180px]' },
    { key: 'grade', label: 'Grade', align: 'center' },
    { key: 'state', label: 'State', type: 'custom', align: 'center' },
    { key: 'target', label: 'Target', type: 'custom', align: 'right' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];
  readonly lineColumns: TableColumn<SanctionLine>[] = [
    { key: 'agencyName', label: 'Agency', cellClass: 'min-w-[180px]' },
    { key: 'grade', label: 'Grade', align: 'center' },
    { key: 'districtName', label: 'District' },
    { key: 'sectors', label: 'Sector(s)', type: 'custom', cellClass: 'min-w-[160px]' },
    { key: 'target', label: 'Target', type: 'custom', align: 'right' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];
  readonly exclusionColumns: TableColumn<Record<string, unknown>>[] = [
    { key: 'applicationNo', label: 'Application No.', cellClass: 'tabular-nums' },
    { key: 'agencyName', label: 'Agency' },
    { key: 'reason', label: 'Reason' },
    { key: 'by', label: 'By' },
    { key: 'at', label: 'On', type: 'custom', align: 'center' }
  ];

  readonly signerOptions = computed(() => this.signers().map(s => ({ value: s.ssoId, label: `${s.name} (${s.ssoId})` })));
  readonly fyOptions = computed(() => {
    const years = new Set(this.options()?.financialYears ?? []);
    const current = this.order()?.financialYear;
    if (current) years.add(current);
    return [...years].map(y => ({ value: y, label: y }));
  });
  readonly districtOptions = computed(() => (this.options()?.districts ?? []).map(d => ({ value: String(d.id), label: d.name })));
  readonly sectorOptions = computed(() => (this.options()?.sectors ?? []).map(s => ({ value: String(s.id), label: s.name })));
  readonly gradeOptions = computed(() =>
    (this.options()?.grades ?? []).map(g => ({ value: g.grade, label: g.range ? ` (${g.range})` : g.grade }))
  );

  readonly dialogTitle = computed(() => {
    const d = this.dialog();
    if (!d) return '';
    if (d.kind === 'line') return d.line ? `Edit Row: ${d.line.agencyName}` : `Add Row: ${d.company?.agencyName ?? ''}`;
    if (d.kind === 'exclude') return `Leave Out ${d.company.agencyName}`;
    if (d.kind === 'cancel') return 'Cancel Sanction Order';
    return 'Discard Draft';
  });

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.loading.set(false);
      this.loadError.set('Open the order from Sanction Orders.');
      return;
    }
    this.load(id, true);
  }

  can(action: string): boolean {
    return canDo(this.order(), action);
  }

  link(actions: SanctionCompany['actions'], name: string): boolean {
    return linkOf(actions, name) !== null;
  }

  num(value: number): string {
    return formatNumber(value);
  }

  badge(status: string) {
    return SANCTION_STATUS_BADGE[status] ?? 'neutral';
  }

  sectorNames(line: SanctionLine): string {
    return line.sectors.map(s => s.name).join(', ') || '-';
  }

  back(): void {
    void this.router.navigate(['/admin/sanction-orders']);
  }

  /** The order's text on the letter itself (Draft Sanction Order editor). */
  editDraft(): void {
    const o = this.order();
    if (o) void this.router.navigate(['/admin/sanction-orders', o.id, 'draft']);
  }

  private load(id: number, first = false): void {
    this.loading.set(true);
    const extras$ = first
      ? forkJoin({
          schema: this.service.contentForm().pipe(catchError(() => of(null))),
          options: this.service.options(id).pipe(catchError(() => of(null))),
          signers: this.service.signers(id).pipe(catchError(() => of([])))
        })
      : of(null);
    forkJoin({ order: this.service.get(id), extras: extras$ })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ order, extras }) => {
          if (extras) {
            this.contentSchema.set(extras.schema ?? { title: 'Order Text', fields: [] });
            this.options.set(extras.options);
            this.signers.set(extras.signers);
          }
          this.apply(order);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The sanction order could not be loaded.');
        }
      });
  }

  /** Shows the backend's latest copy of the order (its actions and stamp come with it). */
  private apply(order: SanctionDetail): void {
    this.order.set(order);
    this.content = { ...(order.content ?? {}) };
    this.signerSsoId = order.signer?.ssoId ?? '';
    this.financialYear = order.financialYear ?? '';
  }

  /** Runs a write; its answer is the updated order. 409 (changed meanwhile) reloads it. */
  run(call$: Observable<SanctionDetail>, message: string, done?: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.busy.set(false);
        if (order && typeof order === 'object' && 'id' in order) this.apply(order);
        else this.load(this.order()!.id);
        this.notifications.success(message);
        done?.();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        const msg = err instanceof ApiError ? err.message : 'The change could not be saved.';
        if (this.dialog()) this.dialogError.set(msg);
        if (this.otp()) this.otpError.set(msg);
        if (err instanceof ApiError && err.status === 409) this.load(this.order()!.id);
      }
    });
  }

  saveContent(): void {
    const o = this.order();
    if (!o) return;
    this.run(
      this.service.saveContent(o, { content: this.content, signerSsoId: this.signerSsoId || '', financialYear: this.financialYear || null }),
      'Order text saved.'
    );
  }

  viewDraft(): void {
    const o = this.order();
    if (o) this.service.draftPdf(o.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  viewSigned(): void {
    const o = this.order();
    if (o) this.service.signedPdf(o.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  openLine(company: SanctionCompany | null, line: SanctionLine | null): void {
    const o = this.order();
    if (!o) return;
    const lineFor = line ?? o.lines.find(l => l.applicationId === company?.applicationId) ?? null;
    this.lineForm = {
      districtId: line?.districtId ? String(line.districtId) : '',
      sectorIds: (line?.sectors ?? []).map(s => String(s.id)),
      target: line?.target ?? null,
      range: lineFor?.gradeRange ?? '',
      grade: lineFor?.grade ?? company?.grade ?? ''
    };
    this.dialogError.set('');
    this.dialog.set({ kind: 'line', company, line });
  }

  /** A new grade shows its range; the backend moves a default target to the new grade's default. */
  setGrade(grade: string): void {
    const g = (this.options()?.grades ?? []).find(x => x.grade === grade);
    this.lineForm = { ...this.lineForm, grade: grade ?? '', range: g?.range ?? '' };
  }

  lookup(): void {
    const o = this.order();
    const key = this.lookupKey.trim();
    if (!o || !key) return;
    this.lookupError.set('');
    this.candidate.set(null);
    this.service
      .lookup(o.id, key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: c => this.candidate.set(c),
        error: (err: unknown) => this.lookupError.set(err instanceof ApiError ? err.message : 'No applicant was found.')
      });
  }

  /** A row for the applicant found (empanelled or not): filled like at open, then what the dialog gives. */
  addCandidate(c: SanctionCandidate): void {
    const company = { applicationId: c.applicationId, applicationNo: c.applicationNo, agencyName: c.agencyName, grade: c.grade, state: c.state } as SanctionCompany;
    this.openLine(company, null);
  }

  openReason(d: Dialog): void {
    this.reason = '';
    this.dialogError.set('');
    this.dialog.set(d);
  }

  closeDialog(): void {
    if (!this.busy()) this.dialog.set(null);
  }

  submitDialog(): void {
    const o = this.order();
    const d = this.dialog();
    if (!o || !d) return;
    const close = () => this.dialog.set(null);
    if (d.kind === 'line') {
      const applicationId = d.line?.applicationId ?? d.company?.applicationId;
      if (!applicationId) return;
      if (!this.lineForm.districtId || this.lineForm.sectorIds.length === 0 || this.lineForm.target === null) {
        this.dialogError.set('Choose the district, at least one sector and the target.');
        return;
      }
      const body = {
        applicationId,
        districtId: Number(this.lineForm.districtId),
        sectorIds: this.lineForm.sectorIds.map(Number),
        target: Number(this.lineForm.target),
        grade: this.lineForm.grade ?? ''
      };
      this.run(this.service.saveLine(o, body, d.line?.id), 'Row saved.', () => {
        close();
        this.candidate.set(null);
        this.lookupKey = '';
      });
      return;
    }
    if (d.kind === 'discard') {
      this.run(this.service.discard(o), 'Draft discarded.', () => {
        close();
        this.back();
      });
      return;
    }
    if (!this.reason.trim()) {
      this.dialogError.set('Enter the reason.');
      return;
    }
    if (d.kind === 'exclude') this.run(this.service.exclude(o, d.company.applicationId, this.reason.trim()), 'Agency left out.', close);
    else this.run(this.service.cancel(o, this.reason.trim()), 'Order cancelled.', close);
  }

  confirmOtp(code: string): void {
    const o = this.order();
    const step = this.otp();
    if (!o || !step) return;
    this.otpError.set('');
    const call$ = step === 'sign' ? this.service.esign(o, code) : this.service.publish(o, code);
    this.run(call$, step === 'sign' ? 'Order e-signed.' : 'Order released to the agencies.', () => this.otp.set(null));
  }
}
