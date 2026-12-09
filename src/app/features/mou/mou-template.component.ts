import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { ButtonComponent, DocumentPageComponent, IconComponent, InputDirective, openBlob } from '../../shared';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import { formatDateTime } from '../sanction-orders/sanction-orders.util';
import { MouApiService } from './mou-api.service';
import type { MouArticle, MouTemplate } from './mou.models';
import { MouContentForm, mouContentChanged, nextClause, toMouContent, toMouForm } from './mou.util';

/**
 * The MoU text of one EOI (`?eoiRefNo=`). Every save is a new version; agencies download the newest published version.
 * Placeholders {scheme}, {eoiRef}, {eoiDate}, {sanctionRef}, {sanctionDate}, {year} are filled when printed;
 * {blank}, {blankShort}, {blankLong} print as lines to fill in by hand; **text** prints bold.
 */
@Component({
  selector: 'app-mou-template',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DocumentPageComponent, ButtonComponent, IconComponent, InputDirective],
  template: `
    <app-document-page [title]="'MoU Text · ' + eoiRefNo" [badge]="badge()" [subtitle]="subtitle()" backLabel="Back to MoU Management" [toast]="toast()" (back)="goBack()">
      @if (loadError()) {
        <p class="m-0 font-sans text-xs text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (!form) {
        <p class="m-0 font-sans text-xs text-slate-500">Loading the MoU text...</p>
      } @else {
        <div class="font-sans text-xs space-y-5">
          <p class="m-0 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 leading-relaxed">
            Placeholders: <span class="tabular-nums">{{ '{' }}scheme{{ '}' }} {{ '{' }}eoiRef{{ '}' }} {{ '{' }}eoiDate{{ '}' }} {{ '{' }}sanctionRef{{ '}' }} {{ '{' }}sanctionDate{{ '}' }} {{ '{' }}year{{ '}' }}</span>
            are filled in when printed. <span class="tabular-nums">{{ '{' }}blank{{ '}' }} {{ '{' }}blankShort{{ '}' }} {{ '{' }}blankLong{{ '}' }}</span>
            print as lines the agency fills in by hand. Write **text** for bold. The top 60% of the first page is left for the stamp paper.
          </p>

          <section class="space-y-2">
            <label class="block font-semibold text-slate-800" for="mou-title">Title</label>
            <input appInput id="mou-title" [disabled]="!canEdit()" [(ngModel)]="form.title" />
            <label class="block font-semibold text-slate-800" for="mou-subtitle">Subtitle</label>
            <input appInput id="mou-subtitle" [disabled]="!canEdit()" [(ngModel)]="form.subtitle" />
          </section>

          <section class="space-y-2">
            <h3 class="m-0 text-sm font-semibold text-slate-900">Opening and parties</h3>
            @for (p of form.opening; track $index; let i = $index) {
              <div class="flex gap-2 items-start">
                <textarea appInput rows="3" class="flex-1" [attr.aria-label]="'Opening paragraph ' + (i + 1)" [disabled]="!canEdit()" [(ngModel)]="p.text"></textarea>
                <select appInput size="sm" class="w-28" aria-label="Alignment" [disabled]="!canEdit()" [(ngModel)]="p.align">
                  <option value="justify">Justified</option>
                  <option value="center">Centred</option>
                </select>
                @if (canEdit()) {
                  <button appButton variant="ghost" size="sm" iconOnly type="button" aria-label="Remove paragraph" (click)="form.opening.splice(i, 1)"><app-icon name="trash" size="sm" /></button>
                }
              </div>
            }
            @if (canEdit()) {
              <button appButton variant="outline" size="sm" type="button" (click)="form.opening.push({ text: '', align: 'justify', bold: false })"><app-icon name="plus" size="sm" /><span>Add paragraph</span></button>
            }
          </section>

          <section class="space-y-2">
            <h3 class="m-0 text-sm font-semibold text-slate-900">Recitals</h3>
            <input appInput aria-label="Recitals heading" [disabled]="!canEdit()" [(ngModel)]="form.recitalsTitle" />
            @for (r of form.recitals; track $index; let i = $index) {
              <div class="flex gap-2 items-start">
                <span class="w-6 pt-2 font-semibold text-slate-700">{{ letter(i) }}.</span>
                <textarea appInput rows="2" class="flex-1" [attr.aria-label]="'Recital ' + letter(i)" [disabled]="!canEdit()" [(ngModel)]="r.text"></textarea>
                @if (canEdit()) {
                  <button appButton variant="ghost" size="sm" iconOnly type="button" aria-label="Remove recital" (click)="form.recitals.splice(i, 1)"><app-icon name="trash" size="sm" /></button>
                }
              </div>
            }
            @if (canEdit()) {
              <button appButton variant="outline" size="sm" type="button" (click)="form.recitals.push({ letter: '', text: '' })"><app-icon name="plus" size="sm" /><span>Add recital</span></button>
            }
            <label class="block font-semibold text-slate-800" for="mou-agree">Line before the articles</label>
            <input appInput id="mou-agree" [disabled]="!canEdit()" [(ngModel)]="form.agreeLine" />
          </section>

          @for (a of form.articles; track $index; let ai = $index) {
            <section class="space-y-2 p-3 border border-slate-200 rounded-lg">
              <div class="flex gap-2 items-center">
                <input appInput class="flex-1 font-semibold" [attr.aria-label]="'Article ' + (ai + 1) + ' title'" [disabled]="!canEdit()" [(ngModel)]="a.title" />
                @if (canEdit()) {
                  <button appButton variant="ghost" size="sm" iconOnly type="button" aria-label="Remove article" (click)="form.articles.splice(ai, 1)"><app-icon name="trash" size="sm" /></button>
                }
              </div>
              @for (item of a.items; track $index; let ii = $index) {
                <div class="flex gap-2 items-start">
                  <input appInput size="sm" class="w-20 tabular-nums" aria-label="Clause number" [disabled]="!canEdit()" [(ngModel)]="item.no" />
                  <select appInput size="sm" class="w-28" aria-label="Clause kind" [disabled]="!canEdit()" [(ngModel)]="item.kind">
                    <option value="clause">Clause</option>
                    <option value="heading">Heading</option>
                  </select>
                  <select appInput size="sm" class="w-20" aria-label="Indent" [disabled]="!canEdit()" [(ngModel)]="item.level">
                    <option [ngValue]="1">Level 1</option>
                    <option [ngValue]="2">Level 2</option>
                    <option [ngValue]="3">Level 3</option>
                  </select>
                  <textarea appInput rows="2" class="flex-1" [attr.aria-label]="'Clause ' + (item.no || ii + 1)" [disabled]="!canEdit()" [(ngModel)]="item.text"></textarea>
                  @if (canEdit()) {
                    <button appButton variant="ghost" size="sm" iconOnly type="button" aria-label="Remove clause" (click)="a.items.splice(ii, 1)"><app-icon name="trash" size="sm" /></button>
                  }
                </div>
              }
              @if (canEdit()) {
                <button appButton variant="outline" size="sm" type="button" (click)="addClause(a)"><app-icon name="plus" size="sm" /><span>Add clause</span></button>
              }
            </section>
          }
          @if (canEdit()) {
            <button appButton variant="outline" size="sm" type="button" (click)="addArticle()"><app-icon name="plus" size="sm" /><span>Add article</span></button>
          }

          <section class="space-y-2">
            <label class="block font-semibold text-slate-800" for="mou-closing">Closing (before the signatures)</label>
            <textarea appInput id="mou-closing" rows="2" [disabled]="!canEdit()" [(ngModel)]="form.closing"></textarea>
          </section>
        </div>
      }

      <ng-container actions>
        <button appButton variant="outline" size="lg" [disabled]="busy() || !template()" (click)="preview(template()?.version ?? null)">
          <app-icon name="eye" size="sm" />
          <span>Preview PDF</span>
        </button>
        @if (canEdit()) {
          <button appButton variant="outline" size="lg" [disabled]="busy() || !changed()" (click)="save()">{{ busy() ? 'Saving...' : 'Save as New Version' }}</button>
          <button appButton size="lg" [disabled]="busy() || changed() || !canPublish()" [attr.title]="publishNote()" (click)="publish()">
            <app-icon name="upload" size="sm" />
            <span>Publish to Agencies</span>
          </button>
        }
      </ng-container>

      @if (template(); as t) {
        <div afterSheet class="font-sans bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-2">
          <h3 class="m-0 text-sm font-semibold text-slate-900">Versions of this EOI's MoU text</h3>
          @if (!t.versions.length) {
            <p class="m-0 text-slate-500">Nothing saved yet: the built-in text is shown. Save it to make version 1.</p>
          }
          @for (v of t.versions; track v.version) {
            <div class="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 last:border-0">
              <span>
                <span class="font-semibold text-slate-900">Version {{ v.version }}</span>
                <span class="text-slate-500"> · saved {{ dateTime(v.createdAt) }} by {{ v.createdBy }}</span>
                @if (v.publishedAt) { <span class="text-emerald-700"> · published {{ dateTime(v.publishedAt) }} by {{ v.publishedBy }}</span> }
              </span>
              <button appButton variant="ghost" size="sm" [disabled]="busy()" (click)="preview(v.version)">Preview</button>
            </div>
          }
        </div>
      }
    </app-document-page>
  `
})
export class MouTemplateComponent implements OnInit {
  private readonly api = inject(MouApiService);
  private readonly access = inject(TableAccessService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly eoiRefNo = this.route.snapshot.queryParamMap.get('eoiRefNo') ?? '';
  readonly template = signal<MouTemplate | null>(null);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly toast = signal('');
  readonly canEdit = computed(() => this.access.can('Mou', 'POST'));
  /** The text being edited (plain object, bound with ngModel). */
  form: MouContentForm | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  readonly badge = computed(() => {
    const t = this.template();
    if (!t) return '';
    if (t.version === null) return 'Built-in text';
    return t.latestIsPublished ? `Version ${t.version} · Published` : `Version ${t.version} · Not published`;
  });
  readonly subtitle = computed(() => {
    const t = this.template();
    if (!t) return '';
    return t.publishedVersion
      ? `${t.schemeName}. Agencies download version ${t.publishedVersion}.`
      : `${t.schemeName}. Agencies cannot download the MoU until a version is published.`;
  });

  ngOnInit(): void {
    if (!this.eoiRefNo) {
      this.loadError.set('Open the MoU text from MoU Management.');
      return;
    }
    this.load();
    this.destroyRef.onDestroy(() => clearTimeout(this.toastTimer));
  }

  protected letter(i: number): string {
    return String.fromCharCode(65 + (i % 26));
  }

  protected dateTime(iso: string | null): string {
    return formatDateTime(iso);
  }

  changed(): boolean {
    const t = this.template();
    // The built-in text is not saved yet: saving it makes version 1.
    return !!t && !!this.form && (t.version === null || mouContentChanged(this.form, t.content));
  }

  canPublish(): boolean {
    const t = this.template();
    return !!t && t.version !== null && !t.latestIsPublished;
  }

  publishNote(): string | null {
    if (this.changed()) return 'Save the changes first.';
    if (this.template()?.latestIsPublished) return 'The newest version is already published.';
    return null;
  }

  addClause(article: MouArticle): void {
    article.items.push(nextClause(article));
  }

  addArticle(): void {
    this.form?.articles.push({ title: `ARTICLE ${(this.form.articles.length + 1)} - `, items: [{ no: `${this.form.articles.length + 1}.1`, text: '', kind: 'clause', level: 1 }] });
  }

  save(): void {
    if (!this.form) return;
    this.busy.set(true);
    this.api.saveTemplate(this.eoiRefNo, toMouContent(this.form)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: t => {
        this.busy.set(false);
        this.apply(t);
        this.showToast(`Saved as version ${t.version}. Publish it so the agencies download it.`);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.showToast(errorText(e, 'The MoU text could not be saved.'));
      }
    });
  }

  publish(): void {
    if (!window.confirm('Publish this version? Every agency on the sanction order is told the MoU is ready to download.')) return;
    this.busy.set(true);
    this.api.publishTemplate(this.eoiRefNo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: t => {
        this.busy.set(false);
        this.apply(t);
        this.showToast(`Version ${t.version} published to the agencies.`);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.showToast(errorText(e, 'The MoU text could not be published.'));
      }
    });
  }

  preview(version: number | null): void {
    this.busy.set(true);
    this.api.templatePdf(this.eoiRefNo, version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        openBlob(blob);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.showToast(errorText(e, 'The preview could not be made.'));
      }
    });
  }

  goBack(): void {
    void this.router.navigate(['/admin/mou'], { queryParams: { eoiRefNo: this.eoiRefNo } });
  }

  private load(): void {
    this.api.template(this.eoiRefNo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: t => this.apply(t),
      error: (e: unknown) => this.loadError.set(errorText(e, 'The MoU text could not be loaded.'))
    });
  }

  private apply(t: MouTemplate): void {
    this.template.set(t);
    this.form = toMouForm(t.content);
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 4000);
  }
}
