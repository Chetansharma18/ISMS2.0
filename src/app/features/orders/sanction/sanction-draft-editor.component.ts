import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonComponent, DocTableDirective, DocumentPageComponent, IconComponent, InputDirective, SkeletonComponent } from '../../../shared';
import { ApiError } from '../../../core/http/api-error';
import { DEFAULT_LEFT_LOGO_URL, DEFAULT_RIGHT_LOGO_URL } from '../../eoi/components/document-editor/document-editor.util';
import { formatNumber, openBlob } from '../order-api';
import { SanctionContent, SanctionDetail, canDo } from './sanction.models';
import { SanctionService } from './sanction.service';

/** The editable text of a sanction order, as the letter lays it out (backend SanctionOrderContent). */
interface SanctionDraftForm {
  headerTitle: string;
  headerSubtitle: string;
  headerAddress: string;
  fileNo: string;
  dated: string;
  title: string;
  subject: string;
  reference: string;
  preamble: string;
  terms: { text: string }[];
  signatoryName: string;
  signatoryDesignation: string;
  dispatchFileNo: string;
  dispatchDated: string;
  copyTo: { text: string }[];
  footerLines: { text: string }[];
}

const text = (c: SanctionContent, key: string) => (typeof c[key] === 'string' ? (c[key] as string) : '');
const lines = (c: SanctionContent, key: string) => (Array.isArray(c[key]) ? (c[key] as unknown[]).map(v => ({ text: String(v ?? '') })) : []);

/**
 * Draft Sanction Order (`/admin/sanction-orders/:id/draft`), edited on the letter itself like the Draft Empanelment
 * Order: letterhead, File No. and date, title, subject, reference, preamble, the sanction rows (from the order, edited
 * on the order page), terms, signatory, dispatch line, "Copy to" and the footer. Every field may hold placeholders such
 * as {schemeName}; they are filled in on the PDF. Saving sends the text to the backend (PUT /sanction-orders/{id}/content);
 * "Save & Generate Draft" also renders the draft PDF again. Only a Draft the user may edit (`actions` has edit) is editable.
 */
@Component({
  selector: 'app-sanction-draft-editor',
  standalone: true,
  imports: [FormsModule, ButtonComponent, DocTableDirective, DocumentPageComponent, IconComponent, InputDirective, SkeletonComponent],
  template: `
    <app-document-page
      [title]="'Draft Sanction Order' + (order()?.eoiRefNo ? ' · ' + order()!.eoiRefNo : '')"
      [badge]="order()?.status || ''"
      [subtitle]="subtitle()"
      backLabel="Back to the Sanction Order"
      [toast]="toast()"
      (back)="back()"
    >
      @if (loadError()) {
        <p class="font-sans text-xs text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (!form || !order()) {
        <app-skeleton shape="text" [items]="12" label="Loading the order" />
      } @else {
        <!-- Letterhead -->
        <div class="flex items-center justify-between gap-4">
          <img [src]="leftLogo" alt="RSLDC" class="w-16 h-16 object-contain shrink-0" />
          <div class="flex-1 min-w-0 text-center">
            <input appInput variant="plain" type="text" aria-label="Letterhead name" class="w-full text-center text-base sm:text-xl font-bold leading-tight" [readonly]="!canEdit()" [(ngModel)]="form.headerTitle" />
            <input appInput variant="plain" type="text" aria-label="Letterhead subtitle" class="w-full text-center text-xs sm:text-sm font-semibold" [readonly]="!canEdit()" [(ngModel)]="form.headerSubtitle" />
            <input appInput variant="plain" type="text" aria-label="Letterhead address" class="w-full text-center text-[11px] sm:text-xs" [readonly]="!canEdit()" [(ngModel)]="form.headerAddress" />
          </div>
          <img [src]="rightLogo" alt="Government of Rajasthan" class="w-14 h-14 object-contain shrink-0" />
        </div>
        <div class="mt-2 mb-3 border-b border-slate-900"></div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-bold">
          <div class="flex items-center gap-1 w-full sm:w-auto">
            <span class="shrink-0">File No.</span>
            <input appInput variant="plain" type="text" aria-label="File number" class="w-full sm:w-[26rem] font-bold" [readonly]="!canEdit()" [(ngModel)]="form.fileNo" />
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <span>Dated</span>
            <input appInput variant="plain" type="text" aria-label="Date" placeholder="the e-sign date" class="w-36 font-bold" [readonly]="!canEdit()" [(ngModel)]="form.dated" />
          </div>
        </div>

        <input appInput variant="plain" type="text" aria-label="Order title" class="w-full mt-6 mb-5 text-center font-bold underline underline-offset-4" [readonly]="!canEdit()" [(ngModel)]="form.title" />

        <div class="flex items-start gap-1 font-bold">
          <span class="shrink-0 pt-1">Subject:</span>
          <textarea appInput variant="plain" rows="2" aria-label="Subject" class="w-full font-bold resize-y" [readonly]="!canEdit()" [(ngModel)]="form.subject"></textarea>
        </div>
        <div class="flex items-start gap-1">
          <span class="shrink-0 pt-1 font-bold">Reference:</span>
          <textarea appInput variant="plain" rows="1" aria-label="Reference" class="w-full resize-y" [readonly]="!canEdit()" [(ngModel)]="form.reference"></textarea>
        </div>
        <textarea appInput variant="plain" rows="3" aria-label="Preamble" class="w-full mt-3 text-justify resize-y" [readonly]="!canEdit()" [(ngModel)]="form.preamble"></textarea>

        <!-- The sanction rows come from the order (district, sectors, target per agency); they are edited on the order page. -->
        <div class="mt-4 overflow-x-auto">
          <table appDocTable class="w-full border-collapse border border-slate-900 text-left">
            <thead>
              <tr class="font-bold align-top">
                <th class="border border-slate-900 p-1.5 w-12">Sr. No</th>
                <th class="border border-slate-900 p-1.5">Agency</th>
                <th class="border border-slate-900 p-1.5 w-16">Grade</th>
                <th class="border border-slate-900 p-1.5 w-32">District</th>
                <th class="border border-slate-900 p-1.5">Sector(s)</th>
                <th class="border border-slate-900 p-1.5 w-24 text-right">Target</th>
              </tr>
            </thead>
            <tbody>
              @for (row of order()!.lines; track row.id; let i = $index) {
                <tr class="align-top">
                  <td class="border border-slate-900 p-1.5">{{ i + 1 }}</td>
                  <td class="border border-slate-900 p-1.5">{{ row.agencyName }}</td>
                  <td class="border border-slate-900 p-1.5 text-center">{{ row.grade || '-' }}</td>
                  <td class="border border-slate-900 p-1.5">{{ row.districtName || '-' }}</td>
                  <td class="border border-slate-900 p-1.5">{{ sectorNames(row.sectors) }}</td>
                  <td class="border border-slate-900 p-1.5 text-right tabular-nums">{{ num(row.target ?? 0) }}</td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="border border-slate-900 p-3 text-center font-sans text-xs text-slate-500">No rows yet. Add them on the order page.</td></tr>
              }
              <tr class="font-bold">
                <td class="border border-slate-900 p-1.5 text-right" colspan="5">Total</td>
                <td class="border border-slate-900 p-1.5 text-right tabular-nums">{{ num(order()!.totalTarget) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-1 font-sans text-[11px] text-slate-500 print:hidden">
            The rows (district, sectors, target) are edited on the order page; this sheet edits the text around them.
          </p>
        </div>

        <!-- Terms -->
        <div class="mt-5">
          <p class="mb-1 font-bold">Terms and Conditions:-</p>
          <ol class="list-none p-0 space-y-1">
            @for (t of form.terms; track $index; let i = $index) {
              <li class="group flex items-start gap-1.5">
                <span class="shrink-0 w-6 pt-1 text-right">{{ i + 1 }}.</span>
                <textarea appInput variant="plain" rows="2" class="w-full text-justify resize-y" [attr.aria-label]="'Term ' + (i + 1)" [readonly]="!canEdit()" [(ngModel)]="t.text"></textarea>
                @if (canEdit()) {
                  <button appButton variant="ghost" size="sm" iconOnly class="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 print:hidden" (click)="form.terms.splice(i, 1)" title="Remove term" aria-label="Remove term">
                    <app-icon name="close" size="sm" />
                  </button>
                }
              </li>
            }
          </ol>
          @if (canEdit()) {
            <button appButton variant="outline" size="sm" class="mt-2 print:hidden" (click)="form.terms.push({ text: '' })">
              <app-icon name="plus" size="sm" />
              <span>Add Term</span>
            </button>
          }
        </div>

        <!-- Signatory printed on the order (empty: the e-signing user's name and designation) -->
        <div class="mt-14 flex flex-col items-end gap-0.5">
          <input appInput variant="plain" type="text" aria-label="Signatory name" placeholder="The e-signing user's name" class="w-72 text-right font-bold" [readonly]="!canEdit()" [(ngModel)]="form.signatoryName" />
          <input appInput variant="plain" type="text" aria-label="Signatory designation" placeholder="Designation" class="w-72 text-right" [readonly]="!canEdit()" [(ngModel)]="form.signatoryDesignation" />
        </div>

        <!-- Dispatch line above "Copy to" (left empty, it is not printed) -->
        <div class="mt-6 pt-4 border-t border-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-bold">
          <div class="flex items-center gap-1 w-full sm:w-auto">
            <span class="shrink-0">File No.</span>
            <input appInput variant="plain" type="text" aria-label="Dispatch file number" placeholder="Leave empty to leave this line out" class="w-full sm:w-[26rem] font-bold" [readonly]="!canEdit()" [(ngModel)]="form.dispatchFileNo" />
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <span>Dated</span>
            <input appInput variant="plain" type="text" aria-label="Dispatch date" class="w-36 font-bold" [readonly]="!canEdit()" [(ngModel)]="form.dispatchDated" />
          </div>
        </div>

        <div class="mt-6">
          <p class="mb-1.5">Copy to:-</p>
          <ol class="list-none p-0 pl-10 space-y-1">
            @for (item of form.copyTo; track $index; let i = $index) {
              <li class="group flex items-center gap-1.5">
                <span class="shrink-0 w-6 text-right">{{ i + 1 }}.</span>
                <input appInput variant="plain" type="text" class="w-full" [attr.aria-label]="'Copy to ' + (i + 1)" [readonly]="!canEdit()" [(ngModel)]="item.text" />
                @if (canEdit()) {
                  <button appButton variant="ghost" size="sm" iconOnly class="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 print:hidden" (click)="form.copyTo.splice(i, 1)" title="Remove row" aria-label="Remove row">
                    <app-icon name="close" size="sm" />
                  </button>
                }
              </li>
            }
          </ol>
          @if (canEdit()) {
            <button appButton variant="outline" size="sm" class="mt-2 print:hidden" (click)="form.copyTo.push({ text: '' })">
              <app-icon name="plus" size="sm" />
              <span>Add Row</span>
            </button>
          }
        </div>

        <!-- Footer lines under a rule -->
        <div class="mt-8 pt-2 border-t border-slate-900 space-y-0.5">
          @for (f of form.footerLines; track $index; let i = $index) {
            <div class="group flex items-center gap-1.5">
              <input appInput variant="plain" type="text" class="w-full text-center text-[11px]" [attr.aria-label]="'Footer line ' + (i + 1)" [readonly]="!canEdit()" [(ngModel)]="f.text" />
              @if (canEdit()) {
                <button appButton variant="ghost" size="sm" iconOnly class="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 print:hidden" (click)="form.footerLines.splice(i, 1)" title="Remove line" aria-label="Remove line">
                  <app-icon name="close" size="sm" />
                </button>
              }
            </div>
          }
          @if (canEdit()) {
            <button appButton variant="outline" size="sm" class="mt-1 print:hidden" (click)="form.footerLines.push({ text: '' })">
              <app-icon name="plus" size="sm" />
              <span>Add Footer Line</span>
            </button>
          }
        </div>

        @if (order()!.placeholders.length > 0) {
          <p class="mt-6 font-sans text-[11px] text-slate-500 print:hidden">
            Placeholders filled in on the PDF: {{ order()!.placeholders.join(', ') }}
          </p>
        }
      }

      <ng-container actions>
        @if (order(); as o) {
          @if (o.drafts.length > 0) {
            <button appButton variant="outline" size="lg" [disabled]="busy()" (click)="viewDraft()">
              <app-icon name="eye" size="sm" />
              <span>View Draft PDF</span>
            </button>
          }
          @if (canEdit()) {
            <button appButton variant="outline" size="lg" [disabled]="busy()" (click)="save(false)">{{ busy() === 'save' ? 'Saving...' : 'Save Draft' }}</button>
          }
          @if (canEdit() && canGenerate()) {
            <button appButton size="lg" [disabled]="busy()" (click)="save(true)">{{ busy() === 'generate' ? 'Generating...' : 'Save & Generate Draft' }}</button>
          }
        }
      </ng-container>
    </app-document-page>
  `
})
export class SanctionDraftEditorComponent implements OnInit {
  private readonly service = inject(SanctionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly leftLogo = DEFAULT_LEFT_LOGO_URL;
  protected readonly rightLogo = DEFAULT_RIGHT_LOGO_URL;

  readonly order = signal<SanctionDetail | null>(null);
  readonly loadError = signal('');
  readonly toast = signal('');
  /** 'save' | 'generate' while a request runs, else ''. */
  readonly busy = signal('');
  form: SanctionDraftForm | null = null;
  private id = 0;

  /** The text is edited once a draft has been generated (Generate Draft on the order page comes first). */
  readonly hasDraft = computed(() => (this.order()?.drafts.length ?? 0) > 0);
  readonly canEdit = computed(() => this.hasDraft() && canDo(this.order(), 'edit'));
  readonly canGenerate = computed(() => canDo(this.order(), 'generate'));
  readonly subtitle = computed(() => {
    const o = this.order();
    if (!o) return '';
    if (!this.hasDraft()) return `${o.schemeName} · ${o.financialYear}. Generate the draft on the order page first, then edit it here.`;
    return this.canEdit()
      ? `${o.schemeName} · ${o.financialYear}. Edit the order below and save; "Save & Generate Draft" updates the draft PDF.`
      : `${o.schemeName} · ${o.financialYear}. This order can no longer be edited.`;
  });

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(this.id) || this.id <= 0) {
      this.loadError.set('Open the draft from the sanction order.');
      return;
    }
    this.service
      .get(this.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: o => this.apply(o),
        error: (e: unknown) => this.loadError.set(e instanceof ApiError ? e.message : 'The sanction order could not be loaded.')
      });
  }

  protected num = formatNumber;

  sectorNames(sectors: { name: string }[]): string {
    return sectors.map(s => s.name).join(', ') || '-';
  }

  back(): void {
    void this.router.navigate(['/admin/sanction-orders', this.id]);
  }

  /** Saves the text (signer and financial year unchanged); with `generate` also renders the draft PDF again. */
  save(generate: boolean): void {
    const o = this.order();
    if (!o || !this.form || this.busy()) return;
    this.busy.set(generate ? 'generate' : 'save');
    this.service
      .saveContent(o, { content: this.toContent(this.form), signerSsoId: o.signer?.ssoId ?? '', financialYear: o.financialYear || null })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.apply(saved);
          if (!generate) {
            this.busy.set('');
            this.showToast('Draft saved.');
            return;
          }
          this.service
            .generate(saved)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: generated => {
                this.busy.set('');
                this.apply(generated);
                this.showToast('Draft saved and the draft PDF generated.');
              },
              error: (e: unknown) => {
                this.busy.set('');
                this.showToast(e instanceof ApiError ? e.message : 'The draft PDF could not be generated.', 5000);
              }
            });
        },
        error: (e: unknown) => {
          this.busy.set('');
          this.showToast(e instanceof ApiError ? e.message : 'The draft could not be saved.', 5000);
        }
      });
  }

  viewDraft(): void {
    this.service.draftPdf(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  private apply(o: SanctionDetail): void {
    this.order.set(o);
    const c = o.content ?? {};
    this.form = {
      headerTitle: text(c, 'headerTitle'),
      headerSubtitle: text(c, 'headerSubtitle'),
      headerAddress: text(c, 'headerAddress'),
      fileNo: text(c, 'fileNo'),
      dated: text(c, 'dated'),
      title: text(c, 'title'),
      subject: text(c, 'subject'),
      reference: text(c, 'reference'),
      preamble: text(c, 'preamble'),
      terms: lines(c, 'terms'),
      signatoryName: text(c, 'signatoryName'),
      signatoryDesignation: text(c, 'signatoryDesignation'),
      dispatchFileNo: text(c, 'dispatchFileNo'),
      dispatchDated: text(c, 'dispatchDated'),
      copyTo: lines(c, 'copyTo'),
      footerLines: lines(c, 'footerLines')
    };
  }

  /** The PUT body's content: trimmed text (empty -> null, so the template text applies), empty lines dropped. */
  private toContent(f: SanctionDraftForm): SanctionContent {
    const t = (v: string) => v.trim() || null;
    const list = (items: { text: string }[]) => items.map(i => i.text.trim()).filter(Boolean);
    return {
      headerTitle: t(f.headerTitle),
      headerSubtitle: t(f.headerSubtitle),
      headerAddress: t(f.headerAddress),
      fileNo: t(f.fileNo),
      dated: t(f.dated),
      title: t(f.title),
      subject: t(f.subject),
      reference: t(f.reference),
      preamble: t(f.preamble),
      terms: list(f.terms),
      signatoryName: t(f.signatoryName),
      signatoryDesignation: t(f.signatoryDesignation),
      dispatchFileNo: t(f.dispatchFileNo),
      dispatchDated: t(f.dispatchDated),
      copyTo: list(f.copyTo),
      footerLines: list(f.footerLines)
    };
  }

  private showToast(message: string, durationMs = 2500): void {
    this.toast.set(message);
    setTimeout(() => this.toast.set(''), durationMs);
  }
}
