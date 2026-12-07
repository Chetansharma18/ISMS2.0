import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

export type LoaderVariant = 'fullscreen' | 'content' | 'compact' | 'inline';

@Component({
  selector: 'app-loader',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div
      class="app-loader"
      [class.app-loader--fullscreen]="variant === 'fullscreen'"
      [class.app-loader--content]="variant === 'content'"
      [class.app-loader--compact]="variant === 'compact'"
      [class.app-loader--inline]="variant === 'inline'"
      [class.min-h-[160px]]="centered && variant === 'content'"
      role="status"
      aria-live="polite"
      [attr.aria-label]="text || 'Loading'"
    >
      <div
        class="signature-wave"
        [class.signature-wave--light]="color === '#FFFFFF' || color === 'white'"
        aria-hidden="true"
      >
        @for (bar of bars; track bar) {
          <span></span>
        }
      </div>
    </div>
  `
})
export class LoaderComponent {
  @Input() variant: LoaderVariant = 'content';
  @Input() text: string = '';
  @Input() textClass: string = '';
  @Input() subtext: string = '';
  @Input() url: string = '';
  @Input() size: 'sm' | 'md' | 'lg' | 'xl' = 'md';
  @Input() color: string = '#7C0E44';
  @Input() centered: boolean = true;

  get bars(): number[] {
    const count =
      this.variant === 'fullscreen'
        ? 9
        : this.variant === 'inline'
          ? 3
          : 5;
    return Array.from({ length: count }, (_, i) => i);
  }
}
