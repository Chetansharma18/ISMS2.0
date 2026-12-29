import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgClass } from '@angular/common';
import { DetailFieldComponent, SubPageComponent } from '../../../shared';
import { UserManagementItem } from '../../../core/models/user-management.model';
import { roleTypeLabel } from '../user-management.util';

@Component({
  selector: 'app-user-details-modal',
  standalone: true,
  imports: [NgClass, DetailFieldComponent, SubPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isOpen() && user(); as u) {
      <app-sub-page
        [wrapped]="false"
        [title]="'User Details - ' + u.username"
        [subtitle]="u.ssoId"
        [tabularSubtitle]="true"
        backLabel="Back to Users"
        (back)="closed.emit()"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
          <app-detail-field label="User ID" [value]="u.userId" [tabular]="true" />
          <app-detail-field label="Username" [value]="u.username" />
          <app-detail-field label="SSO ID" [value]="u.ssoId" [tabular]="true" />
          <app-detail-field label="User Type" [value]="u.userType" />
          <app-detail-field label="Role Type" [value]="roleTypeLabel(u.roleType)" />
          <app-detail-field label="Designation" [value]="u.designation || 'N/A'" />
          <app-detail-field label="Scheme Name" [value]="u.schemeName || u.schemeDepartment || 'N/A'" />
          <app-detail-field label="District" [value]="u.districtName" />
          <app-detail-field label="Block Name" [value]="u.blockName || 'All Blocks'" />
          <app-detail-field label="Status">
            <span class="mt-0.5 inline-flex items-center justify-center w-fit px-3 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap"
              [ngClass]="u.schemeStatus === 'Active' ? 'bg-[#16A34A] text-white border-[#15803D]' : 'bg-[#DC2626] text-white border-[#B91C1C]'">
              {{ u.schemeStatus }}
            </span>
          </app-detail-field>
          @if (u.schemeStatus === 'Blacklisted') {
            @if (u.blacklistScheme) {
              <app-detail-field label="Blacklist Scheme" [value]="u.blacklistScheme" tone="danger" />
            }
            @if (u.blacklistDuration) {
              <app-detail-field label="Blacklist Duration" [value]="u.blacklistDuration" [tabular]="true" tone="danger" />
            }
            @if (u.blacklistRemarks) {
              <app-detail-field label="Blacklist Remarks" [value]="u.blacklistRemarks" [span]="3" tone="danger" />
            }
          }
        </div>
      </app-sub-page>
    }
  `
})
export class UserDetailsModalComponent {
  readonly isOpen = input.required<boolean>();
  readonly user = input<UserManagementItem | null>(null);
  readonly closed = output<void>();

  protected readonly roleTypeLabel = roleTypeLabel;
}
