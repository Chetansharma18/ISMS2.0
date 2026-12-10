import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, DocTableDirective, DropdownComponent, DropdownItem, IconComponent, InputDirective } from '../../../shared';
import { errorText } from '../../eoi/components/scheme-form/eoi-apply.util';
import type { SanctionCandidate, SanctionFormSchema, SanctionLine, SanctionOptions, SanctionOrderDetail, SanctionSource } from '../sanction-orders.models';
import { SanctionOrdersService } from '../sanction-orders.service';
import { LineForm, cleanApplicationKey, formatCount, lineChanged, lineFormFromSchema, toLineForm, toLineRequest } from '../sanction-orders.util';

const SOURCE_LABEL: Record<SanctionSource, string> = { EoiForm: 'from EOI form', Otr: 'from OTR', Edited: 'edited' };

/** What the entry row says after a lookup. */
interface EntryNote {
  kind: 'info' | 'error';
  text: string;
  /** Offered when the agency was left out of the order: bring it back. */
  bringBack?: number;
}

/**
 * The targets table of the sanction order, as printed: Sr. No | Application ID | Name Of the Agency/PIA | Sanction
 * District | Sanction Sector (s) | Grade | Sanction Target.
 *
 * On a draft every row is edited in place and saved with its tick. The last row takes an Application No.: the backend
 * finds the agency in the EOI's empanelment order (final approved list) and fills the row from it (agency, grade,
 * district and sectors from its EOI form, else its OTR, and the grade's Max Range as target); the officer checks it and
 * adds it. An agency already on the order is pointed out, one that was left out can be brought back.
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
            <th class="border border-slate-900 p-1.5 w-12">Sr. No</th>
            <th class="border border-slate-900 p-1.5 w-36">Application ID</th>
            <th class="border border-slate-900 p-1.5 min-w-[160px]">Name Of the Agency/PIA</th>
            <th class="border border-slate-900 p-1.5 min-w-[150px]">Sanction District</th>
            <th class="border border-slate-900 p-1.5 min-w-[180px]">Sanction Sector (s)</th>
            <th class="border border-slate-900 p-1.5 w-16">Grade</th>
            <th class="border border-slate-900 p-1.5 w-24">Sanction Target</th>
            @if (editable()) { <th class="border border-slate-900 p-1.5 w-20 print:hidden"></th> }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id; let i = $index) {
            <tr class="align-top" [class.bg-amber-50]="highlight() === row.applicationId">
              <td class="border border-slate-900 p-1.5">{{ i + 1 }}</td>
              <td class="border border-slate-900 p-1.5 break-all tabular-nums">{{ row.applicationNo }}</td>
              <td class="border border-slate-900 p-1.5">{{ row.agencyName }}</td>
              @if (editable()) {
                <td class="border border-slate-900 p-0.5">
                  <app-dropdown size="sm" searchable placeholder="District" [ariaLabel]="'Sanction district of ' + row.applicationNo"
                    [options]="districtItems()" [(value)]="row.districtId" />
                  @if (sourceOf(row.id, 'district'); as s) { <span class="block px-1 text-[10px] text-slate-500 print:hidden">{{ s }}</span> }
                </td>
                <td class="border border-slate-900 p-0.5">
                  <app-dropdown size="sm" multiple searchable placeholder="Sectors" [ariaLabel]="'Sanction sectors of ' + row.applicationNo"
                    [options]="sectorItems()" [(values)]="row.sectorIds" [maxLabels]="3" />
                  @if (sourceOf(row.id, 'sector'); as s) { <span class="block px-1 text-[10px] text-slate-500 print:hidden">{{ s }}</span> }
                </td>
                <td class="border border-slate-900 p-1.5 text-center">
                  {{ row.grade || '-' }}
                  @if (row.gradeRange) { <span class="block text-[10px] text-slate-500 tabular-nums print:hidden">{{ row.gradeRange }}</span> }
                </td>
                <td class="border border-slate-900 p-0.5">
                  <input appInput variant="plain" type="text" inputmode="numeric" class="w-full text-right tabular-nums" placeholder="0"
                    [attr.aria-label]="'Sanction target of ' + row.applicationNo" [(ngModel)]="row.target" />
                </td>
                <td class="border border-slate-900 p-0.5 print:hidden">
                  <div class="flex items-center justify-center gap-0.5">
                    <button appButton variant="ghost" size="sm" iconOnly title="Save this row" aria-label="Save this row"
                      [disabled]="busy() || !changed(row) || !canSave(row.id)" (click)="save.emit(row)">
                      <app-icon name="check" size="sm" />
                    </button>
                    <button appButton variant="ghost" size="sm" iconOnly title="Delete this row" aria-label="Delete this row"
                      [disabled]="busy() || !canDelete(row.id)" (click)="remove.emit(row.id!)">
                      <app-icon name="trash" size="sm" />
                    </button>
                  </div>
                </td>
              } @else {
                <td class="border border-slate-900 p-1.5">{{ districtOf(row.id) }}</td>
                <td class="border border-slate-900 p-1.5">{{ sectorsOf(row.id) }}</td>
                <td class="border border-slate-900 p-1.5 text-center">{{ row.grade || '-' }}</td>
                <td class="border border-slate-900 p-1.5 text-right tabular-nums">{{ count(row.target) }}</td>
              }
            </tr>
          } @empty {
            @if (!editable()) {
              <tr><td class="border border-slate-900 p-2 text-center text-slate-500" colspan="7">No target row yet.</td></tr>
            }
          }

          <!-- Entry row: Application No. -> filled from the empanelment order -> Add -->
          @if (editable()) {
            <tr class="align-top bg-slate-50 print:hidden">
              <td class="border border-slate-900 p-1.5 text-center">
                <app-icon name="plus" size="sm" />
              </td>
              <td class="border border-slate-900 p-0.5">
                <div class="flex items-center gap-0.5">
                  <input appInput variant="plain" type="text" class="w-full tabular-nums" placeholder="Application No."
                    aria-label="Application No. to add" [disabled]="fetching() || busy()"
                    [ngModel]="entryKey()" (ngModelChange)="entryKey.set($event)" (keydown.enter)="findApplication()" />
                  <button appButton variant="ghost" size="sm" iconOnly title="Fetch from the empanelment order" aria-label="Fetch from the empanelment order"
                    [disabled]="fetching() || busy() || !entryKey().trim()" (click)="findApplication()">
                    <app-icon name="search" size="sm" />
                  </button>
                </div>
              </td>
              @if (pending(); as p) {
                <td class="border border-slate-900 p-1.5">{{ p.agencyName }}</td>
                <td class="border border-slate-900 p-0.5">
                  <app-dropdown size="sm" searchable placeholder="District" [ariaLabel]="'Sanction district of ' + p.applicationNo"
                    [options]="pendingDistricts()" [(value)]="p.districtId" />
                </td>
                <td class="border border-slate-900 p-0.5">
                  <app-dropdown size="sm" multiple searchable placeholder="Sectors" [ariaLabel]="'Sanction sectors of ' + p.applicationNo"
                    [options]="pendingSectors()" [(values)]="p.sectorIds" [maxLabels]="3" />
                </td>
                <td class="border border-slate-900 p-1.5 text-center">
                  {{ p.grade || '-' }}
                  @if (p.gradeRange) { <span class="block text-[10px] text-slate-500 tabular-nums">{{ p.gradeRange }}</span> }
                </td>
                <td class="border border-slate-900 p-0.5">
                  <input appInput variant="plain" type="text" inputmode="numeric" class="w-full text-right tabular-nums" placeholder="0"
                    [attr.aria-label]="'Sanction target of ' + p.applicationNo" [(ngModel)]="p.target" />
                </td>
                <td class="border border-slate-900 p-0.5">
                  <div class="flex items-center justify-center gap-0.5">
                    <button appButton variant="ghost" size="sm" iconOnly title="Add this row to the order" aria-label="Add this row to the order"
                      [disabled]="busy()" (click)="addPending(p)">
                      <app-icon name="check" size="sm" />
                    </button>
                    <button appButton variant="ghost" size="sm" iconOnly title="Clear" aria-label="Clear the new row" [disabled]="busy()" (click)="clearEntry()">
                      <app-icon name="close" size="sm" />
                    </button>
                  </div>
                </td>
              } @else {
                <td class="border border-slate-900 p-1.5 text-[11px] text-slate-500" colspan="6">
                  @if (fetching()) {
                    Fetching from the empanelment order...
                  } @else {
                    Enter the Application No. and press Enter: the agency, grade, district, sectors and target are filled in from the empanelment order.
                  }
                </td>
              }
            </tr>
          }

          <tr class="font-bold">
            <td class="border border-slate-900 p-1.5 text-right" colspan="6">Total</td>
            <td class="border border-slate-900 p-1.5 text-right tabular-nums">{{ count(order().totalTarget) }}</td>
            @if (editable()) { <td class="border border-slate-900 print:hidden"></td> }
          </tr>
        </tbody>
      </table>
    </div>
    @if (editable()) {
      <div class="mt-2 flex flex-wrap items-center gap-2 font-sans text-xs print:hidden">
        @if (note(); as n) {
          <span [class]="n.kind === 'error' ? 'text-rose-700' : 'text-slate-700'" [attr.role]="n.kind === 'error' ? 'alert' : 'status'">{{ n.text }}</span>
          @if (n.bringBack) {
            <button appButton variant="outline" size="sm" [disabled]="busy()" (click)="include.emit(n.bringBack); clearEntry()">Bring back</button>
          }
        } @else {
          <span class="text-[11px] text-slate-500">
            Change a row, then save it with the tick. Every agency of the empanelment order needs its row (or is left out with a reason) before the e-sign.
          </span>
        }
      </div>
    }
  `
})
export class SanctionTargetsComponent {
  private readonly api = inject(SanctionOrdersService);
  private readonly destroyRef = inject(DestroyRef);

  readonly order = input.required<SanctionOrderDetail>();
  readonly options = input<SanctionOptions | null>(null);
  readonly editable = input(false);
  readonly busy = input(false);
  /** Save a changed row (PUT). */
  readonly save = output<LineForm>();
  /** Delete a row (by line id). */
  readonly remove = output<number>();
  /** Add the row fetched by Application No. (POST). */
  readonly add = output<LineForm>();
  /** Bring a left-out agency back onto the order (by application id). */
  readonly include = output<number>();

  /** Editable copies of the rows, rebuilt whenever the order is reloaded. */
  protected readonly rows = signal<LineForm[]>([]);
  protected readonly entryKey = signal('');
  protected readonly pending = signal<LineForm | null>(null);
  protected readonly pendingDistricts = signal<DropdownItem[]>([]);
  protected readonly pendingSectors = signal<DropdownItem[]>([]);
  protected readonly fetching = signal(false);
  protected readonly note = signal<EntryNote | null>(null);
  /** The agency the last lookup pointed at (its row is highlighted). */
  protected readonly highlight = signal<number | null>(null);

  protected readonly districtItems = computed<DropdownItem[]>(() =>
    this.items(this.options()?.districts, this.order().lines.filter(l => l.districtId !== null).map(l => [l.districtId!, l.districtName ?? ''])));
  protected readonly sectorItems = computed<DropdownItem[]>(() =>
    this.items(this.options()?.sectors, this.order().lines.flatMap(l => l.sectors.map(s => [s.id, s.name] as [number, string]))));

  private readonly lineById = computed(() => new Map(this.order().lines.map(l => [l.id, l])));

  constructor() {
    effect(() => {
      const order = this.order();
      this.rows.set(order.lines.map(toLineForm));
      // The fetched row is on the order now (added): clear the entry row. Read untracked, so filling the entry row never
      // rebuilds the other rows (and loses their unsaved edits).
      const p = untracked(() => this.pending());
      if (p && order.lines.some(l => l.applicationId === p.applicationId)) {
        this.highlight.set(p.applicationId);
        this.pending.set(null);
        this.entryKey.set('');
        this.note.set({ kind: 'info', text: `${p.applicationNo} (${p.agencyName}) is on the order.` });
      }
    });
  }

  /** Finds the Application No. in the EOI's empanelment order and fills the new row from it. */
  protected findApplication(): void {
    const key = cleanApplicationKey(this.entryKey());
    if (!key || this.fetching()) return;
    const order = this.order();
    this.pending.set(null);
    this.highlight.set(null);
    const onOrder = order.lines.find(l => l.applicationNo.toLowerCase() === key.toLowerCase());
    if (onOrder) return this.pointAt(onOrder);
    this.fetching.set(true);
    this.note.set(null);
    this.api.lookup(order.id, key).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: candidate => this.afterLookup(candidate),
      error: (e: unknown) => this.fail(errorText(e, `${key} is not an empanelled agency of EOI ${order.eoiRefNo}.`))
    });
  }

  protected addPending(p: LineForm): void {
    const result = toLineRequest(p);
    if ('error' in result) {
      this.note.set({ kind: 'error', text: result.error });
      return;
    }
    this.note.set(null);
    this.add.emit(p);
  }

  protected clearEntry(): void {
    this.pending.set(null);
    this.entryKey.set('');
    this.note.set(null);
    this.highlight.set(null);
  }

  protected changed(row: LineForm): boolean {
    return lineChanged(row, this.lineById().get(row.id!));
  }

  protected canSave(id: number | null): boolean {
    return id !== null && !!this.lineById().get(id)?.actions?.save;
  }

  protected canDelete(id: number | null): boolean {
    return id !== null && !!this.lineById().get(id)?.actions?.delete;
  }

  protected districtOf(id: number | null): string {
    return (id !== null && this.lineById().get(id)?.districtName) || '';
  }

  protected sectorsOf(id: number | null): string {
    return id === null ? '' : (this.lineById().get(id)?.sectors ?? []).map(s => s.name).join(', ');
  }

  protected sourceOf(id: number | null, part: 'district' | 'sector'): string {
    const line = id === null ? undefined : this.lineById().get(id);
    const source = part === 'district' ? line?.districtSource : line?.sectorSource;
    return source ? SOURCE_LABEL[source] ?? '' : '';
  }

  protected count(v: number | string | null): string {
    return typeof v === 'string' ? v : formatCount(v);
  }

  private afterLookup(candidate: SanctionCandidate): void {
    const order = this.order();
    if (candidate.state === 'OnOrder') {
      const line = order.lines.find(l => l.applicationId === candidate.applicationId);
      if (line) return this.pointAt(line);
      return this.fail(`${candidate.applicationNo} (${candidate.agencyName}) is already on the order. Reload the page to see its row.`);
    }
    if (candidate.state === 'Excluded') {
      this.fetching.set(false);
      const company = order.companies.find(c => c.applicationId === candidate.applicationId);
      this.note.set({
        kind: 'info',
        text: `${candidate.applicationNo} (${candidate.agencyName}) was left out of this order.`,
        bringBack: company?.actions?.include ? candidate.applicationId : undefined
      });
      return;
    }
    this.api.lineForm(order.id, candidate.applicationId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: schema => this.fillFrom(candidate, schema),
      error: (e: unknown) => this.fail(errorText(e, `The row of ${candidate.applicationNo} could not be filled in.`))
    });
  }

  private fillFrom(candidate: SanctionCandidate, schema: SanctionFormSchema): void {
    this.fetching.set(false);
    if (!schema.submitAction) {
      this.note.set({ kind: 'error', text: `Your role cannot add ${candidate.applicationNo} to this order.` });
      return;
    }
    const options = (key: string): DropdownItem[] =>
      (schema.fields.find(f => f.key === key)?.options ?? []).map(o => ({ value: o.value, label: o.label }));
    this.pendingDistricts.set(options('districtId'));
    this.pendingSectors.set(options('sectorIds'));
    const row = lineFormFromSchema(candidate, schema);
    this.pending.set(row);
    const missing = [!row.districtId && 'district', row.sectorIds.length === 0 && 'sectors'].filter(Boolean);
    this.note.set({
      kind: 'info',
      text: `${candidate.applicationNo}: filled in from the empanelment order (grade ${candidate.grade ?? '-'}).`
        + (missing.length ? ` Its EOI form and OTR name no ${missing.join(' or ')}: choose them.` : ' Check the row and add it with the tick.')
    });
  }

  private pointAt(line: SanctionLine): void {
    this.fetching.set(false);
    this.highlight.set(line.applicationId);
    const index = this.order().lines.indexOf(line) + 1;
    this.note.set({ kind: 'info', text: `${line.applicationNo} (${line.agencyName}) is already on the order, row ${index}. Change it there.` });
  }

  private fail(text: string): void {
    this.fetching.set(false);
    this.note.set({ kind: 'error', text });
  }

  // Active masters, plus any name already on a row (an inactive master stays readable).
  private items(masters: { id: number; name: string }[] | undefined, onRows: [number, string][]): DropdownItem[] {
    const list = new Map<string, string>((masters ?? []).map(m => [String(m.id), m.name]));
    for (const [id, name] of onRows) if (name && !list.has(String(id))) list.set(String(id), name);
    return [...list].map(([value, label]) => ({ value, label }));
  }
}
