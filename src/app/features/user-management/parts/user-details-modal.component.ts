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
<<<<<<< HEAD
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
            <span class="mt-0.5 inline-flex items-center w-fit px-2.5 py-0.5 rounded-full text-xs font-medium"
=======
    <app-action-modal
      [isOpen]="isOpen()"
      [showCloseButton]="true"
      [closeOnBackdrop]="true"
      [showAccentBar]="false"
      primaryLabel=""
      secondaryLabel=""
      size="md"
      (secondaryAction)="closed.emit()"
      (close)="closed.emit()"
    >
      <h2 class="m-0 text-[#0B2A6B] text-[18px] font-semibold leading-6 tracking-tight">
        User Details - {{ user()?.username }}
      </h2>
      @if (user(); as u) {
        <div class="mt-4 font-sans text-[13px] grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
          <div>
            <span class="text-slate-500 font-medium block text-xs">User ID</span>
            <span class="tabular-nums font-semibold text-slate-800">{{ u.userId }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">Username</span>
            <span class="font-semibold text-slate-800">{{ u.username }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">SSO ID</span>
            <span class="tabular-nums text-slate-800">{{ u.ssoId }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">User Type</span>
            <span class="font-medium text-slate-800">{{ u.userType }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">Role Type</span>
            <span class="font-semibold text-brand">{{ roleTypeLabel(u.roleType) }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">Designation</span>
            <span class="text-slate-800">{{ u.designation || 'N/A' }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">Scheme Name</span>
            <span class="text-slate-800">{{ u.schemeName || u.schemeDepartment || 'N/A' }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">District</span>
            <span class="text-slate-800">{{ u.districtName }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">Block Name</span>
            <span class="text-slate-800">{{ u.blockName || 'All Blocks' }}</span>
          </div>
          <div>
            <span class="text-slate-500 font-medium block text-xs">Status</span>
            <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold"
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
              [ngClass]="u.schemeStatus === 'Active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'">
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
