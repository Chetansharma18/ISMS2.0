import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  DropdownItem,
  IconComponent,
  InputDirective,
  StatusBadgeComponent,
  SubPageComponent,
  SwitchComponent
} from '../../shared';
import { API_ENDPOINTS, EndpointDef } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApi, itemsOf, openBlob, unwrap } from '../orders/order-api';
import { GrievanceDetail, GrievanceOfficer, GrievanceOptions, GrievanceStep, fileSizeLabel, grievanceStatusVariant } from './grievance.models';

interface StepConfig {
  title: string;
  label: string;
  endpoint: EndpointDef;
  /** The comment is required (the backend checks the same). */
  needsComment: boolean;
  hint: string;
  success: string;
}

/**
 * One grievance: its details, the attachment, the history and the steps the caller may take (`actions` from the
 * backend). Used by the raiser's page (/grievance) and the desk (/admin/grievance). Emits the ticket after each step.
 */
@Component({
  selector: 'app-grievance-detail',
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
    StatusBadgeComponent,
    SubPageComponent,
    SwitchComponent
  ],
  template: `
    @let t = ticket();
    <app-sub-page [title]="t.ticketNo" [subtitle]="t.title" [backLabel]="backLabel()" [tabularTitle]="true" (back)="back.emit()">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
        <app-detail-field label="Status">
          <app-status-badge [variant]="statusVariant(t.status)">{{ t.statusLabel }}</app-status-badge>
        </app-detail-field>
        <app-detail-field label="Issue Type" [value]="t.issueType" />
        <app-detail-field label="Scheme" [value]="t.schemeName || 'General'" />
        <app-detail-field label="Raised On" [value]="t.createdAt | date: 'dd/MM/yyyy hh:mm a'" />
        @if (desk()) {
          <app-detail-field label="Raised By" [value]="t.raisedByName + (t.raisedBySsoId ? ' (' + t.raisedBySsoId + ')' : '')" />
          <app-detail-field label="Priority" [value]="t.priority || '-'" />
        }
        <app-detail-field label="Assigned To" [value]="t.assignedToName || 'Not assigned yet'" />
        @if (t.resolvedAt) { <app-detail-field label="Resolved On" [value]="t.resolvedAt | date: 'dd/MM/yyyy hh:mm a'" /> }
        @if (t.closedAt) { <app-detail-field label="Closed On" [value]="t.closedAt | date: 'dd/MM/yyyy hh:mm a'" /> }
        <app-detail-field label="Description" [span]="3">
          <div class="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">{{ t.description }}</div>
        </app-detail-field>
        @if (t.attachmentName) {
          <app-detail-field label="Attachment" [span]="3">
            <button appButton variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="openAttachment()">
              <app-icon name="paperclip" size="sm" />
              <span>{{ t.attachmentName }}</span>
              @if (t.attachmentSize) { <span class="text-slate-500">({{ size(t.attachmentSize) }})</span> }
            </button>
          </app-detail-field>
        }
      </div>

      <div class="pt-5 border-t border-slate-200">
        <h2 class="mb-3 text-sm font-semibold text-slate-800">History</h2>
        <ol class="space-y-3">
          @for (h of t.history; track h.id) {
            <li class="rounded-lg border px-3 py-2" [class]="h.isInternal ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white'">
              <div class="flex flex-wrap items-center gap-x-2 text-[12px]">
                <span class="font-semibold text-slate-800">{{ h.actionLabel }}</span>
                @if (h.toName) { <span class="text-slate-700">to {{ h.toName }}</span> }
                @if (h.fromStatus !== h.toStatus) { <app-status-badge [variant]="statusVariant(h.toStatus)">{{ h.toStatusLabel }}</app-status-badge> }
                <span class="text-slate-500">· {{ h.byRaiser ? 'Raiser' : h.byName }} · {{ h.createdAt | date: 'dd/MM/yyyy hh:mm a' }}</span>
              </div>
              @if (h.comment) { <p class="mt-1 text-[13px] text-slate-700 whitespace-pre-wrap">{{ h.comment }}</p> }
            </li>
          }
        </ol>
      </div>

      @if (hasSteps()) {
        <ng-container pageFooter>
          @if (t.actions.close) { <button appButton variant="outline" size="md" type="button" (click)="open('close')">Close Grievance</button> }
          @if (t.actions.reopen) { <button appButton variant="outline" size="md" type="button" (click)="open('reopen')">Reopen</button> }
          @if (t.actions.addInfo) { <button appButton variant="outline" size="md" type="button" (click)="open('addInfo')">Add Information</button> }
          @if (t.actions.reply) { <button appButton variant="outline" size="md" type="button" (click)="open('reply')">Reply / Note</button> }
          @if (t.actions.assign) {
            <button appButton variant="outline" size="md" type="button" (click)="open('assign')">{{ t.assignedToName ? 'Reassign' : 'Assign' }}</button>
          }
          @if (t.actions.resolve) { <button appButton size="md" type="button" (click)="open('resolve')">Resolve</button> }
        </ng-container>
      }
    </app-sub-page>

    <app-action-modal
      [isOpen]="step() !== null"
      [title]="config()?.title ?? ''"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      [primaryLabel]="config()?.label ?? 'Save'"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="submit()"
      (secondaryAction)="step.set(null)"
      (close)="step.set(null)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        @if (step() === 'assign') {
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="gv-officer">Officer*</label>
            <app-dropdown inputId="gv-officer" [options]="officerOptions()" [(value)]="assignee" [searchable]="true" placeholder="Choose the officer" />
          </div>
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="gv-priority">Priority*</label>
            <app-dropdown inputId="gv-priority" [options]="priorityOptions()" [(value)]="priority" placeholder="Choose the priority" />
          </div>
        }
        @if (step() === 'reply') {
          <div class="flex items-center gap-2">
            <app-switch color="navy" [checked]="internal" label="Internal note" (toggled)="internal = $event" />
            <span class="text-slate-700">Internal note (the raiser does not see it)</span>
          </div>
        }
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="gv-comment">Comment@if (config()?.needsComment) {<span class="text-rose-600 font-bold ml-0.5">*</span>}</label>
          <textarea appInput id="gv-comment" rows="4" class="w-full" [attr.maxlength]="options()?.maxComment ?? null" [(ngModel)]="comment"></textarea>
          <p class="mt-1 text-[11px] text-slate-500">{{ config()?.hint }}</p>
        </div>
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>
  `
})
export class GrievanceDetailComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.GRIEVANCES;

  readonly ticket = input.required<GrievanceDetail>();
  readonly options = input<GrievanceOptions | null>(null);
  /** The desk's view: shows the raiser's SSO ID and the priority. */
  readonly desk = input(false);
  readonly backLabel = input('Back');
  readonly back = output<void>();
  readonly changed = output<GrievanceDetail>();

  readonly statusVariant = grievanceStatusVariant;
  readonly step = signal<GrievanceStep | null>(null);
  readonly busy = signal(false);
  readonly dialogError = signal('');
  readonly officers = signal<GrievanceOfficer[]>([]);
  comment = '';
  internal = false;
  assignee = '';
  priority = '';

  readonly hasSteps = computed(() => Object.values(this.ticket().actions).some(Boolean));
  readonly officerOptions = computed<DropdownItem[]>(() =>
    this.officers().map(o => ({ value: o.ssoId, label: `${o.name}${o.designation ? ', ' + o.designation : ''} (${o.openTickets} open)` }))
  );
  readonly priorityOptions = computed<DropdownItem[]>(() => (this.options()?.priorities ?? []).map(p => ({ value: p.value, label: p.label })));

  private readonly steps: Record<GrievanceStep, StepConfig> = {
    addInfo: { title: 'Add Information', label: 'Send', endpoint: this.e.ADD_INFO, needsComment: true, hint: 'Sent to the officer handling the grievance.', success: 'The information is added.' },
    reopen: { title: 'Reopen Grievance', label: 'Reopen', endpoint: this.e.REOPEN, needsComment: true, hint: 'Say why the grievance is not solved.', success: 'The grievance is reopened.' },
    close: { title: 'Close Grievance', label: 'Close', endpoint: this.e.CLOSE, needsComment: false, hint: 'A closed grievance cannot be changed again.', success: 'The grievance is closed.' },
    assign: { title: 'Assign Grievance', label: 'Assign', endpoint: this.e.ASSIGN, needsComment: false, hint: 'Instructions for the officer (internal).', success: 'The grievance is assigned.' },
    reply: { title: 'Reply / Internal Note', label: 'Send', endpoint: this.e.REPLY, needsComment: true, hint: 'A reply is sent to the raiser; an internal note stays with the desk.', success: 'Saved.' },
    resolve: { title: 'Resolve Grievance', label: 'Resolve', endpoint: this.e.RESOLVE, needsComment: true, hint: 'The resolution is sent to the raiser, who may reopen the grievance.', success: 'The grievance is resolved.' }
  };

  readonly config = computed(() => {
    const s = this.step();
    return s ? this.steps[s] : null;
  });

  size(bytes: number): string {
    return fileSizeLabel(bytes);
  }

  open(step: GrievanceStep): void {
    this.comment = '';
    this.internal = false;
    this.assignee = this.ticket().assignedToSsoId ?? '';
    this.priority = this.ticket().priority ?? '';
    this.dialogError.set('');
    this.step.set(step);
    if (step === 'assign' && this.officers().length === 0) {
      this.api.call<unknown>(this.e.OFFICERS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => this.officers.set(itemsOf<GrievanceOfficer>(r)),
        error: (err: unknown) => this.dialogError.set(err instanceof ApiError ? err.message : 'The officers could not be loaded.')
      });
    }
  }

  submit(): void {
    const step = this.step();
    const cfg = this.config();
    if (!step || !cfg || this.busy()) return;
    const min = this.options()?.minComment ?? 5;
    if (cfg.needsComment && this.comment.trim().length < min) return this.dialogError.set(`Write at least ${min} characters.`);
    if (step === 'assign' && (!this.assignee || !this.priority)) return this.dialogError.set('Choose the officer and the priority.');
    const body =
      step === 'assign'
        ? { assigneeSsoId: this.assignee, priority: this.priority, comment: this.comment.trim() || null }
        : { comment: this.comment.trim() || null, internal: step === 'reply' ? this.internal : null };
    this.busy.set(true);
    this.api
      .call<unknown>(cfg.endpoint, { id: this.ticket().id, body, ifMatch: this.ticket().concurrencyStamp })
      .pipe(map(r => unwrap<GrievanceDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: t => {
          this.busy.set(false);
          this.step.set(null);
          this.notifications.success(cfg.success);
          this.changed.emit(t);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The step could not be saved.');
        }
      });
  }

  openAttachment(): void {
    this.busy.set(true);
    this.api.blob(this.e.ATTACHMENT, this.ticket().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: b => {
        this.busy.set(false);
        openBlob(b);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.notifications.error(err instanceof ApiError ? err.message : 'The attachment could not be opened.');
      }
    });
  }
}
