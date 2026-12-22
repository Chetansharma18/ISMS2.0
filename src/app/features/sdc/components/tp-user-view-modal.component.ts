import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import {
  DetailFieldComponent,
  FormSectionComponent,
  SubPageComponent,
  TableColumn,
  TableComponent
} from '../../../shared';
import { TpAssignment, TpUserRow } from '../utils/tp-users.util';

/** The details of a user the partner created, and every SDC or batch the user is assigned to. */
@Component({
  selector: 'app-tp-user-view-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DetailFieldComponent, FormSectionComponent, SubPageComponent, TableComponent],
  template: `
    @let u = user();
    <app-sub-page
      title="User Details"
      [subtitle]="u.role + ' • ' + u.ssoId"
      backLabel="Back to User Management"
      (back)="closed.emit()"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
        <app-detail-field label="Name" [value]="u.name" />
        <app-detail-field label="SSO ID" [value]="u.ssoId" [tabular]="true" />
        <app-detail-field label="Role" [value]="u.role" />
        <app-detail-field label="Mobile No." [value]="u.mobile || '-'" [tabular]="true" />
        <app-detail-field label="E-mail" [value]="u.email || '-'" />
        <app-detail-field label="Designation" [value]="u.designation || '-'" />
        @if (u.role === 'Faculty') {
          <app-detail-field label="Trainer Type" [value]="u.trainerType || '-'" />
          <app-detail-field label="Qualification / Experience" [value]="u.qualification || '-'" [span]="2" />
        }
        <app-detail-field label="Assigned On" [value]="u.assignedOn || '-'" />
      </div>

      <app-form-section class="block" [title]="(u.role === 'Center Head' ? 'Center' : 'Batches') + ' (' + u.assignments.length + ')'">
        <app-table [columns]="columns" [data]="u.assignments" emptyMessage="Not assigned to anything." />
      </app-form-section>
    </app-sub-page>
  `
})
export class TpUserViewModalComponent {
  readonly user = input.required<TpUserRow>();
  readonly closed = output<void>();

  protected readonly columns: TableColumn<TpAssignment>[] = [
    { key: '$index', label: 'S.No', type: 'number', align: 'center', width: 'w-12' },
    { key: 'label', label: 'Assigned To', width: 'min-w-[200px]' },
    { key: 'detail', label: 'Details', width: 'min-w-[260px]' },
    { key: 'status', label: 'Status', width: 'min-w-[130px]' }
  ];
}
