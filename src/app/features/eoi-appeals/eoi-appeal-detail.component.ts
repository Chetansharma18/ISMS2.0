import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  EmptyStateComponent,
  IconComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  StatusBadgeComponent
} from '../../shared';
import { NotificationService } from '../../core/services/notification.service';
import { errorText, formatBytes } from '../eoi/components/scheme-form/eoi-apply.util';
import type { AuthorityAppeal, AuthorityAppealDocument } from './eoi-appeals.model';
import { EoiAppealsService } from './eoi-appeals.service';
import {
  MAX_AUTHORITY_REMARK,
  appealStatusText,
  appealStatusVariant,
  authorityRemarkError,
  nextStepText,
  resultText
} from './eoi-appeals.util';

type Decision = 'accept' | 'reject';

/**
 * One appeal for the Appeal Authority (/admin/eoi-appeals/:id): the applicant, the published result, the appeal
 * reason and documents, and the later stages (response window, response, re-decision). While the appeal is
 * Submitted the authority accepts it (remark optional) or rejects it (remark required).
 */
@Component({
  selector: 'app-eoi-appeal-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NgTemplateOutlet,
    PageShellComponent,
    PageHeaderComponent,
    SectionCardComponent,
    StatusBadgeComponent,
    ButtonComponent,
    IconComponent,
    InputDirective,
    ActionModalComponent,
    EmptyStateComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        title="EOI Appeal Details"
        [subtitle]="appeal() ? appeal()!.applicationNo + ' · ' + (appeal()!.organisationName || '') : 'Appeal against a published EOI result'"
        [showBack]="true"
        backTitle="Back to EOI Appeals"
        (back)="goBack()"
      >
        @if (appeal()?.canAuthorityDecide) {
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="openDecision('reject')">
            <app-icon name="close" size="sm" />
            <span>Reject Appeal</span>
          </button>
          <button appButton size="sm" type="button" [disabled]="busy()" (click)="openDecision('accept')">
            <app-icon name="check" size="sm" />
            <span>Accept Appeal</span>
          </button>
        }
      </app-page-header>

      @if (loading()) {
        <app-section-card>
          <p class="m-0 text-sm text-slate-500">Loading appeal...</p>
        </app-section-card>
      } @else if (!appeal()) {
        <app-empty-state title="Appeal not found" [description]="loadError() || 'This appeal could not be loaded.'" />
      } @else {
        @let a = appeal()!;

        <!-- Status and next step -->
        <app-section-card>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-3 flex-wrap">
              <app-status-badge [variant]="statusVariant(a.status)">{{ statusText(a.status) }}</app-status-badge>
              <span class="text-[13px] text-slate-600">{{ nextStep(a.status) }}</span>
            </div>
            <span class="text-xs text-slate-500 whitespace-nowrap">Submitted {{ a.submittedAt | date: 'dd MMM yyyy, hh:mm a' }}</span>
          </div>
        </app-section-card>

        <!-- Applicant and EOI -->
        <app-section-card title="Applicant & EOI">
          <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 m-0 text-[13px]">
            @for (f of applicantFields(); track f.label) {
              <div class="min-w-0">
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{{ f.label }}</dt>
                <dd class="m-0 mt-1 font-medium text-slate-900 break-words tabular-nums">{{ f.value || '-' }}</dd>
              </div>
            }
          </dl>
        </app-section-card>

        <!-- Published result being appealed -->
        <app-section-card title="Published Result Under Appeal">
          <div class="space-y-3 text-[13px]">
            <div class="flex items-center gap-2">
              <span class="text-slate-500">Result:</span>
              <app-status-badge [variant]="a.resultAtAppeal === 'Approved' ? 'success' : 'danger'">
                {{ result(a.resultAtAppeal, a.gradeAtAppeal) }}
              </app-status-badge>
            </div>
            <div>
              <div class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Committee Remarks</div>
              <p class="m-0 mt-1 text-slate-800 leading-relaxed whitespace-pre-line">{{ a.remarksAtAppeal || '-' }}</p>
            </div>
          </div>
        </app-section-card>

        <!-- Appeal reason and documents -->
        <app-section-card title="Applicant's Appeal" [subtitle]="'Round ' + a.round">
          <div class="space-y-4 text-[13px]">
            <div>
              <div class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Reason</div>
              <p class="m-0 mt-1 text-slate-800 leading-relaxed whitespace-pre-line">{{ a.reason }}</p>
            </div>
            <ng-container *ngTemplateOutlet="docList; context: { $implicit: appealDocs(), empty: 'No documents were attached to the appeal.' }" />
          </div>
        </app-section-card>

        <!-- Appeal Authority decision -->
        @if (a.authorityAt) {
          <app-section-card title="Appeal Authority Decision">
            <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-3 m-0 text-[13px]">
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Decision</dt>
                <dd class="m-0 mt-1 font-medium text-slate-900">{{ a.status === 'Rejected' ? 'Rejected' : 'Accepted' }}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Decided By</dt>
                <dd class="m-0 mt-1 font-medium text-slate-900">{{ a.authorityBy || '-' }}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Decided On</dt>
                <dd class="m-0 mt-1 font-medium text-slate-900">{{ a.authorityAt | date: 'dd MMM yyyy, hh:mm a' }}</dd>
              </div>
              <div class="sm:col-span-3">
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Remark</dt>
                <dd class="m-0 mt-1 text-slate-800 whitespace-pre-line">{{ a.authorityRemark || '-' }}</dd>
              </div>
            </dl>
          </app-section-card>
        }

        <!-- Response window and the applicant's response (after acceptance) -->
        @if (a.windowStart || a.responseSubmittedAt) {
          <app-section-card title="Response Window & Applicant Response">
            <div class="space-y-4 text-[13px]">
              <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-3 m-0">
                <div>
                  <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Window</dt>
                  <dd class="m-0 mt-1 font-medium text-slate-900">
                    {{ a.windowStart | date: 'dd MMM yyyy' }} – {{ a.windowEnd | date: 'dd MMM yyyy' }}
                    @if (a.windowExtended) { <span class="text-xs text-slate-500">(extended)</span> }
                  </dd>
                </div>
                <div class="sm:col-span-2">
                  <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Requested Documents</dt>
                  <dd class="m-0 mt-1 font-medium text-slate-900">{{ a.requestedDocuments.length ? a.requestedDocuments.join(', ') : '-' }}</dd>
                </div>
                @if (a.windowComment) {
                  <div class="sm:col-span-3">
                    <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Committee Comment</dt>
                    <dd class="m-0 mt-1 text-slate-800 whitespace-pre-line">{{ a.windowComment }}</dd>
                  </div>
                }
              </dl>
              @if (a.responseSubmittedAt) {
                <div>
                  <div class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Applicant Response ({{ a.responseSubmittedAt | date: 'dd MMM yyyy, hh:mm a' }})
                  </div>
                  <p class="m-0 mt-1 text-slate-800 leading-relaxed whitespace-pre-line">{{ a.responseText || '-' }}</p>
                </div>
              }
              @if (responseDocs().length) {
                <ng-container *ngTemplateOutlet="docList; context: { $implicit: responseDocs(), empty: '' }" />
              }
            </div>
          </app-section-card>
        }

        <!-- Committee re-decision -->
        @if (a.redecidedAt) {
          <app-section-card title="Committee Re-decision">
            <dl class="grid gap-x-6 gap-y-4 sm:grid-cols-3 m-0 text-[13px]">
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">New Result</dt>
                <dd class="m-0 mt-1 font-medium text-slate-900">{{ result(a.redecidedStatus, a.redecidedGrade) }}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Outcome</dt>
                <dd class="m-0 mt-1 font-medium text-slate-900">{{ a.outcome || '-' }}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Re-decided On</dt>
                <dd class="m-0 mt-1 font-medium text-slate-900">{{ a.redecidedAt | date: 'dd MMM yyyy, hh:mm a' }}</dd>
              </div>
              <div class="sm:col-span-3">
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Remark</dt>
                <dd class="m-0 mt-1 text-slate-800 whitespace-pre-line">{{ a.redecidedRemark || '-' }}</dd>
              </div>
            </dl>
          </app-section-card>
        }
      }
    </app-page-shell>

    <!-- Document list (appeal or response stage) -->
    <ng-template #docList let-docs let-empty="empty">
      <div>
        <div class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">Documents ({{ docs.length }})</div>
        @if (docs.length === 0) {
          <p class="m-0 text-slate-500">{{ empty }}</p>
        } @else {
          <div class="grid gap-2.5 sm:grid-cols-2">
            @for (d of docs; track d.id) {
              <div class="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#E4E7F1] bg-white">
                <div class="flex items-center gap-2.5 min-w-0">
                  <app-icon name="document" size="md" class="text-[#D6246E] shrink-0" />
                  <div class="min-w-0">
                    <span class="block text-[13px] font-medium text-slate-900 truncate" [title]="d.title || d.fileName">{{ d.title || d.fileName }}</span>
                    <span class="block text-[11px] text-slate-500 truncate">{{ d.fileName }} · {{ size(d.sizeBytes) }}</span>
                  </div>
                </div>
                <button
                  appButton
                  variant="ghost"
                  size="sm"
                  iconOnly
                  tone="blue"
                  type="button"
                  (click)="viewDocument(d)"
                  title="View document"
                  aria-label="View document"
                >
                  <app-icon name="eye" size="sm" />
                </button>
              </div>
            }
          </div>
        }
      </div>
    </ng-template>

    <!-- Accept / Reject confirmation with remark -->
    <app-action-modal
      [isOpen]="decision() !== null"
      [title]="decision() === 'reject' ? 'Reject Appeal' : 'Accept Appeal'"
      [description]="decision() === 'reject'
        ? 'The published result will stand. A remark is required.'
        : 'The committee approver will then set a response window for the applicant. A remark is optional.'"
      [primaryLabel]="decision() === 'reject' ? 'Reject Appeal' : 'Accept Appeal'"
      [primaryVariant]="decision() === 'reject' ? 'danger' : 'primary'"
      secondaryLabel="Cancel"
      [disablePrimary]="busy()"
      maxWidthClass="max-w-[520px]"
      (primaryAction)="confirmDecision()"
      (secondaryAction)="closeDecision()"
      (close)="closeDecision()"
    >
      <div class="mt-4 space-y-1.5">
        <label class="form-label" for="appealAuthorityRemark">
          Remark @if (decision() === 'reject') { <span class="text-rose-600">*</span> }
        </label>
        <textarea
          appInput
          id="appealAuthorityRemark"
          rows="4"
          [maxLength]="maxRemark"
          [invalid]="!!remarkError()"
          [value]="remark()"
          (input)="onRemarkInput($any($event.target).value)"
          placeholder="Enter your remark"
        ></textarea>
        <div class="flex justify-between gap-3">
          <span class="form-error-text">{{ remarkError() }}</span>
          <span class="form-hint-text tabular-nums">{{ remark().length }}/{{ maxRemark }}</span>
        </div>
      </div>
    </app-action-modal>
  `
})
export class EoiAppealDetailComponent {
  private readonly api = inject(EoiAppealsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly appeal = signal<AuthorityAppeal | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly decision = signal<Decision | null>(null);
  protected readonly remark = signal('');
  protected readonly remarkError = signal('');

  protected readonly maxRemark = MAX_AUTHORITY_REMARK;
  protected readonly statusText = appealStatusText;
  protected readonly statusVariant = appealStatusVariant;
  protected readonly nextStep = nextStepText;
  protected readonly result = resultText;
  protected readonly size = formatBytes;

  protected readonly appealDocs = computed(() => (this.appeal()?.documents ?? []).filter(d => d.stage === 'Appeal'));
  protected readonly responseDocs = computed(() => (this.appeal()?.documents ?? []).filter(d => d.stage !== 'Appeal'));

  protected readonly applicantFields = computed(() => {
    const a = this.appeal();
    if (!a) return [];
    return [
      { label: 'Organisation Name', value: a.organisationName },
      { label: 'Application No.', value: a.applicationNo },
      { label: 'Application ID', value: String(a.applicationId) },
      { label: 'EOI Ref No.', value: a.refNo },
      { label: 'Scheme Name', value: a.schemeName },
      { label: 'Appeal ID', value: String(a.id) }
    ];
  });

  private readonly id = Number(this.route.snapshot.paramMap.get('id'));

  constructor() {
    this.load();
  }

  protected goBack(): void {
    this.router.navigate(['/admin/eoi-appeals']);
  }

  protected openDecision(decision: Decision): void {
    this.remark.set('');
    this.remarkError.set('');
    this.decision.set(decision);
  }

  protected closeDecision(): void {
    if (!this.busy()) this.decision.set(null);
  }

  protected onRemarkInput(value: string): void {
    this.remark.set(value);
    if (this.remarkError()) this.remarkError.set('');
  }

  protected confirmDecision(): void {
    const decision = this.decision();
    const a = this.appeal();
    if (!decision || !a) return;
    const error = authorityRemarkError(decision, this.remark());
    if (error) {
      this.remarkError.set(error);
      return;
    }
    const remark = this.remark().trim();
    const call$ = decision === 'accept' ? this.api.accept(a.id, remark) : this.api.reject(a.id, remark);
    this.busy.set(true);
    call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.busy.set(false);
        this.appeal.set(updated);
        this.decision.set(null);
        this.notifications.success(decision === 'accept' ? 'Appeal accepted.' : 'Appeal rejected.');
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.remarkError.set(errorText(e, 'The decision could not be saved. Please try again.'));
      }
    });
  }

  protected viewDocument(doc: AuthorityAppealDocument): void {
    const a = this.appeal();
    if (a) this.openBlob(this.api.document(a.id, doc.id));
  }

  private load(): void {
    if (!Number.isFinite(this.id) || this.id <= 0) {
      this.loading.set(false);
      this.loadError.set('The appeal link is not valid.');
      return;
    }
    this.api
      .get(this.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: a => {
          this.appeal.set(a);
          this.loading.set(false);
        },
        error: (e: unknown) => {
          this.loading.set(false);
          this.loadError.set(errorText(e, 'This appeal could not be loaded.'));
        }
      });
  }

  private openBlob(blob$: Observable<Blob>): void {
    blob$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (e: unknown) => this.notifications.error(errorText(e, 'The document could not be opened.'))
    });
  }
}
