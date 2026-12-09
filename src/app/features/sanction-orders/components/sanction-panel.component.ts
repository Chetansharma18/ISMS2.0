import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, DropdownComponent, DropdownItem, IconComponent, InputDirective, SectionCardComponent, StatusBadgeComponent } from '../../../shared';
import type { BadgeVariant } from '../../../shared';
import type { SanctionCompany, SanctionOrderDetail, SanctionSigner } from '../sanction-orders.models';
import { formatAmount, formatCount, formatDateTime, timelineLabel } from '../sanction-orders.util';
import { SanctionEoiHistoryComponent } from './sanction-eoi-history.component';

const STATE_VARIANT: Record<SanctionCompany['state'], BadgeVariant> = { OnOrder: 'success', Excluded: 'neutral', Missing: 'warning' };
const STATE_LABEL: Record<SanctionCompany['state'], string> = { OnOrder: 'On order', Excluded: 'Left out', Missing: 'No line' };

/**
 * Everything around the letter: what still blocks the e-sign, the empanelled agencies (leave out / bring back), the
 * signing authority and budget reason, the generated drafts and the history. Emits; the editor calls the API.
 */
@Component({
  selector: 'app-sanction-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, SectionCardComponent, StatusBadgeComponent, ButtonComponent, IconComponent, DropdownComponent, InputDirective, SanctionEoiHistoryComponent],
  template: `
    <div class="font-sans text-xs grid grid-cols-1 lg:grid-cols-2 gap-4 items-start print:hidden">
      @if (order().status === 'Draft') {
        <app-section-card title="Ready to e-sign?" [subtitle]="order().blockers.length ? 'Fix these first.' : 'Everything is in place.'">
          @if (order().blockers.length) {
            <ul class="m-0 pl-4 list-disc space-y-1 text-amber-800">
              @for (b of order().blockers; track b.rule) { <li>{{ b.message }}</li> }
            </ul>
          } @else {
            <p class="m-0 text-slate-700">The signing authority can now e-sign the order with an OTP.</p>
          }
        </app-section-card>
      }
      <app-sanction-eoi-history class="lg:col-span-2" [order]="order()" (open)="openOrder.emit($event)" />
      @if (order().resultsChanged && order().status !== 'Draft') {
        <p class="m-0 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">
          The EOI's final results changed after this order was opened. Cancel it and open a new sanction order.
        </p>
      }

      <app-section-card title="Empanelled agencies" [subtitle]="order().companies.length + ' approved in the EOI\\'s final results'">
        <ul class="m-0 p-0 list-none divide-y divide-slate-100">
          @for (c of order().companies; track c.applicationId) {
            <li class="py-2 flex items-start justify-between gap-2">
              <div class="min-w-0">
                <span class="block font-semibold text-slate-900">{{ c.agencyName }}</span>
                <span class="block text-[11px] text-slate-500 tabular-nums">{{ c.applicationNo }} · Grade {{ c.grade || '-' }} · Target {{ count(c.target) }}</span>
                @if (c.suggestions.unmatched.length) {
                  <span class="block text-[11px] text-slate-500">Proposal also names: {{ c.suggestions.unmatched.join(', ') }}</span>
                }
                @if (reasonOf(c.applicationId); as r) { <span class="block text-[11px] text-slate-600">Reason: {{ r }}</span> }
              </div>
              <div class="flex flex-col items-end gap-1 shrink-0">
                <app-status-badge [variant]="stateVariant[c.state]">{{ stateLabel[c.state] }}</app-status-badge>
                @if (editable()) {
                  @if (c.state === 'Excluded') {
                    <button appButton variant="ghost" size="sm" [disabled]="busy()" (click)="include.emit(c)">Bring back</button>
                  } @else {
                    <button appButton variant="ghost" size="sm" [disabled]="busy()" (click)="exclude.emit(c)">Leave out</button>
                  }
                }
              </div>
            </li>
          }
        </ul>
      </app-section-card>

      <app-section-card title="Signing authority" subtitle="Holds the sanction signing permission. Must not be the person who prepares the order.">
        @if (editable()) {
          <app-dropdown size="sm" searchable placeholder="Choose the signing authority" ariaLabel="Signing authority"
            [options]="signerItems()" [value]="order().signer?.ssoId ?? ''" (valueChange)="signer.emit($event)" />
        } @else {
          <span class="block font-semibold text-slate-900">{{ order().signedByName || order().signer?.name || '-' }}</span>
        }
        @if (order().signedAt) {
          <span class="block mt-1 text-slate-600">E-signed {{ dateTime(order().signedAt) }}</span>
        }
        <div class="mt-3 pt-3 border-t border-slate-100 space-y-1">
          <span class="block font-semibold text-slate-800">Budget</span>
          <span class="block text-slate-600 tabular-nums">
            Scheme budget Rs. {{ money(order().budget.schemeBudget) || '0.00' }} · On this order Rs. {{ money(order().budget.totalAmount) || '0.00' }}
          </span>
          @if (order().budget.isOverBudget || order().budgetOverrunReason) {
            @if (editable()) {
              <label class="block font-semibold text-slate-800 mt-2" for="budget-reason">Reason for the overrun</label>
              <textarea appInput id="budget-reason" rows="2" maxlength="1000" [ngModel]="budgetReason()" (ngModelChange)="budgetReason.set($event)"></textarea>
              <button appButton variant="outline" size="sm" [disabled]="busy() || budgetReason().trim() === (order().budgetOverrunReason ?? '')" (click)="budget.emit(budgetReason().trim())">Save reason</button>
            } @else {
              <span class="block text-slate-700">Overrun reason: {{ order().budgetOverrunReason || '-' }}</span>
            }
          }
        </div>
      </app-section-card>

      @if (order().drafts.length) {
        <app-section-card title="Draft PDFs" subtitle="The signing authority reviews the current draft before signing.">
          <ul class="m-0 p-0 list-none space-y-1.5">
            @for (d of order().drafts; track d.draftNo) {
              <li class="flex items-center justify-between gap-2">
                <span>Draft {{ d.draftNo }} · {{ dateTime(d.generatedAt) }} @if (d.isCurrent) { <span class="font-semibold text-slate-900">(current)</span> }</span>
                <button appButton variant="ghost" size="sm" iconOnly title="View draft" aria-label="View draft" (click)="viewDraft.emit(d.draftNo)">
                  <app-icon name="eye" size="sm" />
                </button>
              </li>
            }
          </ul>
        </app-section-card>
      }

      <app-section-card title="History">
        <ol class="m-0 p-0 list-none space-y-2">
          @for (t of order().timeline; track t.id) {
            <li>
              <span class="block font-semibold text-slate-800">{{ label(t.action) }}</span>
              <span class="block text-[11px] text-slate-500">{{ t.actorName || t.actorSsoId }} · {{ dateTime(t.at) }}</span>
              @if (t.remark) { <span class="block text-[11px] text-slate-600">{{ t.remark }}</span> }
            </li>
          }
        </ol>
      </app-section-card>
    </div>
  `
})
export class SanctionPanelComponent {
  readonly order = input.required<SanctionOrderDetail>();
  readonly signers = input<SanctionSigner[]>([]);
  readonly editable = input(false);
  readonly busy = input(false);
  readonly exclude = output<SanctionCompany>();
  readonly include = output<SanctionCompany>();
  readonly signer = output<string>();
  readonly budget = output<string>();
  readonly viewDraft = output<number>();
  /** Another sanction order of the same EOI. */
  readonly openOrder = output<number>();

  protected readonly stateVariant = STATE_VARIANT;
  protected readonly stateLabel = STATE_LABEL;
  protected readonly budgetReason = signal('');

  protected readonly signerItems = computed<DropdownItem[]>(() =>
    this.signers().map(s => ({
      value: s.ssoId,
      label: `${s.name}${s.designation ? ` (${s.designation})` : ''}${s.canReceiveOtp ? '' : ' - no mobile number'}`,
      disabled: !s.canReceiveOtp
    })));

  constructor() {
    effect(() => this.budgetReason.set(this.order().budgetOverrunReason ?? ''));
  }

  protected reasonOf(applicationId: number): string | null {
    return this.order().exclusions.find(e => e.applicationId === applicationId)?.reason ?? null;
  }

  protected label(action: string): string {
    return timelineLabel(action);
  }

  protected dateTime(iso: string | null): string {
    return formatDateTime(iso);
  }

  protected count(v: number): string {
    return formatCount(v);
  }

  protected money(v: number | null): string {
    return formatAmount(v);
  }
}
