import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { AccountField } from '../profile-view.util';

/** The account details of GET /auth/me. */
@Component({
  selector: 'app-profile-account-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent, LoaderComponent],
  host: { class: 'block' },
  template: `
    @if (loading() && fields().length === 0) {
      <div class="rounded-[12px] border border-[#E2E4E8] bg-white p-5 sm:p-6">
        <app-loader activity="detail-page" scope="section" text="Loading your profile..." />
      </div>
    } @else if (fields().length === 0) {
      <div class="rounded-[12px] border border-[#E2E4E8] bg-white p-5 sm:p-6">
        <app-empty-state title="No data found" />
      </div>
    } @else {
      <section class="rounded-[12px] border border-[#E2E4E8] bg-white overflow-hidden font-sans">
        <div class="px-5 py-4 sm:px-6 border-b border-[#EEF0F2] bg-white">
          <h2 class="text-base sm:text-[17px] font-bold tracking-tight text-[#7C0E44]">
            Account information
          </h2>
          <p class="mt-0.5 text-xs sm:text-[13px] text-[#625663]">
            Personal and contact details.
          </p>
        </div>

        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5 p-5 sm:p-6">
          @for (f of fields(); track f.label) {
            <div class="min-w-0">
              <dt class="text-[12.5px] font-normal text-[#625663]">{{ f.label }}</dt>
              <dd class="mt-1 text-[14px] font-medium text-[#25212A] break-words leading-5">{{ f.value }}</dd>
            </div>
          }
        </dl>
      </section>
    }
  `
})
export class ProfileAccountCardComponent {
  readonly fields = input<AccountField[]>([]);
  readonly roleLabel = input('');
  readonly loading = input(false);
}
