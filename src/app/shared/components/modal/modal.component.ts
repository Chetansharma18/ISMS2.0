import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output
} from '@angular/core';
import { AppPopupComponent } from '../../ui/popup/components/app-popup.component';
import { normalizePopupSize } from '../../ui/popup/models/popup-config.model';

export type ModalSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

/**
 * Standardized dialog wrapper backed by the centralized `<app-popup>` infrastructure.
 * Preserves existing `<app-modal>` bindings while enforcing one enterprise header, body, footer,
 * focus trap, Escape/backdrop handling, and global portal stacking.
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppPopupComponent],
  host: {
    '[attr.title]': 'null'
  },
  template: `
    <app-popup
      [open]="true"
      [title]="title()"
      [description]="subtitle()"
      [size]="normalizedSize()"
      [showClose]="true"
      [closeOnBackdrop]="closeOnBackdrop()"
      [secondaryAction]="showClose() ? { label: 'Cancel', variant: 'secondary' } : null"
      (close)="close.emit()"
    >
      <ng-content />
      <ng-container popupFooter>
        <ng-content select="[modalFooter]" />
      </ng-container>
    </app-popup>
  `
})
export class ModalComponent {
  readonly title = input('');
  readonly subtitle = input('');
  readonly size = input<ModalSize>('md');
  readonly widthOverride = input('');
  /** Shows a "Cancel" button in the footer that emits `close`. */
  readonly showClose = input(true);
  readonly closeOnBackdrop = input(true);
  readonly scrollBody = input(false);

  readonly close = output<void>();

  protected readonly normalizedSize = computed(() => {
    const override = this.widthOverride();
    if (override) {
      if (override.includes('360') || override.includes('400') || override.includes('420') || override.includes('440')) {
        return 'sm';
      }
      if (override.includes('720') || override.includes('880')) return 'lg';
      if (override.includes('960') || override.includes('1120')) return 'xl';
      if (override.includes('1200') || override.includes('1280')) return 'expanded';
      return 'md';
    }
    return normalizePopupSize(this.size());
  });
}
