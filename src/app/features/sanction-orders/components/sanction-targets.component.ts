import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, DocTableDirective, DropdownComponent, DropdownItem, IconComponent, InputDirective } from '../../../shared';
import type { SanctionOptions, SanctionOrderDetail } from '../sanction-orders.models';
import { LineForm, formatAmount, formatCount, lineChanged, toLineForm } from '../sanction-orders.util';

/**
 * The targets table of the sanction order: one row per agency × district × sector. On a draft each row is edited in
 * place and saved with its own button; a new row is added for an agency of the final list. Read-only otherwise.
 */
@Component({
  selector: 'app-sanction-targets',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonComponent, IconComponent, InputDirective, DropdownComponent, DocTableDirective],
  template: `
    <div class="overflow-x-auto">
      <table appDocTable class="w-full border-collapse border border-slate-900 text-left text-[12px]">
        <thead>
          <tr class="font-bold align-top">
            <th class="border border-slate-900 p-1.5 w-10">S. No.</th>
            <th class="border border-slate-900 p-1.5 w-28">Application ID</th>
            <th class="border border-slate-900 p-1.5 min-w-[140px]">Agency Name</th>
            <th class="border border-slate-900 p-1.5 min-w-[140px]">District</th>
            <th class="border border-slate-900 p-1.5 min-w-[150px]">Sector</th>
            <th class="border border-slate-900 p-1.5 w-28">Category</th>
            <th class="border border-slate-900 p-1.5 w-14">Grade</th>
            <th class="border border-slate-900 p-1.5 w-20">Target</th>
            <th class="border border-slate-900 p-1.5 w-28">Amount (Rs.)</th>
            @if (editable()) { <th class="border border-slate-900 p-1.5 w-20 print:hidden"></th> }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id; let i = $index) {
            <tr class="align-top">
              <td class="border border-slate-900 p-1.5">{{ i + 1 }}</td>
              <td class="border border-slate-900 p-1.5 break-all tabular-nums">{{ row.applicationNo }}</td>
              <td class="border border-slate-900 p-1.5">{{ row.agencyName }}</td>
              @if (editable()) {
                <td class="border border-slate-900 p-0.5">
                  <app-dropdown size="sm" searchable placeholder="District" [ariaLabel]="'District of ' + row.applicationNo" [options]="districtItems()" [(value)]="row.districtId" />
                </td>
                <td class="border border-slate-900 p-0.5">
                  <app-dropdown size="sm" searchable placeholder="Sector" [ariaLabel]="'Sector of ' + row.applicationNo" [options]="sectorItems()" [(value)]="row.sectorId" />
                </td>
                <td class="border border-slate-900 p-0.5">
                  <input appInput variant="plain" type="text" class="w-full" placeholder="A-1 (Skill)" [attr.aria-label]="'Category of ' + row.applicationNo" [(ngModel)]="row.category" />
                </td>
                <td class="border border-slate-900 p-1.5 text-center">{{ row.grade || '-' }}</td>
                <td class="border border-slate-900 p-0.5">
                  <input appInput variant="plain" type="text" inputmode="numeric" class="w-full text-right tabular-nums" placeholder="0" [attr.aria-label]="'Target of ' + row.applicationNo" [(ngModel)]="row.target" />
                </td>
                <td class="border border-slate-900 p-0.5">
                  <input appInput variant="plain" type="text" inputmode="decimal" class="w-full text-right tabular-nums" placeholder="optional" [attr.aria-label]="'Amount of ' + row.applicationNo" [(ngModel)]="row.amount" />
                </td>
                <td class="border border-slate-900 p-0.5 print:hidden">
                  <div class="flex items-center justify-center gap-0.5">
                    <button appButton variant="ghost" size="sm" iconOnly title="Save this line" aria-label="Save this line" [disabled]="busy() || !changed(row)" (click)="save.emit(row)">
                      <app-icon name="check" size="sm" />
                    </button>
                    <button appButton variant="ghost" size="sm" iconOnly title="Delete this line" aria-label="Delete this line" [disabled]="busy()" (click)="remove.emit(row.id!)">
                      <app-icon name="trash" size="sm" />
                    </button>
                  </div>
                </td>
              } @else {
                <td class="border border-slate-900 p-1.5">{{ nameOf(districtItems(), row.districtId) }}</td>
                <td class="border border-slate-900 p-1.5">{{ nameOf(sectorItems(), row.sectorId) }}</td>
                <td class="border border-slate-900 p-1.5">{{ row.category }}</td>
                <td class="border border-slate-900 p-1.5 text-center">{{ row.grade || '-' }}</td>
                <td class="border border-slate-900 p-1.5 text-right tabular-nums">{{ count(row.target) }}</td>
                <td class="border border-slate-900 p-1.5 text-right tabular-nums">{{ money(row.amount) }}</td>
              }
            </tr>
          } @empty {
            <tr><td class="border border-slate-900 p-2 text-center text-slate-500" [attr.colspan]="editable() ? 10 : 9">No target line yet.</td></tr>
          }
          <tr class="font-bold">
            <td class="border border-slate-900 p-1.5 text-right" colspan="7">Total</td>
            <td class="border border-slate-900 p-1.5 text-right tabular-nums">{{ count(order().totalTarget) }}</td>
            <td class="border border-slate-900 p-1.5 text-right tabular-nums">{{ money(order().budget.totalAmount) }}</td>
            @if (editable()) { <td class="border border-slate-900 print:hidden"></td> }
          </tr>
        </tbody>
      </table>
    </div>
    @if (editable()) {
      <div class="mt-2 flex flex-wrap items-center gap-2 font-sans text-xs print:hidden">
        <span class="text-slate-600">Add a line for</span>
        <app-dropdown class="min-w-[260px]" size="sm" searchable placeholder="Choose an agency" ariaLabel="Agency for the new line" [options]="agencyItems()" [(value)]="newAgency" />
        <button appButton variant="outline" size="sm" [disabled]="busy() || !newAgency()" (click)="add.emit(+newAgency()); newAgency.set('')">
          <app-icon name="plus" size="sm" />
          <span>Add Line</span>
        </button>
        <span class="text-[11px] text-slate-500">Change a row, then save it with the tick. Empty district, sector or target block the e-sign.</span>
      </div>
    }
  `
})
export class SanctionTargetsComponent {
  readonly order = input.required<SanctionOrderDetail>();
  readonly options = input<SanctionOptions | null>(null);
  readonly editable = input(false);
  readonly busy = input(false);
  readonly save = output<LineForm>();
  readonly remove = output<number>();
  readonly add = output<number>();

  /** Editable copies of the lines, rebuilt whenever the order is reloaded. */
  protected readonly rows = signal<LineForm[]>([]);
  protected readonly newAgency = signal('');

  protected readonly districtItems = computed<DropdownItem[]>(() => this.items(this.options()?.districts, this.order().lines.map(l => [l.districtId, l.districtName])));
  protected readonly sectorItems = computed<DropdownItem[]>(() => this.items(this.options()?.sectors, this.order().lines.map(l => [l.sectorId, l.sectorName])));
  protected readonly agencyItems = computed<DropdownItem[]>(() =>
    this.order().companies.filter(c => c.state !== 'Excluded').map(c => ({ value: String(c.applicationId), label: `${c.applicationNo} · ${c.agencyName}` })));

  constructor() {
    effect(() => this.rows.set(this.order().lines.map(toLineForm)));
  }

  protected changed(row: LineForm): boolean {
    return lineChanged(row, this.order().lines.find(l => l.id === row.id));
  }

  protected nameOf(items: DropdownItem[], id: string): string {
    return items.find(i => i.value === id)?.label ?? '';
  }

  protected count(v: number | string | null): string {
    return typeof v === 'string' ? v : formatCount(v);
  }

  protected money(v: number | string | null): string {
    return typeof v === 'string' ? (v ? formatAmount(Number(v)) : '') : formatAmount(v);
  }

  // Active masters, plus any name already on a line (an inactive master stays readable).
  private items(masters: { id: number; name: string }[] | undefined, onLines: (string | number | null)[][]): DropdownItem[] {
    const list = new Map<string, string>((masters ?? []).map(m => [String(m.id), m.name]));
    for (const [id, name] of onLines) if (id !== null && name && !list.has(String(id))) list.set(String(id), String(name));
    return [...list].map(([value, label]) => ({ value, label }));
  }
}
