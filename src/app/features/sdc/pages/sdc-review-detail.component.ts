import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  DropdownItem,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent,
  SwitchComponent, DateInputComponent } from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { ApiLink, OrderApi, itemsOf, linkOf, openBlob, unwrap } from '../../orders/order-api';
import { SDC_STATUS_BADGE, SdcDetail, SdcFile, SdcOfficer, statusLabel } from '../api/sdc-api.models';
import { SdcAnswersViewComponent } from '../parts/sdc-answers-view.component';
import { SdcIpaBlockComponent } from '../parts/sdc-ipa-block.component';
import { SdcTimelineComponent } from '../parts/sdc-timeline.component';

type Decision = 'approve' | 'return' | 'reject';

const DECISION_TEXT: Record<Decision, { title: string; description: string; button: string; done: string }> = {
  approve: { title: 'Approve SDC', description: 'The SDC is approved on its inspection report.', button: 'Approve', done: 'SDC approved.' },
  return: {
    title: 'Return to Company',
    description: 'The company corrects the SDC and submits it again. The remark is shown to the company.',
    button: 'Return',
    done: 'SDC returned to the company.'
  },
  reject: {
    title: 'Reject SDC',
    description: 'The SDC is rejected and its slot is free for a new registration. The remark is shown to the company.',
    button: 'Reject',
    done: 'SDC rejected.'
  }
};

/**
 * One SDC for the department (`/sdc/:id`, GET /api/sdc/{id}): the IPA slot, the company's last submit, every
 * inspection round with its report, remarks and the timeline. Assign / reassign the field officer, approve, return,
 * reject and remark appear only when the SDC's `actions` offer them (they follow the caller's permissions and the status).
 */
@Component({
  selector: 'app-sdc-review-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DateInputComponent, 
    DatePipe,
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    DropdownComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    SdcAnswersViewComponent,
    SdcIpaBlockComponent,
    SdcTimelineComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    SwitchComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="detail() ? (detail()!.sdcCode || 'SDC') + ' · ' + detail()!.ipa.agencyName : 'SDC'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'SDC Approvals', url: '/sdc' }, { label: detail()?.ipa?.eoiRefNo || 'SDC' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to the EOI's SDCs"
      >
        @if (detail()) {
          @if (has('remark')) {
            <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="openRemark()">Add Remark</button>
          }
          @if (has('assign')) {
            <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="openAssign('assign')">Assign Inspection</button>
          }
          @if (has('reassign')) {
            <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="openAssign('reassign')">Reassign Inspection</button>
          }
          @if (has('reject')) {
            <button appButton variant="danger" size="sm" type="button" [disabled]="busy()" (click)="openDecision('reject')">Reject</button>
          }
          @if (has('return')) {
            <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="openDecision('return')">Return to Company</button>
          }
          @if (has('approve')) {
            <button appButton size="sm" type="button" [disabled]="busy()" (click)="openDecision('approve')">Approve</button>
          }
        }
      </app-page-header>

      @if (loading() && !detail()) {
        <app-skeleton shape="detail" [sections]="4" label="Loading the SDC" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (detail(); as d) {
        <div class="space-y-5">
          <app-section-card title="SDC">
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
              <app-detail-field label="Status">
                <app-status-badge [variant]="badge(d.status)">{{ label(d.status) }}</app-status-badge>
              </app-detail-field>
              <app-detail-field label="SDC Code" [value]="d.sdcCode || '-'" />
              <app-detail-field label="Last Submit" [value]="d.submitted ? ((d.submitted.submittedAt | date: 'dd/MM/yyyy hh:mm a') || '-') : '-'" />
              <app-detail-field label="Submits" [value]="'' + d.history.length" />
              @if (d.decisionAt) {
                <app-detail-field label="Decision" [value]="(d.decisionByName || '') + ' · ' + (d.decisionAt | date: 'dd/MM/yyyy')" />
              }
            </div>
            @if (d.decisionRemark) {
              <p class="mt-3 text-[13px] text-slate-700 whitespace-pre-line"><strong>Decision remark:</strong> {{ d.decisionRemark }}</p>
            }
          </app-section-card>

          <app-sdc-ipa-block [ipa]="d.ipa" />

          @for (r of rounds(); track r.id) {
            <app-section-card [title]="'Inspection Round ' + r.round">
              <div class="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
                <app-detail-field label="Status">
                  <app-status-badge [variant]="badge(r.status)">{{ label(r.status) }}</app-status-badge>
                </app-detail-field>
                <app-detail-field label="Field Officer" [value]="r.officerName + ' (' + r.officerSsoId + ')'" />
                <app-detail-field label="Assigned" [value]="r.assignedByName + ' · ' + (r.assignedAt | date: 'dd/MM/yyyy')" />
                <app-detail-field label="Due Date" [value]="((r.dueDate | date: 'dd/MM/yyyy') || '-') + (r.overdue ? ' (overdue)' : '')" />
                @if (r.submittedAt) {
                  <app-detail-field label="Report Submitted" [value]="(r.submittedAt | date: 'dd/MM/yyyy hh:mm a') || '-'" />
                }
                @if (r.visitDate) {
                  <app-detail-field label="Visit Date" [value]="(r.visitDate | date: 'dd/MM/yyyy') || '-'" />
                }
                @if (r.recommendation) {
                  <app-detail-field label="Recommendation" [value]="r.recommendation" />
                }
                @if (r.geoMatched !== null && r.geoMatched !== undefined) {
                  <app-detail-field label="GPS Check">
                    <app-status-badge [variant]="r.geoMatched ? 'success' : 'danger'">
                      {{ r.geoMatched ? 'Matched' : 'Not matched' }}{{ r.geoDistanceMeters !== null && r.geoDistanceMeters !== undefined ? ' · ' + round(r.geoDistanceMeters) + ' m' : '' }}
                    </app-status-badge>
                  </app-detail-field>
                }
              </div>
              @if (r.instructions) {
                <p class="mt-3 text-[13px] text-slate-700"><strong>Instructions:</strong> {{ r.instructions }}</p>
              }
              @if (r.endReason) {
                <p class="mt-2 text-[13px] text-slate-500"><strong>Ended:</strong> {{ r.endReason }}</p>
              }
              @if (r.report) {
                <div class="mt-4 border-t border-slate-200 pt-4">
                  <app-sdc-answers-view [answers]="r.report" (viewFile)="viewFile($event)" />
                </div>
              }
            </app-section-card>
          }

          @if (d.submitted; as s) {
            <app-section-card [title]="'Company Submission ' + s.submitNo + ' · ' + ((s.submittedAt | date: 'dd/MM/yyyy') || '')">
              <app-sdc-answers-view [answers]="s.answers" (viewFile)="viewFile($event)" />
            </app-section-card>
          }

          <app-sdc-timeline [remarks]="d.remarks" [timeline]="d.timeline" [showInternal]="true" />
        </div>
      }
    </app-page-shell>

    <!-- Approve / return / reject -->
    <app-action-modal
      [isOpen]="decision() !== null"
      [title]="decisionText()?.title ?? ''"
      [description]="decisionText()?.description ?? ''"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      [primaryLabel]="decisionText()?.button ?? 'Confirm'"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="decide()"
      (secondaryAction)="decision.set(null)"
      (close)="decision.set(null)"
    >
      <div class="mt-4 space-y-2 text-left text-[13px]">
        <label class="block font-semibold text-slate-700" for="sdc-decision-remark">Remark{{ decision() === 'approve' ? '' : '*' }}</label>
        <textarea appInput id="sdc-decision-remark" rows="3" class="w-full" maxlength="2000" [(ngModel)]="remark"></textarea>
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>

    <!-- Assign / reassign the field officer -->
    <app-action-modal
      [isOpen]="assigning() !== null"
      [title]="assigning() === 'reassign' ? 'Reassign Inspection' : 'Assign Inspection'"
      description="The field officer gets the SDC to inspect by the due date."
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      [primaryLabel]="assigning() === 'reassign' ? 'Reassign' : 'Assign'"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="assign()"
      (secondaryAction)="assigning.set(null)"
      (close)="assigning.set(null)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="sdc-officer">Field Officer*</label>
          <app-dropdown inputId="sdc-officer" size="sm" [options]="officerOptions()" [(value)]="officerSsoId" [searchable]="true"
            [placeholder]="officersLoading() ? 'Loading officers...' : 'Select the officer'" />
          @if (!officersLoading() && officerOptions().length === 0) {
            <p class="mt-1 text-[11px] text-amber-700">No user has a role with the SdcInspect permission yet.</p>
          }
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="sdc-due">Due Date*</label>
          <app-date-input inputId="sdc-due" class="w-full" [min]="today" [(ngModel)]="dueDate" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="sdc-instructions">Instructions</label>
          <textarea appInput id="sdc-instructions" rows="2" class="w-full" maxlength="1000" [(ngModel)]="instructions"></textarea>
        </div>
        @if (assigning() === 'reassign') {
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="sdc-reason">Reason*</label>
            <textarea appInput id="sdc-reason" rows="2" class="w-full" maxlength="1000" [(ngModel)]="reason"></textarea>
          </div>
        }
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>

    <!-- Remark -->
    <app-action-modal
      [isOpen]="remarking()"
      title="Add Remark"
      description="An internal remark is seen by the department only."
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Add Remark"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="addRemark()"
      (secondaryAction)="remarking.set(false)"
      (close)="remarking.set(false)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="sdc-remark">Remark*</label>
          <textarea appInput id="sdc-remark" rows="3" class="w-full" maxlength="2000" [(ngModel)]="remark"></textarea>
        </div>
        <div class="flex items-center gap-3">
          <app-switch color="navy" [checked]="internal" label="Only for the department" (toggled)="internal = $event" />
          <span class="text-slate-700">Only for the department</span>
        </div>
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>
  `
})
export class SdcReviewDetailComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly detail = signal<SdcDetail | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly dialogError = signal('');

  readonly decision = signal<Decision | null>(null);
  readonly decisionText = computed(() => {
    const d = this.decision();
    return d ? DECISION_TEXT[d] : null;
  });
  readonly assigning = signal<'assign' | 'reassign' | null>(null);
  readonly remarking = signal(false);
  readonly officers = signal<SdcOfficer[]>([]);
  readonly officersLoading = signal(false);
  readonly officerOptions = computed<DropdownItem[]>(() =>
    this.officers().map(o => ({
      value: o.ssoId,
      label: `${o.name} (${o.ssoId})${o.designation ? ' · ' + o.designation : ''} · ${o.openRounds} open${o.earlierRounds.length ? ' · inspected before' : ''}`
    }))
  );
  /** Newest round first. */
  readonly rounds = computed(() => [...(this.detail()?.rounds ?? [])].sort((a, b) => b.round - a.round));

  remark = '';
  internal = true;
  officerSsoId = '';
  dueDate = '';
  instructions = '';
  reason = '';
  readonly today = new Date().toISOString().slice(0, 10);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  has(action: string): boolean {
    return linkOf(this.detail()?.actions, action) !== null;
  }

  badge(status: string) {
    return SDC_STATUS_BADGE[status] ?? 'neutral';
  }

  label(status: string): string {
    return statusLabel(status);
  }

  round(v: number): number {
    return Math.round(v);
  }

  back(): void {
    const ref = this.detail()?.ipa.eoiRefNo;
    void this.router.navigate(['/sdc'], { queryParams: ref ? { eoiRefNo: ref } : {} });
  }

  private load(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.loading.set(true);
    this.loadError.set('');
    this.api
      .call<unknown>(API_ENDPOINTS.SDC_REVIEW.GET, { id })
      .pipe(map(r => unwrap<SdcDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.detail.set(d);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The SDC could not be loaded.');
        }
      });
  }

  /** Sends one action; on success shows the SDC the backend returns (or reloads it). */
  private send(link: ApiLink | null, body: unknown, done: string, close: () => void): void {
    if (!link || this.busy()) return;
    this.busy.set(true);
    this.dialogError.set('');
    this.api
      .follow<unknown>(link, body)
      .pipe(map(r => unwrap<SdcDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.busy.set(false);
          close();
          this.notifications.success(done);
          if (d && typeof d === 'object' && 'actions' in d && 'ipa' in d) this.detail.set(d);
          else this.load();
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The action could not be completed.');
        }
      });
  }

  openDecision(d: Decision): void {
    this.remark = '';
    this.dialogError.set('');
    this.decision.set(d);
  }

  decide(): void {
    const d = this.decision();
    if (!d) return;
    if (d !== 'approve' && !this.remark.trim()) {
      this.dialogError.set('Enter the remark. The company sees it.');
      return;
    }
    this.send(linkOf(this.detail()?.actions, d), { remark: this.remark.trim() || null }, DECISION_TEXT[d].done, () => this.decision.set(null));
  }

  openAssign(kind: 'assign' | 'reassign'): void {
    this.officerSsoId = '';
    this.dueDate = '';
    this.instructions = '';
    this.reason = '';
    this.dialogError.set('');
    this.assigning.set(kind);
    const link = linkOf(this.detail()?.actions, 'officers');
    if (!link) return;
    this.officersLoading.set(true);
    this.api
      .follow<unknown>(link)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r => {
          this.officers.set(itemsOf<SdcOfficer>(r));
          this.officersLoading.set(false);
        },
        error: () => {
          this.officers.set([]);
          this.officersLoading.set(false);
        }
      });
  }

  assign(): void {
    const kind = this.assigning();
    if (!kind) return;
    if (!this.officerSsoId) return this.dialogError.set('Choose the field officer.');
    if (!this.dueDate) return this.dialogError.set('Choose the due date.');
    if (kind === 'reassign' && !this.reason.trim()) return this.dialogError.set('Enter the reason for reassigning.');
    this.send(
      linkOf(this.detail()?.actions, kind),
      { officerSsoId: this.officerSsoId, dueDate: this.dueDate, instructions: this.instructions.trim() || null, reason: this.reason.trim() || null },
      kind === 'reassign' ? 'Inspection reassigned.' : 'Inspection assigned.',
      () => this.assigning.set(null)
    );
  }

  openRemark(): void {
    this.remark = '';
    this.internal = true;
    this.dialogError.set('');
    this.remarking.set(true);
  }

  addRemark(): void {
    if (!this.remark.trim()) return this.dialogError.set('Enter the remark.');
    this.send(linkOf(this.detail()?.actions, 'remark'), { text: this.remark.trim(), internal: this.internal }, 'Remark added.', () => this.remarking.set(false));
  }

  viewFile(file: SdcFile): void {
    this.api.file(file.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }
}
