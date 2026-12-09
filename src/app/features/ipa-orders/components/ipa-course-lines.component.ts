import { Component, computed, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, DocTableDirective, IconComponent, InputDirective } from '../../../shared';
import type { IpaCourseOption, IpaOptions } from '../ipa.models';
import { IpaLineForm, inr, lineBudget, lineCostPerBatch, lineCostPerTrainee, totals } from '../ipa.util';

/**
 * The approved-course table of an IPA, in the layout of the printed IPA: the agency and its SDC address across the
 * top, one row per course (district, sector and course from the masters), totals below. Target of a row = trainees
 * per batch x cycles. Edits the parent's rows in place (default change detection).
 */
@Component({
  selector: 'app-ipa-course-lines',
  standalone: true,
  imports: [FormsModule, ButtonComponent, DocTableDirective, IconComponent, InputDirective],
  host: { class: 'block' },
  template: `
    <!-- ui-guard-allow: printed official letter (IPA) keeps its serif font, as the rest of the IPA sheet -->
    <div class="my-4 font-serif overflow-x-auto">
      <table appDocTable class="w-full min-w-[1100px] table-fixed text-center border-collapse text-[9px] leading-tight">
        <thead>
          <tr>
            <th colspan="18" class="p-1 border border-slate-900 font-bold">
              <input appInput variant="plain" aria-label="Name of the agency" [ngModel]="piaName()" (ngModelChange)="piaName.set($event)" class="w-full text-center font-bold text-[10px]" />
              <div class="flex items-center justify-center gap-1">
                <span class="shrink-0">Add.-</span>
                <input appInput variant="plain" aria-label="Address of the SDC" [ngModel]="sdcAddress()" (ngModelChange)="sdcAddress.set($event)" class="min-w-0 flex-1 text-center font-bold" />
              </div>
            </th>
          </tr>
          <tr class="font-bold">
            <th class="p-0.5 border border-slate-900 w-[2.5%]">S. No.</th>
            <th class="p-0.5 border border-slate-900 w-[8%]">District</th>
            <th class="p-0.5 border border-slate-900 w-[8%]">Sector</th>
            <th class="p-0.5 border border-slate-900 w-[10%]">Course Name</th>
            <th class="p-0.5 border border-slate-900 w-[6.5%]">Course Code</th>
            <th class="p-0.5 border border-slate-900 w-[4%]">Days</th>
            <th class="p-0.5 border border-slate-900 w-[4%]">Hrs</th>
            <th class="p-0.5 border border-slate-900 w-[4%]">OJT (Yes/No)</th>
            <th class="p-0.5 border border-slate-900 w-[6%]">Min. Edu. Qualification</th>
            <th class="p-0.5 border border-slate-900 w-[5.5%]">Min. Job Entry Age</th>
            <th class="p-0.5 border border-slate-900 w-[3.5%]">R/NR</th>
            <th class="p-0.5 border border-slate-900 w-[3.5%]">R. Cat.</th>
            <th class="p-0.5 border border-slate-900 w-[9%]">Cost Per Trainee (C / H / Toolkit / T)</th>
            <th class="p-0.5 border border-slate-900 w-[4.5%]">Approved Trainees / batch</th>
            <th class="p-0.5 border border-slate-900 w-[6%]">Cost Per Batch</th>
            <th class="p-0.5 border border-slate-900 w-[4%]">Cycles</th>
            <th class="p-0.5 border border-slate-900 w-[6%]">Total Budget</th>
            <th class="p-0.5 border border-slate-900 w-[4%]">Per Day Hrs</th>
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
                <select appInput variant="plain" aria-label="Course from the Course Master" class="w-full text-center" [ngModel]="row.courseId" (ngModelChange)="chooseCourse(row, $event)">
                  <option [ngValue]="null">Other course</option>
                  @for (c of coursesFor(row.sectorId); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
                </select>
                <textarea appInput variant="plain" rows="1" aria-label="Course name" class="w-full text-center font-bold resize-none field-sizing-content" [(ngModel)]="row.courseName"></textarea>
              </td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" aria-label="Course code" class="w-full text-center tabular-nums" [(ngModel)]="row.courseCode" /></td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" type="number" min="0" aria-label="Duration in days" class="w-full text-center" [(ngModel)]="row.durationDays" /></td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" type="number" min="0" aria-label="Duration in hours" class="w-full text-center" [(ngModel)]="row.durationHours" /></td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" aria-label="OJT" class="w-full text-center" [(ngModel)]="row.ojt" /></td>
              <td class="p-0.5 border border-slate-900"><textarea appInput variant="plain" rows="1" aria-label="Minimum education" class="w-full text-center resize-none field-sizing-content" [(ngModel)]="row.minEducation"></textarea></td>
              <td class="p-0.5 border border-slate-900"><textarea appInput variant="plain" rows="1" aria-label="Minimum age" class="w-full text-center resize-none field-sizing-content" [(ngModel)]="row.minAge"></textarea></td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" aria-label="Residential or non-residential" class="w-full text-center font-bold" [(ngModel)]="row.residential" /></td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" aria-label="Residential category" class="w-full text-center font-bold" [(ngModel)]="row.residentialCategory" /></td>
              <td class="p-0.5 border border-slate-900 text-left">
                <label class="flex items-center gap-0.5">C <input appInput variant="plain" type="number" min="0" aria-label="Cost of the course" class="w-full text-center" [(ngModel)]="row.costC" /></label>
                <label class="flex items-center gap-0.5">H <input appInput variant="plain" type="number" min="0" aria-label="Cost of the hostel" class="w-full text-center" [(ngModel)]="row.costH" /></label>
                <label class="flex items-center gap-0.5">Kit <input appInput variant="plain" aria-label="Toolkit" class="w-full text-center" [(ngModel)]="row.toolkit" /></label>
                <span class="block font-bold text-center">T: {{ inr(costPerTrainee(row)) }}</span>
              </td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" type="number" min="0" aria-label="Approved trainees per batch" class="w-full text-center" [(ngModel)]="row.traineesPerBatch" /></td>
              <td class="p-0.5 border border-slate-900 tabular-nums">{{ inr(costPerBatch(row)) }}</td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" type="number" min="0" aria-label="Cycles" class="w-full text-center" [(ngModel)]="row.cycles" /></td>
              <td class="p-0.5 border border-slate-900 tabular-nums">{{ inr(budget(row)) }}</td>
              <td class="p-0.5 border border-slate-900"><input appInput variant="plain" type="number" min="0" max="24" aria-label="Per day training hours" class="w-full text-center" [(ngModel)]="row.perDayHours" /></td>
            </tr>
          }
          <tr class="font-bold">
            <td colspan="13" class="p-1 border border-slate-900 text-left">Total (target {{ inr(sum().target) }})</td>
            <td class="p-1 border border-slate-900 tabular-nums">{{ inr(sum().trainees) }}</td>
            <td class="p-1 border border-slate-900 tabular-nums">{{ inr(sum().costPerBatch) }}</td>
            <td class="p-1 border border-slate-900 tabular-nums">{{ inr(sum().cycles) }}</td>
            <td class="p-1 border border-slate-900 tabular-nums">{{ inr(sum().budget) }}</td>
            <td class="p-1 border border-slate-900"></td>
          </tr>
        </tbody>
      </table>
      <div class="mt-2 flex justify-end font-sans print:hidden">
        <button appButton variant="outline" size="sm" type="button" (click)="addRow.emit()">
          <app-icon name="plus" size="sm" />
          <span>Add Course Row</span>
        </button>
      </div>
    </div>
  `
})
export class IpaCourseLinesComponent {
  readonly rows = input.required<IpaLineForm[]>();
  readonly options = input<IpaOptions | null>(null);
  readonly piaName = model('');
  readonly sdcAddress = model('');
  readonly addRow = output<void>();
  readonly removeRow = output<number>();

  protected readonly inr = inr;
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

  /** A Course Master course fills the name, code and hours of the row. */
  protected chooseCourse(row: IpaLineForm, courseId: number | null): void {
    row.courseId = courseId;
    const course = this.courses().find(c => c.id === courseId);
    if (!course) return;
    row.courseName = course.name;
    row.courseCode = course.code;
    if (course.durationHours) row.durationHours = course.durationHours;
    if (!row.sectorId && course.sectorId) row.sectorId = course.sectorId;
  }
}
