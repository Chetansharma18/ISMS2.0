import { Component, computed, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, DocTableDirective, IconComponent, InputDirective } from '../../../shared';
import type { IpaCourseOption, IpaOptions } from '../ipa.models';
import { BatchSizeOf, IpaLineForm, clearFees, inr, lineBudget, lineCostPerBatch, lineCostPerTrainee, totals } from '../ipa.util';

/**
 * The approved-course table of an IPA, in the layout of the printed IPA: the agency and its SDC address across the
 * top, one row per batch (district, sector and course from the masters), totals below. C, H and days are read-only:
 * the server fills them from Finance Master for the chosen course, R/NR and R.Cat when the draft is saved. Target of a
 * row = trainees per batch x cycles. Edits the parent's rows in place (default change detection).
 */
@Component({
  selector: 'app-ipa-course-lines',
  standalone: true,
  imports: [FormsModule, ButtonComponent, DocTableDirective, IconComponent, InputDirective],
  host: { class: 'block' },
  template: `
    <!-- ui-guard-allow: printed official letter (IPA) keeps its serif font, as the rest of the IPA sheet -->
    <div class="my-4 font-serif overflow-x-auto">
      <table appDocTable class="w-full min-w-[1000px] table-fixed text-center border-collapse text-[9px] leading-tight">
        <thead>
          <tr>
            <th colspan="16" class="p-1 border border-slate-900 font-bold">
              <input appInput variant="plain" aria-label="Name of the agency" [ngModel]="piaName()" (ngModelChange)="piaName.set($event)" class="w-full text-center font-bold text-[10px]" />
              <div class="flex items-center justify-center gap-1">
                <span class="shrink-0">Add.-</span>
                <input appInput variant="plain" aria-label="Address of the SDC" [ngModel]="sdcAddress()" (ngModelChange)="sdcAddress.set($event)" class="min-w-0 flex-1 text-center font-bold" />
              </div>
            </th>
          </tr>
          <tr class="font-bold">
            <th class="p-0.5 border border-slate-900 w-[3%]">S. No.</th>
            <th class="p-0.5 border border-slate-900 w-[8%]">District</th>
            <th class="p-0.5 border border-slate-900 w-[8%]">Sector</th>
            <th class="p-0.5 border border-slate-900 w-[12%]">Course Name</th>
            <th class="p-0.5 border border-slate-900 w-[6.5%]">Course Code</th>
            <th class="p-0.5 border border-slate-900 w-[4%]">Days</th>
            <th class="p-0.5 border border-slate-900 w-[6%]">Hrs</th>
            <th class="p-0.5 border border-slate-900 w-[6%]">Min. Qual.</th>
            <th class="p-0.5 border border-slate-900 w-[3.5%]">Course Cat.</th>
            <th class="p-0.5 border border-slate-900 w-[5%]">R/NR</th>
            <th class="p-0.5 border border-slate-900 w-[4%]">R. Cat.</th>
            <th class="p-0.5 border border-slate-900 w-[8%]">Cost Per Trainee (C / H / T)</th>
            <th class="p-0.5 border border-slate-900 w-[5%]">Approved Trainees / batch</th>
            <th class="p-0.5 border border-slate-900 w-[7%]">Cost Per Batch</th>
            <th class="p-0.5 border border-slate-900 w-[4%]">Cycles</th>
            <th class="p-0.5 border border-slate-900 w-[7%]">Total Budget</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.key; let i = $index) {
            <tr class="align-middle group">
              <td class="p-0.5 border border-slate-900">
                <span class="block">{{ i + 1 }}</span>
                <button appButton variant="ghost" size="sm" iconOnly type="button" class="print:hidden" aria-label="Delete row" title="Delete row" (click)="removeRow.emit(i)">
                  <app-icon name="close" size="xs" />
                </button>
              </td>
              <td class="p-0.5 border border-slate-900">
                <select appInput variant="plain" aria-label="District" class="w-full text-center" [(ngModel)]="row.districtId">
                  <option [ngValue]="null">-</option>
                  @for (d of options()?.districts ?? []; track d.id) { <option [ngValue]="d.id">{{ d.name }}</option> }
                </select>
              </td>
              <td class="p-0.5 border border-slate-900">
                <select appInput variant="plain" aria-label="Sector" class="w-full text-center" [(ngModel)]="row.sectorId">
                  <option [ngValue]="null">-</option>
                  @for (s of options()?.sectors ?? []; track s.id) { <option [ngValue]="s.id">{{ s.name }}</option> }
                </select>
              </td>
              <td class="p-0.5 border border-slate-900 font-bold">
                <select appInput variant="plain" aria-label="Course from the Course Master" class="w-full text-center font-bold" [ngModel]="row.courseId" (ngModelChange)="chooseCourse(row, $event)">
                  <option [ngValue]="null">Choose the course</option>
                  @for (c of coursesFor(row.sectorId); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
                </select>
              </td>
              <td class="p-0.5 border border-slate-900 tabular-nums">{{ row.courseCode || '-' }}</td>
              <td class="p-0.5 border border-slate-900 tabular-nums" title="From Course Master">{{ row.durationDays ?? courseDays(row) ?? '-' }}</td>
              <td class="p-0.5 border border-slate-900">{{ row.hoursLabel || '-' }}</td>
              <td class="p-0.5 border border-slate-900"><textarea appInput variant="plain" rows="1" aria-label="Minimum qualification" placeholder="*As per MC" class="w-full text-center resize-none field-sizing-content" [(ngModel)]="row.minEducation"></textarea></td>
              <td class="p-0.5 border border-slate-900">{{ row.courseCategory || '-' }}</td>
              <td class="p-0.5 border border-slate-900">
                <select appInput variant="plain" aria-label="Residential or non-residential" class="w-full text-center font-bold" [ngModel]="row.residential" (ngModelChange)="row.residential = $event; clearFees(row)">
                  <option value="NR">NR</option>
                  <option value="R">R</option>
                </select>
              </td>
              <td class="p-0.5 border border-slate-900">
                @if (row.residential === 'R') {
                  <input appInput variant="plain" aria-label="Residential category" class="w-full text-center font-bold" [ngModel]="row.residentialCategory" (ngModelChange)="row.residentialCategory = $event; clearFees(row)" />
                } @else { NA }
              </td>
              <td class="p-0.5 border border-slate-900 text-left tabular-nums" title="From Finance Master; filled when the draft is saved">
                @if (row.costC === null) {
                  <span class="block text-center text-slate-500">After save</span>
                } @else {
                  <span class="block">C- {{ inr(row.costC) }}</span>
                  <span class="block">H- {{ row.residential === 'R' ? inr(row.costH ?? 0) : 'NA' }}</span>
                  <span class="block font-bold">T- {{ inr(costPerTrainee(row)) }}</span>
                }
              </td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" type="number" min="0" [max]="batchSizeOf()(row)" aria-label="Approved trainees per batch" class="w-full text-center" [(ngModel)]="row.traineesPerBatch" /></td>
              <td class="p-0.5 border border-slate-900 tabular-nums">{{ inr(costPerBatch(row)) }}</td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" type="number" min="0" aria-label="Cycles" class="w-full text-center" [(ngModel)]="row.cycles" /></td>
              <td class="p-0.5 border border-slate-900 tabular-nums">{{ inr(budget(row)) }}</td>
            </tr>
          }
          <tr class="font-bold">
            <td colspan="12" class="p-1 border border-slate-900 text-left">Total (target {{ inr(sum().target) }})</td>
            <td class="p-1 border border-slate-900 tabular-nums">{{ inr(sum().trainees) }}</td>
            <td class="p-1 border border-slate-900 tabular-nums">{{ inr(sum().costPerBatch) }}</td>
            <td class="p-1 border border-slate-900 tabular-nums">{{ inr(sum().cycles) }}</td>
            <td class="p-1 border border-slate-900 tabular-nums">{{ inr(sum().budget) }}</td>
          </tr>
        </tbody>
      </table>
      <div class="mt-2 flex items-center justify-between gap-3 font-sans print:hidden">
        <span class="text-[11px] text-slate-500">C, H and days come from Finance Master for the chosen course, R/NR and R.Cat. Each row is one batch of its course's trainees per batch (Finance Master); only the last row may be shorter.</span>
        <button appButton variant="outline" size="sm" type="button" (click)="addRow.emit()">
          <app-icon name="plus" size="sm" />
          <span>Add Batch Row</span>
        </button>
      </div>
    </div>
  `
})
export class IpaCourseLinesComponent {
  readonly rows = input.required<IpaLineForm[]>();
  readonly options = input<IpaOptions | null>(null);
  /** A row's trainees per batch: its course's (Course Finance), else 30. */
  readonly batchSizeOf = input<BatchSizeOf>(() => 30);
  readonly piaName = model('');
  readonly sdcAddress = model('');
  readonly addRow = output<void>();
  readonly removeRow = output<number>();

  protected readonly inr = inr;
  protected readonly clearFees = clearFees;
  protected readonly costPerTrainee = lineCostPerTrainee;
  protected readonly costPerBatch = lineCostPerBatch;
  protected readonly budget = lineBudget;
  // Read on every check: the rows are edited in place.
  protected sum = () => totals(this.rows());

  private readonly courses = computed(() => this.options()?.courses ?? []);

  protected coursesFor(sectorId: number | null): IpaCourseOption[] {
    const all = this.courses();
    return sectorId ? all.filter(c => c.sectorId === sectorId || c.sectorId === null) : all;
  }

  /** The course's days for the row's R/NR (Course Master), shown before the server fills the row on save. */
  protected courseDays(row: IpaLineForm): number | null {
    const course = this.courses().find(c => c.id === row.courseId);
    return (row.residential === 'R' ? course?.daysResidential : course?.daysNonResidential) ?? null;
  }

  /** A Course Master course fills the name, code and hours; its fees come with the next save. */
  protected chooseCourse(row: IpaLineForm, courseId: number | null): void {
    row.courseId = courseId;
    clearFees(row);
    const course = this.courses().find(c => c.id === courseId);
    if (!course) return;
    row.courseName = course.name;
    row.courseCode = course.code;
    row.courseCategory = course.category ?? '';
    row.hoursLabel = course.hoursLabel ?? '';
    row.durationHours = course.durationHours;
    row.ojtHours = course.ojtHours ?? null;
    if (!row.minEducation.trim()) row.minEducation = course.minQualification ?? '*As per MC';
    if (!row.sectorId && course.sectorId) row.sectorId = course.sectorId;
  }
}
