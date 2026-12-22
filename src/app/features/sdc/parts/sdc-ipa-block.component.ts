import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DetailFieldComponent, SectionCardComponent, TableColumn, TableComponent } from '../../../shared';
import { formatNumber } from '../../orders/order-api';
import { SdcCourse, SdcIpaBlock } from '../api/sdc-api.models';

/** The read-only block above an SDC: the published IPA, its district + sector slot and the slot's courses. */
@Component({
  selector: 'app-sdc-ipa-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DetailFieldComponent, SectionCardComponent, TableComponent],
  template: `
    @if (ipa(); as b) {
      <app-section-card [title]="'IPA ' + b.ipaNo + ' (' + b.seqLabel + ')'">
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
          <app-detail-field label="Company" [value]="b.agencyName + ' · ' + b.applicationNo" />
          <app-detail-field label="EOI" [value]="b.eoiRefNo" />
          <app-detail-field label="Scheme" [value]="b.schemeName" />
          <app-detail-field label="Financial Year" [value]="b.financialYear" />
          <app-detail-field label="District" [value]="b.districtName" />
          <app-detail-field label="Sector" [value]="b.sectorName" />
          <app-detail-field label="Training Target" [value]="num(b.trainingTarget)" />
          <app-detail-field label="Sanction Order" [value]="b.sanctionOrderNo" />
        </div>
        @if (b.courses.length) {
          <div class="mt-4">
            <app-table [columns]="columns" [data]="b.courses" itemUnit="courses" [customTemplates]="{}" />
          </div>
        }
      </app-section-card>
    }
  `
})
export class SdcIpaBlockComponent {
  readonly ipa = input<SdcIpaBlock | null>(null);

  readonly columns: TableColumn<SdcCourse>[] = [
    { key: 'courseName', label: 'Course', cellClass: 'min-w-[180px]' },
    { key: 'courseCode', label: 'Code', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'hoursLabel', label: 'Duration' },
    { key: 'residential', label: 'R/NR', align: 'center' },
    { key: 'traineesPerBatch', label: 'Trainees / Batch', align: 'right' },
    { key: 'cycles', label: 'Cycles', align: 'right' },
    { key: 'target', label: 'Target', align: 'right' }
  ];

  num(v: number): string {
    return formatNumber(v);
  }
}
