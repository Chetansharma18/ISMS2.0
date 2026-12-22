import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  IconComponent,
  ModalComponent,
  StatusBadgeComponent,
  StepperComponent,
  StepperStep,
  TableColumn,
  TableComponent
} from '../../../../shared';
import { NotificationService } from '../../../../core/services/notification.service';
import { errorText } from '../scheme-form/eoi-apply.util';
import { ResultOrdersService } from './result-orders.service';
import {
  BulkRowDto,
  BulkUploadDto,
  ESignAction,
  ORDER_TITLE,
  OrderDto,
  OrderEditorDto,
  OrderSlot,
  OrderStep,
  OrderType,
  OrdersOverviewDto,
  ReadinessDto,
  applySigner,
  eSignActions,
  signerOptionLabel,
  toContentRequest,
  toDraftForm,
  generateBlockers,
  initialOrderStep,
  isOrderComplete,
  isOrderFinal,
  orderSlots,
  orderStatusBadge,
  orderTime,
  rowResultBadge,
  signingAuthorityText
} from './result-orders.util';
import { OrderEsignModalComponent } from './order-esign-modal.component';

const STEPS: StepperStep[] = [
  { label: 'Decisions' },
  { label: 'Draft Orders' },
  { label: 'E-Sign & Release' }
];

/**
 * Generate Empanelment & Rejection Orders, on the backend.
 *
 * 1. Decisions: the decisions already recorded (Approve / Reject on the Scrutiny Desk), and the evaluation Excel:
 *    upload it, read the backend's row-by-row check, then apply it. Both methods write the same decision.
 * 2. Draft Orders: the approver generates the draft PDF of each order from the current decisions.
 * 3. Sign & Verify: each order has its own signing authority (set in the draft editor). "E-Sign Empanelment Order"
 *    and "E-Sign Rejection Order" each open the OTP e-sign of that order only, for its signing authority only: every
 *    page of that order gets the e-signature and it becomes final (decisions lock).
 * 4. Orders Released: once every order is signed, the approver (or a results publisher) publishes them with an OTP.
 */
@Component({
  selector: 'app-generate-empanelment-order-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, DropdownComponent, ModalComponent, ButtonComponent, IconComponent, StatusBadgeComponent, StepperComponent, TableComponent, OrderEsignModalComponent],
  template: `
    <app-modal title="Generate Empanelment & Rejection Orders" [subtitle]="schemeName()" size="2xl" [showClose]="false" (close)="close.emit()">
      <div class="space-y-4 p-1 text-xs">
        <div class="pb-4 mb-1 border-b border-slate-200">
          <app-stepper
            variant="line"
            [bare]="true"
            [steps]="steps"
            [currentStep]="step()"
            [completedSteps]="completedSteps()"
            [positionCompletes]="false"
            (stepClick)="goTo($event)"
            ariaLabel="Order progress"
          />
        </div>

        @if (error()) {
          <p class="p-2.5 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium" role="alert">{{ error() }}</p>
        }

        @if (!overview()) {
          <p class="py-8 text-xs text-center text-slate-500">{{ loading() ? 'Loading the decisions and orders...' : '' }}</p>
        } @else {
          @switch (step()) {
            @case (1) {
              <div>
                <h3 class="text-sm font-semibold text-slate-900">Decisions recorded</h3>
                <p class="mt-0.5 text-xs text-slate-500">
                  Made with Approve / Reject on each response or with the evaluation Excel. The orders are generated from them.
                </p>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
                  <span class="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <app-icon name="check-circle" size="sm" />
                  </span>
                  <div>
                    <span class="block text-xs font-medium text-emerald-800">Approved</span>
                    <span class="block mt-0.5 text-xl font-bold leading-none text-slate-900 tabular-nums">{{ overview()!.approved }}</span>
                  </div>
                </div>
                <div class="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/60 px-4 py-3">
                  <span class="w-9 h-9 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                    <app-icon name="ban" size="sm" />
                  </span>
                  <div>
                    <span class="block text-xs font-medium text-rose-800">Rejected</span>
                    <span class="block mt-0.5 text-xl font-bold leading-none text-slate-900 tabular-nums">{{ overview()!.rejected }}</span>
                  </div>
                </div>
                <div
                  class="flex items-center gap-3 rounded-xl border px-4 py-3"
                  [class]="overview()!.undecided > 0 ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-slate-50/60'"
                >
                  <span
                    class="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                    [class]="overview()!.undecided > 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'"
                  >
                    <app-icon name="clock" size="sm" />
                  </span>
                  <div>
                    <span class="block text-xs font-medium" [class]="overview()!.undecided > 0 ? 'text-amber-800' : 'text-slate-600'">Not decided yet</span>
                    <span class="block mt-0.5 text-xl font-bold leading-none text-slate-900 tabular-nums">{{ overview()!.undecided }}</span>
                  </div>
                </div>
              </div>

              @if (overview()!.undecided > 0) {
                <div class="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  <app-icon name="alert-triangle" size="sm" class="shrink-0 mt-0.5" />
                  <span>
                    {{ overview()!.undecided }} application{{ overview()!.undecided === 1 ? ' is' : 's are' }} still undecided.
                    Decide every application before the orders are signed.
                  </span>
                </div>
              }

              @if (overview()!.decisionsLocked) {
                <div class="flex items-start gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                  <app-icon name="lock" size="sm" class="shrink-0 mt-0.5" />
                  <span>Decisions are locked because an order has been signed. Discard it to change decisions.</span>
                </div>
              } @else {
                <div class="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-4">
                  <span class="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <app-icon name="upload-cloud" size="md" />
                  </span>
                  <div class="flex-1 min-w-0">
                    <p class="text-[13px] font-semibold text-slate-800">Change several decisions at once</p>
                    <p class="mt-0.5 text-xs text-slate-500">
                      Fill the sheet from "Download Evaluation Excel" (Approve or Reject, a Grade for approvals, a Reason for
                      rejections) and upload it here. Nothing changes until you apply it.
                    </p>
                  </div>
                  <input #excelInput type="file" accept=".xlsx" class="hidden" (change)="onExcelPicked($event)" />
                  <button appButton variant="outline" size="sm" type="button" class="shrink-0" [disabled]="isBusy()" (click)="excelInput.click()">
                    <app-icon name="upload" size="sm" />
                    <span>{{ busy() === 'upload' ? 'Checking...' : 'Upload Excel (.xlsx)' }}</span>
                  </button>
                </div>
              }

              @if (upload(); as up) {
                <section class="rounded-xl border border-slate-200 overflow-hidden" aria-labelledby="check-heading">
                  <div class="flex items-center justify-between gap-3 flex-wrap px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                    <h3 id="check-heading" class="text-[13px] font-semibold text-slate-800">{{ up.fileName }}</h3>
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <app-status-badge variant="info">{{ up.changeRows }} to change</app-status-badge>
                      <app-status-badge variant="neutral">{{ up.unchangedRows }} unchanged</app-status-badge>
                      @if (up.skippedRows) { <app-status-badge variant="warning">{{ up.skippedRows }} without status</app-status-badge> }
                      @if (up.errorRows) { <app-status-badge variant="danger">{{ up.errorRows }} with errors</app-status-badge> }
                    </div>
                  </div>
                  <div class="max-h-64 overflow-y-auto">
                    <app-table [columns]="rowColumns" [data]="up.rows ?? []" [customTemplates]="{ application: appTpl, decision: decisionTpl, result: resultTpl }" />
                  </div>
                  <ng-template #appTpl let-row>
                    <span class="block tabular-nums text-slate-800">{{ row.applicationNo || '-' }}</span>
                    <span class="block text-[11px] text-slate-500">{{ row.company }}</span>
                  </ng-template>
                  <ng-template #decisionTpl let-row>
                    <span class="block text-slate-800">{{ row.status || '-' }}@if (row.grade) { &middot; {{ row.grade }} }</span>
                    @if (row.remarks) { <span class="block text-[11px] text-slate-500 max-w-[240px] break-words">{{ row.remarks }}</span> }
                  </ng-template>
                  <ng-template #resultTpl let-row>
                    <app-status-badge [variant]="resultBadge(row.result).variant">{{ resultBadge(row.result).label }}</app-status-badge>
                    @if (row.message) { <span class="block mt-1 text-[11px] text-slate-600 max-w-[260px] break-words">{{ row.message }}</span> }
                  </ng-template>
                  <div class="px-4 py-3 border-t border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                    <span class="text-slate-600">
                      @if (up.status === 'Applied') {
                        Applied {{ time(up.appliedAt) }}.
                      } @else if (up.errorRows > 0) {
                        Correct the rows with errors in the Excel and upload it again. Nothing has been changed.
                      } @else if (up.changeRows === 0) {
                        Nothing to change: every row matches the recorded decisions or has no status.
                      } @else {
                        Nothing is saved until you apply. The check is valid until {{ time(up.expiresAt) }}.
                      }
                    </span>
                    @if (up.canConfirm) {
                      <button appButton size="sm" type="button" [disabled]="isBusy()" (click)="applyExcel(up)">
                        {{ busy() === 'confirm' ? 'Applying...' : 'Apply ' + up.changeRows + ' decision' + (up.changeRows === 1 ? '' : 's') }}
                      </button>
                    }
                  </div>
                </section>
              }
            }

            @case (2) {
              <div>
                <h3 class="text-sm font-semibold text-slate-900">Draft orders</h3>
                <p class="mt-0.5 text-xs text-slate-500">
                  Generate a draft of each order from the decisions, then check its text and signing authority in the draft editor.
                </p>
              </div>
              @if (blockers().length) {
                <div class="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  <app-icon name="alert-triangle" size="sm" class="shrink-0 mt-0.5" />
                  <ul class="p-0 list-none space-y-1">
                    @for (b of blockers(); track b) { <li>{{ b }}</li> }
                  </ul>
                </div>
              }
              @if (!isApprover()) {
                <div class="flex items-start gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                  <app-icon name="info" size="sm" class="shrink-0 mt-0.5" />
                  <span>Only the committee approver can generate the orders. You can view the drafts once they are generated.</span>
                </div>
              }
              @for (slot of slots(); track slot.type) {
                <section class="rounded-xl border border-slate-200 p-4 space-y-3">
                  <ng-container *ngTemplateOutlet="orderHead; context: { $implicit: slot }" />
                  @if (slot.order; as o) {
                    <p class="text-xs text-slate-600 tabular-nums">{{ o.orderNo }} &middot; version {{ o.version }} &middot; generated {{ time(o.generatedAt) }}</p>
                    @if (o.isStale) {
                      <div class="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                        <app-icon name="alert-triangle" size="sm" class="shrink-0 mt-0.5" />
                        <span>A decision changed after this draft was generated. Generate a new draft before signing.</span>
                      </div>
                    }
                    <!-- Who e-signs this order: chosen here once the draft exists (each order has its own). -->
                    @if (o.status === 'Draft') {
                      <div class="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-1.5">
                        <label class="block text-xs font-semibold text-slate-800" [attr.for]="'signer-' + slot.type">Signing authority (e-signs this order)</label>
                        @if (isApprover()) {
                          @if (editors()[o.id]; as ed) {
                            <app-dropdown
                              size="sm"
                              searchable
                              [inputId]="'signer-' + slot.type"
                              ariaLabel="Signing authority"
                              placeholder="Select the signing authority"
                              [options]="signerItems(ed)"
                              [value]="ed.content.signerSsoId ?? o.signer?.ssoId ?? ''"
                              [disabled]="isBusy()"
                              (valueChange)="chooseSigner(o, $event)"
                            />
                          } @else {
                            <p class="text-xs text-slate-500">Loading the committee...</p>
                          }
                        } @else {
                          <p class="text-xs text-slate-700">{{ o.signer ? authority(o.signer) : 'Not chosen yet' }}</p>
                        }
                        <p class="text-[11px] text-slate-500">
                          Only this person can e-sign the {{ slot.type === 'Rejection' ? 'Rejection' : 'Empanelment' }} Order, with an OTP to
                          their mobile. Their name and designation fill the order's signature block.
                        </p>
                      </div>
                    }
                  } @else {
                    <p class="text-xs text-slate-500">No draft yet. Generate it to see the order and send it for signing.</p>
                  }
                  <div class="flex items-center gap-2 flex-wrap">
                    @if (slot.order) {
                      @if (slot.order.status === 'Draft') {
                        <button appButton variant="outline" size="sm" type="button" (click)="openEditor(slot.order)">
                          <app-icon name="edit" size="sm" />
                          <span>{{ isApprover() ? 'Edit Draft' : 'Open Draft' }}</span>
                        </button>
                      }
                      <button appButton variant="outline" size="sm" type="button" (click)="openFile(slot.order!, isFinal(slot.order))">
                        <app-icon name="eye" size="sm" />
                        <span>{{ isFinal(slot.order) ? 'View Signed Copy' : 'View Draft PDF' }}</span>
                      </button>
                    }
                    @if (canGenerate(slot)) {
                      <button appButton [variant]="slot.order && !slot.order.isStale ? 'outline' : 'primary'" size="sm" type="button" [disabled]="isBusy()" (click)="generate(slot.type)">
                        <app-icon name="document" size="sm" />
                        <span>{{ busy() === 'generate-' + slot.type ? 'Generating...' : (slot.order ? 'Generate New Draft' : 'Generate Draft') }}</span>
                      </button>
                    }
                  </div>
                </section>
              } @empty {
                <p class="py-6 text-xs text-center text-slate-500">No application has been approved or rejected yet, so there is no order to generate.</p>
              }
            }

            @case (3) {
              @if (released()) {
                <div class="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                  <app-icon name="check-circle" size="sm" class="shrink-0 mt-0.5" />
                  <span>The orders are e-signed and released. Applicants can now see their result and download their order.</span>
                </div>
              } @else {
                <div class="flex items-start gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                  <app-icon name="info" size="sm" class="shrink-0 mt-0.5" />
                  <span>
                    E-signing an order releases it: once every order below is e-signed, the results go out to the applicants.
                  </span>
                </div>
              }
              @for (slot of slots(); track slot.type) {
                <section class="rounded-xl border border-slate-200 p-4 space-y-3">
                  <ng-container *ngTemplateOutlet="orderHead; context: { $implicit: slot }" />

                  @if (!slot.order) {
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 border border-dashed border-slate-300">
                      <span class="text-slate-600">There is no draft of this order yet, so it cannot be signed.</span>
                      <button appButton variant="outline" size="sm" type="button" class="shrink-0" (click)="goTo(2)">
                        <app-icon name="chevron-left" size="xs" />
                        <span>Go to Draft Orders</span>
                      </button>
                    </div>
                  } @else {
                    <p class="text-xs text-slate-600 tabular-nums">
                      {{ slot.order.orderNo }}
                      @if (isFinal(slot.order) && slot.order.fileNo) { &middot; File No. {{ slot.order.fileNo }} }
                      @if (slot.order.publishedAt) { &middot; released {{ time(slot.order.publishedAt) }} }
                    </p>
                    @if (slot.order.isStale) {
                      <div class="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                        <app-icon name="alert-triangle" size="sm" class="shrink-0 mt-0.5" />
                        <span>A decision changed after this draft was generated. Generate a new draft before signing.</span>
                      </div>
                    }
                    @if (slot.order.signer; as s) {
                      <p class="text-xs text-slate-600">
                        Signing authority:
                        <span class="font-semibold text-slate-800">{{ authority(s) }}</span>
                      </p>
                    }
                    <div class="flex items-center gap-2 flex-wrap">
                      @if (slot.order.status === 'Draft') {
                        <button appButton variant="outline" size="sm" type="button" (click)="openEditor(slot.order)">
                          <app-icon name="edit" size="sm" />
                          <span>{{ isApprover() ? 'Edit Draft' : 'Open Draft' }}</span>
                        </button>
                      }
                      <button appButton variant="outline" size="sm" type="button" (click)="openFile(slot.order, isFinal(slot.order))">
                        <app-icon name="eye" size="sm" />
                        <span>{{ isFinal(slot.order) ? 'View E-Signed Order' : 'View Draft PDF' }}</span>
                      </button>
                      @if (actionFor(slot.type); as a) {
                        @if (!a.done) {
                          <button appButton size="sm" type="button" [disabled]="isBusy() || !a.canSign" (click)="eSignOrder.set(a.order)">
                            <app-icon name="shield-check" size="sm" />
                            <span>{{ a.label }}</span>
                          </button>
                        }
                      }
                    </div>
                    @if (actionFor(slot.type); as a) {
                      @if (a.done) {
                        <p class="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <app-icon name="badge-check" size="sm" />
                          <span>{{ a.signedText }}@if (slot.order.signer?.signedAt) { <span class="font-normal text-slate-500"> &middot; {{ time(slot.order.signer!.signedAt) }}</span> }</span>
                        </p>
                      } @else if (a.note) {
                        <p class="flex items-start gap-1.5 text-xs text-slate-500">
                          <app-icon name="info" size="xs" class="shrink-0 mt-0.5" />
                          <span>{{ a.note }}</span>
                        </p>
                      }
                    }
                  }
                </section>
              }
            }

          }
        }

        @if (overview() && step() < lastStep && !canAdvance() && nextHint()) {
          <p class="pt-1 flex items-center justify-end gap-1.5 text-xs text-slate-500">
            <app-icon name="info" size="xs" class="shrink-0" />
            <span>{{ nextHint() }}</span>
          </p>
        }
      </div>

      <!-- Order card header: type icon, title, how many applications, current status. -->
      <ng-template #orderHead let-slot>
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <div class="flex items-center gap-3 min-w-0">
            <span
              class="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              [class]="slot.type === 'Rejection' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'"
            >
              <app-icon name="document" size="sm" />
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-semibold text-slate-900">{{ slot.title }}</h3>
              <p class="text-xs text-slate-500">{{ slot.applications }} application{{ slot.applications === 1 ? '' : 's' }}</p>
            </div>
          </div>
          @if (slot.order; as o) {
            <app-status-badge [variant]="statusBadge(o.status).variant">{{ statusBadge(o.status).label }}</app-status-badge>
          } @else {
            <app-status-badge variant="neutral">No draft</app-status-badge>
          }
        </div>
      </ng-template>

      <ng-container modalFooter>
        @if (step() > 1) {
          <button appButton variant="outline" size="sm" type="button" (click)="goTo(step() - 1)">
            <app-icon name="chevron-left" size="xs" />
            <span>Back</span>
          </button>
        } @else {
          <button appButton variant="outline" size="sm" type="button" (click)="close.emit()">Cancel</button>
        }
        @if (step() < lastStep) {
          <button appButton size="sm" type="button" [disabled]="!canAdvance()" (click)="goTo(step() + 1)">
            <span>{{ nextLabel() }}</span>
            <app-icon name="arrow-right" size="xs" />
          </button>
        } @else {
          <button appButton size="sm" type="button" (click)="close.emit()">Close</button>
        }
      </ng-container>
    </app-modal>

    @if (eSignOrder(); as o) {
      <app-order-esign-modal [eoiId]="eoiId()" [order]="o" (signed)="onOrderSigned($event)" (close)="eSignOrder.set(null)" />
    }
  `
})
export class GenerateEmpanelmentOrderModalComponent implements OnInit {
  private readonly api = inject(ResultOrdersService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly eoiId = input.required<number>();
  readonly schemeName = input('');
  readonly eoiRefNo = input('');
  /** The signed-in user is the EOI's committee approver (generates and signs the orders). */
  readonly isApprover = input(false);

  readonly close = output<void>();
  /** Decisions were applied from the Excel: the submissions list should reload. */
  readonly decisionsChanged = output<void>();

  protected readonly steps = STEPS;
  /** E-Sign & Release: e-signing an order releases it, there is no separate publish step. */
  protected readonly lastStep = STEPS.length;
  readonly step = signal<OrderStep>(1);
  readonly overview = signal<OrdersOverviewDto | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  /** The action in progress ('upload', 'confirm', 'generate-Empanelment'), or ''. */
  readonly busy = signal('');
  readonly upload = signal<BulkUploadDto | null>(null);
  readonly isBusy = computed(() => this.busy() !== '');
  /** Can the orders be e-signed now (and by me), and what is missing. */
  readonly readiness = signal<ReadinessDto | null>(null);
  /** The order whose e-sign dialog is open (each order is e-signed by its own signing authority). */
  readonly eSignOrder = signal<OrderDto | null>(null);
  /** Saved text and signer options of each draft, by order id (for the signing-authority picker). */
  readonly editors = signal<Record<number, OrderEditorDto>>({});

  readonly slots = computed(() => orderSlots(this.overview()));
  /** "E-Sign Empanelment Order" / "E-Sign Rejection Order": one per order type the EOI has. */
  readonly eSignActions = computed(() => eSignActions(this.slots()));
  readonly blockers = computed(() => generateBlockers(this.overview()));
  readonly allComplete = computed(() => this.slots().length > 0 && this.slots().every(s => isOrderComplete(s.order)));
  readonly released = computed(() => this.slots().length > 0 && this.slots().every(s => s.order?.status === 'Published'));

  readonly canAdvance = computed(() => {
    const slots = this.slots();
    switch (this.step()) {
      case 1: return !!this.overview() && slots.length > 0;
      case 2: return slots.length > 0 && slots.every(s => s.order !== null && !s.order.isStale);
      default: return false;
    }
  });

  readonly nextLabel = computed(() => `Next: ${STEPS[this.step()]?.label ?? ''}`);

  /** Steps whose work is actually done (the stepper shows these ticked, not every step before the current one). */
  readonly completedSteps = computed<number[]>(() => {
    const slots = this.slots();
    const done: number[] = [];
    if (this.overview() && slots.length > 0 && this.overview()!.undecided === 0) done.push(1);
    if (slots.length > 0 && slots.every(s => s.order !== null && !s.order.isStale)) done.push(2);
    // E-signing releases the orders, so the last step is done once they are released.
    if (this.released()) done.push(3);
    return done;
  });

  /** Why Next is disabled on this step. */
  readonly nextHint = computed(() => {
    switch (this.step()) {
      case 1: return 'Approve or reject at least one application to continue.';
      case 2: return 'Generate an up-to-date draft of every order to continue.';
      default: return '';
    }
  });

  protected readonly rowColumns: TableColumn<BulkRowDto>[] = [
    { key: 'rowNumber', label: 'Row', align: 'center', width: 'w-12' },
    { key: 'application', label: 'Application / Company', type: 'custom' },
    { key: 'decision', label: 'Decision in Excel', type: 'custom' },
    { key: 'result', label: 'Check', type: 'custom' }
  ];

  ngOnInit(): void {
    this.reload(true);
  }

  goTo(step: number): void {
    if (step >= 1 && step <= this.lastStep) this.step.set(step as OrderStep);
  }

  protected resultBadge = rowResultBadge;
  protected statusBadge = orderStatusBadge;
  protected time = orderTime;
  protected isFinal = isOrderFinal;
  protected complete = isOrderComplete;

  canGenerate(slot: OrderSlot): boolean {
    const o = this.overview();
    return this.isApprover() && !!o && !o.decisionsLocked && slot.applications > 0 && (!slot.order || slot.order.status === 'Draft');
  }

  // ---- Step 1: evaluation Excel ----------------------------------------------------------------

  onExcelPicked(event: Event): void {
    const el = event.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (!file || this.busy()) return;
    this.run('upload', this.api.uploadDecisions(this.eoiId(), file), up => this.upload.set(up), 'The Excel could not be checked.');
  }

  applyExcel(up: BulkUploadDto): void {
    this.run('confirm', this.api.confirmDecisions(this.eoiId(), up.id), applied => {
      this.upload.set(applied);
      this.notifications.success(`${applied.changeRows} decision${applied.changeRows === 1 ? '' : 's'} applied from the Excel.`);
      this.decisionsChanged.emit();
      this.reload(false);
    }, 'The decisions could not be applied.');
  }

  // ---- Step 2: drafts --------------------------------------------------------------------------

  generate(type: OrderType): void {
    this.run(`generate-${type}`, this.api.generate(this.eoiId(), type), () => this.reload(false), 'The draft could not be generated.');
  }

  /** The draft's text editor (like the sanction order and IPA drafts). */
  openEditor(order: OrderDto): void {
    this.close.emit();
    void this.router.navigate(['/admin/result-orders', this.eoiId(), order.id]);
  }

  openFile(order: OrderDto, signed: boolean): void {
    this.api
      .file(this.eoiId(), order.id, signed)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          const url = URL.createObjectURL(blob);
          window.open(url, '_blank', 'noopener');
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        error: (e: unknown) => this.error.set(errorText(e, 'The PDF could not be opened.'))
      });
  }

  // ---- Step 2: signing authority of each draft ------------------------------------------------

  /** The committee as signing authorities ("Committee Member 1 (Approver, Director)"). */
  signerItems(editor: OrderEditorDto): DropdownItem[] {
    return (editor.signerOptions ?? []).map(o => ({ value: o.ssoId, label: signerOptionLabel(o) }));
  }

  /**
   * Saves the chosen signing authority on the draft. The draft's saved text is sent back unchanged, except the
   * printed signatory name / designation, which follow the new signer unless they were typed by hand.
   */
  chooseSigner(order: OrderDto, ssoId: string): void {
    const editor = this.editors()[order.id];
    if (!editor || !ssoId || ssoId === (editor.content.signerSsoId ?? order.signer?.ssoId)) return;
    const options = editor.signerOptions ?? [];
    const form = toDraftForm(editor);
    const previous = options.find(o => o.ssoId === form.signerSsoId) ?? null;
    const next = applySigner(form, options.find(o => o.ssoId === ssoId) ?? null, previous);
    this.run(`signer-${order.id}`, this.api.saveContent(this.eoiId(), order.id, toContentRequest(next)), saved => {
      this.editors.update(map => ({ ...map, [order.id]: saved }));
      this.notifications.success('Signing authority saved.');
      this.reload(false);
    }, 'The signing authority could not be saved.');
  }

  /** Reads the committee and the saved text of each draft the approver may assign a signer to. */
  private loadEditors(overview: OrdersOverviewDto): void {
    if (!this.isApprover()) return;
    for (const slot of orderSlots(overview)) {
      const o = slot.order;
      if (!o || o.status !== 'Draft' || this.editors()[o.id]) continue;
      this.api
        .content(this.eoiId(), o.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: dto => this.editors.update(map => ({ ...map, [o.id]: dto })),
          error: () => undefined
        });
    }
  }

  // ---- Step 3: e-sign, step 4: publish ---------------------------------------------------------

  protected authority = signingAuthorityText;

  actionFor(type: OrderType): ESignAction | null {
    return this.eSignActions().find(a => a.type === type) ?? null;
  }

  /**
   * One order was e-signed by its signing authority (its signed PDF was opened in a new tab by the e-sign dialog).
   * The backend releases the results as soon as every order is signed; the other order may still need signing.
   */
  onOrderSigned(order: OrderDto): void {
    this.eSignOrder.set(null);
    const title = ORDER_TITLE[order.type as OrderType] ?? 'order';
    this.notifications.success(
      order.status === 'Published'
        ? `The ${title} is e-signed and released. Applicants can now see their result.`
        : `The ${title} is e-signed. The results are released once every order is e-signed.`
    );
    this.decisionsChanged.emit();
    this.reload(false);
  }

  // ---- helpers ---------------------------------------------------------------------------------

  /** The orders and whether they can be e-signed now. */
  private reload(moveToStep: boolean): void {
    this.loading.set(true);
    this.api
      .overview(this.eoiId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: o => {
          this.overview.set(o);
          this.loading.set(false);
          this.loadEditors(o);
          // Signed or released orders open on E-Sign & Release (the last step).
          if (moveToStep) this.step.set(Math.min(initialOrderStep(o), this.lastStep) as OrderStep);
        },
        error: (e: unknown) => {
          this.loading.set(false);
          this.error.set(errorText(e, 'The decisions and orders could not be loaded.'));
        }
      });
    this.api
      .readiness(this.eoiId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: r => this.readiness.set(r), error: () => this.readiness.set(null) });
  }

  private run<T>(key: string, call: Observable<T>, done: (value: T) => void, fallback: string): void {
    if (this.busy()) return;
    this.busy.set(key);
    this.error.set('');
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        this.busy.set('');
        done(value);
      },
      error: (e: unknown) => {
        this.busy.set('');
        this.error.set(errorText(e, fallback));
      }
    });
  }
}
