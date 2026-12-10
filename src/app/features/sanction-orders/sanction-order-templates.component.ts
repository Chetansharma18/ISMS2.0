import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { ButtonComponent, DocTableDirective, DocumentPageComponent, DropdownComponent, DropdownItem, InputDirective, SectionCardComponent } from '../../shared';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import { SanctionLetterHeadComponent } from './components/sanction-letter-head.component';
import { SanctionLetterTailComponent } from './components/sanction-letter-tail.component';
import type { SanctionEffectiveTemplate, SanctionTemplate, SanctionTemplateScheme } from './sanction-orders.models';
import { SanctionOrdersService } from './sanction-orders.service';
import { ContentForm, contentChanged, formatDateTime, toContent, toContentForm } from './sanction-orders.util';

const SOURCE_TEXT: Record<SanctionEffectiveTemplate['source'], string> = {
  Scheme: 'this scheme\'s own template',
  Default: 'the template for all schemes',
  BuiltIn: 'the built-in text (no template saved yet)'
};

/**
 * The sanction order text kept on the backend (SanctionOrderTemplates). Choose "All schemes (default)" or a scheme,
 * edit the letter and save: the backend stores a new active version. A new sanction order copies the scheme's
 * template (else the default, else the built-in text); an open draft takes it with "Reload from Template".
 */
@Component({
  selector: 'app-sanction-order-templates',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DocumentPageComponent, ButtonComponent, DropdownComponent, SectionCardComponent, DocTableDirective, InputDirective, SanctionLetterHeadComponent, SanctionLetterTailComponent],
  template: `
    <app-document-page title="Sanction Order Template" [badge]="badge()" [subtitle]="subtitle()" backLabel="Back to Sanction Orders" [toast]="toast()" (back)="goBack()">
      @if (loadError()) {
        <p class="m-0 font-sans text-xs text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (!form) {
        <p class="m-0 font-sans text-xs text-slate-500">Loading the template...</p>
      } @else {
        <app-sanction-letter-head [form]="form" [editable]="canSave()" [placeholders]="placeholders()" />
        <!-- The targets table as every sanction order prints it. Its rows belong to each order, not to the template:
             in the order they are filled in from the EOI's empanelment order by Application No. -->
        <div class="my-4 overflow-x-auto">
          <table appDocTable class="w-full border-collapse border border-slate-900 text-left text-[12px]">
            <thead>
              <tr class="font-bold align-top">
                @for (h of targetHeaders; track h) { <th class="border border-slate-900 p-1.5">{{ h }}</th> }
              </tr>
            </thead>
            <tbody>
              <tr class="align-top text-slate-500">
                <td class="border border-slate-900 p-1.5">1</td>
                <td class="border border-slate-900 p-0.5">
                  <input appInput variant="plain" type="text" class="w-full" placeholder="Application No." aria-label="Application No. (entered in each sanction order)" disabled />
                </td>
                <td class="border border-slate-900 p-1.5 text-[11px]" colspan="5">
                  Filled in from the empanelment order when the Application No. is entered in a sanction order: agency, district and
                  sectors (EOI form, else OTR), grade and the grade's Max Range as target.
                </td>
              </tr>
              <tr class="font-bold">
                <td class="border border-slate-900 p-1.5 text-right" colspan="6">Total</td>
                <td class="border border-slate-900 p-1.5 text-right">{{ '{totalTarget}' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <app-sanction-letter-tail [form]="form" [editable]="canSave()" />
      }

      <ng-container actions>
        <app-dropdown class="min-w-[280px] mr-auto" size="sm" searchable ariaLabel="Scheme" placeholder="Choose a scheme"
          [options]="schemeItems()" [value]="schemeKey()" (valueChange)="chooseScheme($event)" />
        @if (canSave()) {
          <button appButton variant="outline" size="lg" [disabled]="busy() || !changed()" (click)="undo()">Undo Changes</button>
          <button appButton size="lg" [disabled]="busy() || !form" (click)="save()">{{ busy() ? 'Saving...' : 'Save as New Version' }}</button>
        }
      </ng-container>

      <div afterSheet class="text-xs">
        <app-section-card title="Saved versions" [subtitle]="versions().length ? 'Newest first. The active one is used for new sanction orders.' : 'No version saved for this choice yet.'">
          <ul class="m-0 p-0 list-none divide-y divide-slate-100">
            @for (v of versions(); track v.id) {
              <li class="py-2 flex items-center justify-between gap-2">
                <span>
                  <span class="font-semibold text-slate-900">Version {{ v.version }}</span>
                  @if (v.isActive) { <span class="ml-1 font-semibold text-slate-900">(active)</span> }
                  <span class="block text-[11px] text-slate-500">{{ v.createdBy }} · {{ dateTime(v.createdAt) }}</span>
                </span>
                @if (canSave()) {
                  <button appButton variant="ghost" size="sm" [disabled]="busy()" (click)="useVersion(v)">Use this text</button>
                }
              </li>
            }
          </ul>
        </app-section-card>
      </div>
    </app-document-page>
  `
})
export class SanctionOrderTemplatesComponent implements OnInit {
  private readonly api = inject(SanctionOrdersService);
  private readonly access = inject(TableAccessService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** The printed columns of the targets table (as on the PDF). */
  protected readonly targetHeaders = ['Sr. No', 'Application ID', 'Name Of the Agency/PIA', 'Sanction District', 'Sanction Sector (s)', 'Grade', 'Sanction Target'];
  readonly schemes = signal<SanctionTemplateScheme[]>([]);
  /** '' = all schemes (default), else the scheme id as text. */
  readonly schemeKey = signal('');
  readonly effective = signal<SanctionEffectiveTemplate | null>(null);
  readonly versions = signal<SanctionTemplate[]>([]);
  /** What the text may hold, as the backend fills it in. */
  readonly placeholders = computed(() => this.effective()?.placeholders ?? []);
  readonly loadError = signal('');
  readonly toast = signal('');
  readonly busy = signal(false);
  form: ContentForm | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  readonly canSave = computed(() => this.access.can('SanctionOrderTemplates', 'POST'));
  readonly schemeItems = computed<DropdownItem[]>(() =>
    this.schemes().map(s => ({ value: s.schemeId === null ? '' : String(s.schemeId), label: `${s.name}${s.activeVersion ? ` · v${s.activeVersion}` : ''}` })));
  readonly badge = computed(() => {
    const e = this.effective();
    return e?.version ? `Version ${e.version}` : e ? 'Built-in' : '';
  });
  readonly subtitle = computed(() => {
    const e = this.effective();
    if (!e) return 'The text new sanction orders start from, stored on the backend.';
    const name = this.schemes().find(s => (s.schemeId ?? null) === e.schemeId)?.name ?? 'this scheme';
    return `${name}: showing ${SOURCE_TEXT[e.source]}. Saving creates ${e.source === 'Scheme' || (e.schemeId === null && e.source === 'Default') ? 'a new version of it' : 'its first version'}.`;
  });

  ngOnInit(): void {
    this.api.templateSchemes().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.schemes.set(list);
        this.load();
      },
      error: (e: unknown) => this.loadError.set(errorText(e, 'The templates could not be loaded.'))
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.toastTimer));
  }

  protected dateTime(iso: string): string {
    return formatDateTime(iso);
  }

  changed(): boolean {
    const e = this.effective();
    return !!e && !!this.form && contentChanged(this.form, e.content);
  }

  chooseScheme(key: string): void {
    if (key === this.schemeKey()) return;
    if (this.changed() && !window.confirm('Leave this template without saving your changes?')) return;
    this.schemeKey.set(key);
    this.load();
  }

  undo(): void {
    const e = this.effective();
    if (e) this.form = toContentForm(e.content);
  }

  useVersion(v: SanctionTemplate): void {
    this.form = toContentForm(v.content);
    this.showToast(`Version ${v.version} loaded. Save to make it the active version.`);
  }

  save(): void {
    if (!this.form || this.busy()) return;
    this.busy.set(true);
    this.api.saveTemplate(this.schemeId(), toContent(this.form)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.showToast(`Version ${saved.version} saved. New sanction orders now start from it.`);
        this.schemes.update(list => list.map(s => ((s.schemeId ?? null) === this.schemeId() ? { ...s, activeVersion: saved.version, savedAt: saved.createdAt } : s)));
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.showToast(errorText(e, 'The template could not be saved.'));
      }
    });
  }

  goBack(): void {
    void this.router.navigate(['/admin/sanction-orders']);
  }

  private schemeId(): number | null {
    return this.schemeKey() ? Number(this.schemeKey()) : null;
  }

  private load(): void {
    const id = this.schemeId();
    this.api.effectiveTemplate(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: e => {
        this.effective.set(e);
        this.form = toContentForm(e.content);
      },
      error: (err: unknown) => this.loadError.set(errorText(err, 'The template could not be loaded.'))
    });
    this.api.templateVersions(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: v => this.versions.set(v), error: () => this.versions.set([]) });
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 4500);
  }
}
