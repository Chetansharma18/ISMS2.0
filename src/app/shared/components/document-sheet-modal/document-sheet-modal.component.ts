import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { AppPopupComponent } from '../../ui/popup/components/app-popup.component';
import type { PopupActionConfig } from '../../ui/popup/models/popup-config.model';

/**
 * Full-screen overlay hosting a large printable document sheet, backed by `<app-popup>`.
 *
 * Content projection:
 *  - default slot: the document body (rendered inside the scrollable sheet area)
 *  - `ngProjectAs="[sheetFooter]"`: optional footer actions (rendered when `showFooter` is true)
 */
@Component({
  selector: 'app-document-sheet-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppPopupComponent],
  template: `
    <app-popup
      [open]="isOpen()"
      [title]="title()"
      [description]="subtitle()"
      mode="document-preview"
      size="expanded"
      [showClose]="true"
      [closeOnBackdrop]="true"
      [primaryAction]="primaryBtn()"
      [secondaryAction]="printLabel() ? { label: 'Close', variant: 'secondary' } : null"
      (primaryClick)="onPrimary()"
      (secondaryClick)="close.emit()"
      (close)="close.emit()"
    >
      <div
        [attr.id]="contentId()"
        class="p-2 sm:p-4 space-y-4 text-[#111827] font-serif leading-relaxed text-xs sm:text-sm bg-white print:p-0"
      >
        <ng-content></ng-content>
      </div>

      @if (showFooter()) {
        <ng-container popupFooter>
          <ng-content select="[sheetFooter]"></ng-content>
        </ng-container>
      }
    </app-popup>
  `
})
export class DocumentSheetModalComponent {
  readonly isOpen = input(false);
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly printLabel = input('');
  readonly maxWidthClass = input('max-w-6xl');
  readonly panelClass = input('rounded-lg');
  readonly toolbarClass = input('py-3');
  readonly showFooter = input(false);
  readonly contentId = input<string | null>(null);

  readonly print = output<void>();
  readonly close = output<void>();

  protected readonly primaryBtn = computed<PopupActionConfig>(() =>
    this.printLabel()
      ? { label: this.printLabel(), variant: 'primary' }
      : { label: 'Close', variant: 'primary' }
  );

  protected onPrimary(): void {
    if (this.printLabel()) {
      this.print.emit();
    } else {
      this.close.emit();
    }
  }
}
