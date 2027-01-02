import { Component, input, output } from '@angular/core';
import { ButtonComponent, IconComponent, SwitchComponent } from '../../../shared';
import { SchemeTender } from '../tenders.models';
import { isEditDisabled } from './tenders-page.util';

/**
 * Action cell of the active-schemes table: View, plus (for super admins)
 * Add Committee, Edit, and Active/Inactive toggle.
 * Displays clean icon-only buttons with descriptive tooltips.
 */
@Component({
  selector: 'app-scheme-row-actions',
  standalone: true,
  imports: [ButtonComponent, IconComponent, SwitchComponent],
  host: { class: 'block' },
  template: `
    <div class="flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap">
      <!-- View Button -->
      <button
        appButton
        variant="ghost"
        size="sm"
        iconOnly
        type="button"
        (click)="$event.stopPropagation(); viewScheme.emit(item())"
        title="View"
        aria-label="View"
      >
        <app-icon name="eye" size="sm" />
      </button>

      @if (showsContinue(item())) {
        <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>
        <!-- Continue Button -->
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          type="button"
          (click)="$event.stopPropagation(); resumeScheme.emit(item())"
          title="Continue Application"
          aria-label="Continue Application"
        >
          <app-icon name="arrow-right" size="sm" [stroke]="2" />
        </button>
      }

      @if (showsManagement(item())) {
        <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>

        <!-- Create Committee Button (Super Admin Only) -->
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          type="button"
          [disabled]="!canCreateCommittee(item())"
          (click)="$event.stopPropagation(); canCreateCommittee(item()) ? manageCommittee.emit(item()) : null"
          [title]="getCommitteeTooltip(item())"
          aria-label="Create Committee"
          class="relative"
        >
          <app-icon name="users-committee" size="sm" [stroke]="2" />
          @if (committeeCount(item()) > 0) {
            <span class="absolute -top-1 -right-1 px-1 min-w-[14px] h-[14px] leading-[14px] text-center rounded-full text-[9px] font-bold bg-[#7C0E44] text-white">
              {{ committeeCount(item()) }}
            </span>
          }
        </button>

        <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>

        <!-- Edit Button -->
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          type="button"
          [disabled]="!canEdit(item())"
          (click)="$event.stopPropagation(); canEdit(item()) ? editScheme.emit(item()) : null"
          [title]="editTooltip(item())"
          aria-label="Edit"
        >
          <app-icon name="edit" size="sm" />
        </button>

        <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>

        <!-- Active / Inactive Toggle -->
        <div
          class="inline-flex items-center"
          [title]="!canToggle(item()) ? (item().isFrozen ? 'Scheme is frozen: applications have been submitted' : 'You cannot change the status') : (item().isActive === false ? 'Status: Inactive (Click to activate)' : 'Status: Active (Click to deactivate)')"
          (click)="$event.stopPropagation();"
        >
          <app-switch
            color="status"
            [checked]="item().isActive !== false"
            [disabled]="!canToggle(item())"
            [label]="item().isActive === false ? 'Inactive' : 'Active'"
            (toggled)="canToggle(item()) ? toggleActive.emit(item()) : null"
          />
        </div>
      }
    </div>
  `
})
export class SchemeRowActionsComponent {
  readonly item = input.required<SchemeTender>();
  readonly isSuperAdmin = input(false);
  /** The applicant has started, but not submitted, an application for this scheme. */
  readonly hasPendingApplication = input(false);

  readonly viewScheme = output<SchemeTender>();
  readonly resumeScheme = output<SchemeTender>();
  readonly manageCommittee = output<SchemeTender>();
  readonly editScheme = output<SchemeTender>();
  readonly toggleActive = output<SchemeTender>();

  /**
   * The row's backend actions (view, edit, committee, status) decide the buttons. A row without actions (applicants'
   * open notices, or an older backend) falls back to the earlier flags.
   */
  private allows(item: SchemeTender, name: string): boolean | null {
    return item.actions ? !!item.actions[name] : null;
  }

  /** Continue Application: the backend's "continue" action (the caller's draft), or a draft saved in this browser. */
  protected showsContinue(item: SchemeTender): boolean {
    if (this.isSuperAdmin()) return false;
    return !!item.actions?.['continue'] || this.hasPendingApplication();
  }

  /** Committee, Edit and the status switch: shown when the backend offers any of them on the row. */
  protected showsManagement(item: SchemeTender): boolean {
    if (item.actions) return ['edit', 'committee', 'status'].some(a => !!item.actions![a]) || this.isSuperAdmin();
    return this.isSuperAdmin();
  }

  protected canEdit(item: SchemeTender): boolean {
    return this.allows(item, 'edit') ?? !isEditDisabled(item);
  }

  protected canToggle(item: SchemeTender): boolean {
    return this.allows(item, 'status') ?? !item.isFrozen;
  }

  protected committeeCount(item: SchemeTender): number {
    return item.committeeCount ?? (item.committeeMembers?.length || 0) + (item.committeeApprover ? 1 : 0);
  }

  /** The backend offers Create Committee once the EOI has closed. */
  protected canCreateCommittee(item: SchemeTender): boolean {
    return this.allows(item, 'committee') ?? !!item.canCreateCommittee;
  }

  /** Edit follows the backend's isEditable (scheduled or closed, not open) and is permanently disabled once a committee is created. */
  protected editTooltip(item: SchemeTender): string {
    if (!this.canEdit(item)) {
      if (this.committeeCount(item) > 0) {
        return item.editDisabledReason || 'A committee has already been created for this EOI, so it can no longer be edited.';
      }
      return item.editDisabledReason || 'This EOI cannot be edited now.';
    }
    return item.requiresCorrigendum ? 'Edit (a corrigendum is required: the EOI has closed)' : 'Edit';
  }

  protected getCommitteeTooltip(item: SchemeTender): string {
    if (!this.canCreateCommittee(item)) return item.committeeDisabledReason || 'The committee can be created once the EOI has closed.';
    const count = this.committeeCount(item);
    if (count > 0) {
      return `Create Committee (${count} member${count > 1 ? 's' : ''} assigned)`;
    }
    return 'Create Committee';
  }
}
