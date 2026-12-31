import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, IconComponent, PageHeaderComponent } from '../../../shared';

export const CONFIGURE_EOI_TITLE = 'Configure EOI';

/**
 * Page header of the EOI list: "Configure EOI" with the Configure New EOI button for administrators, else "Active EOI".
 * The description under the title is the backend's (the screen's TableList description, see app-page-header).
 */
@Component({
  selector: 'app-schemes-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, PageHeaderComponent, ButtonComponent, IconComponent],
  host: {
    class: 'block',
    '[attr.title]': 'null'
  },
  template: `
    <!-- Themed Header Bar via Reusable PageHeaderComponent with Rajasthan Banner -->
    <app-page-header
      [title]="title()"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: title() }]"
      [searchable]="false"
    >
      @if (isSuperAdmin()) {
        <button
          appButton
          size="sm"
          type="button"
          (click)="configureEoi.emit()"
          title="Configure New EOI"
          aria-label="Configure New EOI"
          class="shrink-0"
        >
          <app-icon name="plus" size="sm" />
          <span>Configure New EOI</span>
        </button>
      }
    </app-page-header>
  `
})
export class SchemesHeaderComponent {
  readonly searchQuery = model<string>('');
  readonly isSuperAdmin = input(false);
  readonly suggestions = input<string[]>([]);

  /** EOI configuration (administrators) or the applicants' list of open EOIs. */
  protected readonly title = computed(() => (this.isSuperAdmin() ? CONFIGURE_EOI_TITLE : 'Active EOI'));
  readonly searchChange = output<string>();
  readonly configureEoi = output<void>();
}
