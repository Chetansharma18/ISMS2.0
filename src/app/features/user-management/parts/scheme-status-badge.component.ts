import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-scheme-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (status() === 'Active') {
      <span class="inline-flex items-center justify-center px-3 py-0.5 rounded-full text-xs font-semibold bg-[#16A34A] text-white border border-[#15803D] select-none whitespace-nowrap">
        Active
      </span>
    } @else if (status() === 'Blacklisted') {
      <span class="inline-flex items-center justify-center px-3 py-0.5 rounded-full text-xs font-semibold bg-[#DC2626] text-white border border-[#B91C1C] select-none whitespace-nowrap">
        Blacklisted
      </span>
    } @else {
      <span class="inline-flex items-center justify-center px-3 py-0.5 rounded-full text-xs font-semibold bg-[#DC2626] text-white border border-[#B91C1C] select-none whitespace-nowrap">
        Inactive
      </span>
    }
  `
})
export class SchemeStatusBadgeComponent {
  readonly status = input<string | null | undefined>();
}
