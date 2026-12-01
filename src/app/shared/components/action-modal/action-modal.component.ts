import {
  Component,
  Input,
  Output,
  EventEmitter,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppPopupComponent } from '../../ui/popup/components/app-popup.component';
import { normalizePopupSize, type PopupActionConfig, type PopupSize } from '../../ui/popup/models/popup-config.model';

export type ActionModalSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

/**
 * Standardized action/confirmation modal wrapper backed by `<app-popup>`.
 * Preserves existing `<app-action-modal>` inputs and outputs while delegating layout,
 * portal stacking, focus management, and button standardization to `<app-popup>`.
 */
@Component({
  selector: 'app-action-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, AppPopupComponent],
  host: {
    '[attr.title]': 'null'
  },
  template: `
    <app-popup
      [open]="isOpen"
      [title]="title"
      [description]="description"
      [badge]="badge"
      [size]="resolvedPopupSize"
      [showClose]="true"
      [closeOnBackdrop]="closeOnBackdrop"
      [primaryAction]="resolvedPrimaryAction"
      [secondaryAction]="resolvedSecondaryAction"
      (primaryClick)="onPrimaryAction()"
      (secondaryClick)="onSecondaryAction()"
      (close)="onClose()"
    >
      <ng-content></ng-content>
    </app-popup>
  `
})
export class ActionModalComponent {
  @Input() isOpen = false;
  @Input() title = '';
  @Input() description = '';
  @Input() badge = '';
  @Input() primaryLabel = 'Confirm';
  @Input() secondaryLabel = 'Cancel';
  @Input() showPrimaryArrow = true;
  @Input() showAccentBar = false;
  @Input() accentBarClass = 'bg-navy';
  @Input() showCloseButton = false;
  @Input() showFooterDivider = true;
  @Input() size?: ActionModalSize;
  @Input() maxWidthClass = 'max-w-[490px]';
  @Input() closeOnBackdrop = true;
  @Input() disablePrimary = false;
  @Input() reverseButtons = false;
  @Input() scrollable = false;
  @Input() primaryVariant: 'primary' | 'success' | 'danger' = 'primary';

  @Output() primaryAction = new EventEmitter<void>();
  @Output() secondaryAction = new EventEmitter<void>();
  @Output() close = new EventEmitter<void>();

  get cancelLabel(): string {
    if (this.secondaryLabel) return this.secondaryLabel;
    if (!this.showCloseButton) return '';
    return /^(close|ok|done|cancel)$/i.test(this.primaryLabel.trim()) ? '' : 'Cancel';
  }

  get resolvedPopupSize(): PopupSize {
    if (this.size) {
      return normalizePopupSize(this.size);
    }
    const raw = this.maxWidthClass || '';
    if (raw.includes('max-w-sm') || raw.includes('max-w-md') || raw.includes('400') || raw.includes('440')) {
      return 'sm';
    }
    if (raw.includes('max-w-3xl') || raw.includes('max-w-4xl') || raw.includes('880') || raw.includes('720')) {
      return 'lg';
    }
    if (raw.includes('max-w-5xl') || raw.includes('max-w-6xl') || raw.includes('960') || raw.includes('1120')) {
      return 'xl';
    }
    if (raw.includes('max-w-7xl') || raw.includes('max-w-full') || raw.includes('1200') || raw.includes('1280')) {
      return 'expanded';
    }
    return 'md';
  }

  get resolvedPrimaryAction(): PopupActionConfig | null {
    if (!this.primaryLabel) return null;
    return {
      label: this.primaryLabel,
      variant: this.primaryVariant === 'danger' ? 'danger' : 'primary',
      disabled: this.disablePrimary
    };
  }

  get resolvedSecondaryAction(): PopupActionConfig | null {
    const label = this.cancelLabel;
    if (!label) return null;
    return {
      label,
      variant: 'secondary'
    };
  }

  onPrimaryAction(): void {
    this.primaryAction.emit();
  }

  onSecondaryAction(): void {
    this.secondaryAction.emit();
  }

  onClose(): void {
    this.close.emit();
  }
}
