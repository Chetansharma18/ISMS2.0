import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonComponent, DocumentPageComponent, IconComponent, openBlob } from '../../shared';
import { ClauseListComponent } from '../eoi/components/document-editor/clause-list.component';
import { DEFAULT_LEFT_LOGO_URL, DEFAULT_RIGHT_LOGO_URL } from '../eoi/components/document-editor/document-editor.util';
import { FileNoDateRowComponent } from '../eoi/components/document-editor/file-no-date-row.component';
import { LetterheadComponent } from '../eoi/components/document-editor/letterhead.component';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import { SanctionFooterComponent } from '../eoi/pages/eoi-sanction-editor/components/sanction-footer.component';
import { IpaQualificationBlockComponent } from '../eoi/pages/ipa-editor/components/ipa-qualification-block.component';
import { IpaRecipientBlockComponent } from '../eoi/pages/ipa-editor/components/ipa-recipient-block.component';
import { IpaSignatoryBlockComponent } from '../eoi/pages/ipa-editor/components/ipa-signatory-block.component';
import { IpaSubjectBlockComponent } from '../eoi/pages/ipa-editor/components/ipa-subject-block.component';
import { IpaTargetSummaryTableComponent } from '../eoi/pages/ipa-editor/components/ipa-target-summary-table.component';
import type { TargetSummaryRow } from '../eoi/pages/ipa-editor/ipa-editor.model';
import { formatDateTime } from '../sanction-orders/sanction-orders.util';
import { IpaCourseLinesComponent } from './components/ipa-course-lines.component';
import { IpaApiService } from './ipa-api.service';
import type { IpaDetail, IpaOptions } from './ipa.models';
import { IpaContentForm, IpaLineForm, batchProblems, batchSizeLookup, contentChanged, inr, linesChanged, newLineForm, toContent, toContentForm, toLineForm, toLineRequest, totals } from './ipa.util';

/**
 * One In-Principal Approval (`/admin/ipa/edit/:id`), in the layout of the printed IPA. A draft is edited here and saved
 * to the backend; "View PDF" shows it exactly as it will print. Signing and publishing are done for the whole EOI from
 * the companies page. A signed or published IPA is shown read-only (its signed PDF).
 *
 * Child blocks edit the form's strings and lists in place, so this page stays on default change detection.
 */
@Component({
  selector: 'app-ipa-order-editor',
  standalone: true,
  imports: [
    DocumentPageComponent, ButtonComponent, IconComponent, LetterheadComponent, FileNoDateRowComponent, IpaRecipientBlockComponent,
    IpaSubjectBlockComponent, IpaCourseLinesComponent, IpaTargetSummaryTableComponent, IpaQualificationBlockComponent, ClauseListComponent,
    IpaSignatoryBlockComponent, SanctionFooterComponent
  ],
  template: `
    <app-document-page [title]="title()" [badge]="ipa()?.ipa?.status ?? ''" [subtitle]="subtitle()" backLabel="Back to Companies" [toast]="toast()" (back)="goBack()">
      @if (loadError()) {
        <p class="m-0 font-sans text-xs text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (!ipa() || !form) {
        <p class="m-0 font-sans text-xs text-slate-500">Loading the IPA...</p>
      } @else if (!canEdit()) {
        <div class="font-sans text-xs space-y-2">
          <p class="m-0 text-slate-700">
            {{ ipa()!.ipa.seqLabel }} of {{ ipa()!.ipa.agencyName }} is {{ ipa()!.ipa.status.toLowerCase() }}
            @if (ipa()!.ipa.ipaNo) { as <span class="font-semibold tabular-nums">{{ ipa()!.ipa.ipaNo }}</span> }
            @if (ipa()!.ipa.signedAt) { · signed {{ dateTime(ipa()!.ipa.signedAt) }} by {{ ipa()!.ipa.signedByName }} }
            @if (ipa()!.ipa.publishedAt) { · published {{ dateTime(ipa()!.ipa.publishedAt) }} }
          </p>
          <p class="m-0 text-slate-500">It can no longer be changed. More training for the company is a new IPA (Additional IPA on the companies page).</p>
          @if (ipa()!.snapshotHash) { <p class="m-0 text-[11px] text-slate-500 tabular-nums">Record fingerprint: {{ ipa()!.snapshotHash }}</p> }
        </div>
      } @else {
        <app-letterhead [official]="true" [(headerTitle)]="form.headerTitle" [(headerSubtitle)]="form.headerSubtitle" [(headerAddress)]="form.headerAddress"
          [leftLogoUrl]="leftLogo" [rightLogoUrl]="rightLogo" />
        <app-file-no-date-row [official]="true" [showFileLabel]="false" [(fileNo)]="form.fileNo" [(date)]="form.dated" marginClass="mb-3" />
        <app-ipa-recipient-block [(recipientName)]="form.recipientName" [(recipientAddress1)]="form.recipientAddress1"
          [(recipientAddress2)]="form.recipientAddress2" [(recipientSar)]="form.recipientSar" />
        <app-ipa-subject-block [(referenceNo)]="form.reference" [(subjectText)]="form.subject" [(preambleText)]="form.preamble" />
        @if (ipa()!.placeholders.length) {
          <p class="m-0 mb-2 font-sans text-[11px] text-slate-500 print:hidden">Filled in on the PDF: {{ ipa()!.placeholders.join(', ') }}.</p>
        }
        <app-ipa-course-lines [rows]="lines" [options]="options()" [batchSizeOf]="batchSizeOf()" [(piaName)]="form.piaName" [(sdcAddress)]="form.sdcAddress"
          (addRow)="lines.push(newLine(lines[lines.length - 1], lines.length ? batchSizeOf()(lines[lines.length - 1]) : ipa()!.budget.batchSize))" (removeRow)="lines.splice($event, 1)" />
        <app-ipa-target-summary-table [rows]="summaryRows()" />
        <app-ipa-qualification-block [(note)]="form.qualificationNote" [(title)]="form.qualificationTitle" [(text)]="form.qualificationText" />
        <app-clause-list [official]="true" [clauses]="form.terms" intro="IPA is issued subject to following terms and conditions: -"
          listClass="list-none m-0 p-0 space-y-1.5 text-slate-900" labelClass="shrink-0 w-6" labelFormat="alpha"
          (add)="form.terms.push('')" (remove)="form.terms.splice($event, 1)" />
        <app-ipa-signatory-block [copyToList]="form.copyTo" />
        <app-sanction-footer [lines]="form.footerLines" [editable]="true" />
      }

      <ng-container actions>
        @if (ipa(); as d) {
          <button appButton variant="outline" size="lg" [disabled]="busy()" (click)="viewPdf()">
            <app-icon name="eye" size="sm" />
            <span>{{ d.ipa.status === 'Draft' ? 'View PDF' : 'View Signed IPA' }}</span>
          </button>
          @if (has('discard')) {
            <button appButton variant="danger" size="lg" [disabled]="busy()" (click)="discard()">Discard</button>
          }
          @if (canEdit()) {
            <button appButton size="lg" [disabled]="busy() || !changed()" (click)="save()">{{ busy() ? 'Saving...' : 'Save' }}</button>
          }
        }
      </ng-container>

      @if (ipa(); as d) {
        <div afterSheet class="font-sans bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-3">
          <p class="m-0 text-slate-700 tabular-nums">
            Target on screen {{ inr(screenTarget()) }} · the company may take {{ inr(d.ownRemaining) }} of its own sanctioned {{ inr(d.sanctioned) }}
            @if (d.poolAvailable) { plus {{ inr(d.poolAvailable) }} from the free pool (any district and sector) }
          </p>
          <!-- The scheme budget: RSLDC users only, never printed or sent to the company. -->
          <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 tabular-nums">
            <span class="block font-semibold text-slate-900">Scheme budget (Finance Master, not printed)</span>
            @if (!d.budget.schemeFinanceReady) {
              <span class="block text-amber-800">The scheme has no approved Scheme Finance. Set it up in Finance Master.</span>
            } @else if (d.ipa.status === 'Draft') {
              <span class="block">Available {{ inr(d.budget.schemeAvailable ?? 0) }} · this IPA {{ inr(d.budget.thisIpa) }} · after this IPA {{ inr(d.budget.afterThisIpa ?? 0) }}</span>
              @if (d.budget.held) { <span class="block text-amber-800">Budget is low: this IPA stays a draft until the scheme budget is raised.</span> }
            } @else {
              <span class="block">This IPA holds {{ inr(d.budget.thisIpa) }} of the scheme budget · available now {{ inr(d.budget.schemeAvailable ?? 0) }}</span>
            }
            @if (batchIssues().length) { <span class="block text-amber-800">{{ batchIssues().join(' ') }}</span> }
          </div>
          @if (d.ipa.status === 'Draft') {
            @if (d.blockers.length) {
              <div class="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <span class="block font-semibold">Before it can be signed</span>
                @for (b of d.blockers; track b.rule) { <span class="block">{{ b.message }}</span> }
              </div>
            } @else {
              <p class="m-0 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800">Ready to sign. Sign it with the other ready IPAs of the EOI from the companies page.</p>
            }
          }
          <div>
            <span class="block font-semibold text-slate-900 mb-1">History</span>
            @for (t of d.timeline; track t.id) {
              <span class="block text-slate-600">{{ dateTime(t.at) }} · {{ t.actorName || t.actorSsoId }} · {{ t.action }}{{ t.remark ? ': ' + t.remark : '' }}</span>
            }
          </div>
        </div>
      }
    </app-document-page>
  `
})
export class IpaOrderEditorComponent implements OnInit {
  private readonly api = inject(IpaApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly inr = inr;
  protected readonly leftLogo = DEFAULT_LEFT_LOGO_URL;
  protected readonly rightLogo = DEFAULT_RIGHT_LOGO_URL;
  readonly ipa = signal<IpaDetail | null>(null);
  readonly options = signal<IpaOptions | null>(null);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly toast = signal('');
  /** The text and rows being edited (plain objects, edited in place by the blocks). */
  form: IpaContentForm | null = null;
  lines: IpaLineForm[] = [];
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.loadError.set('This IPA link is not valid. Open the IPA from the companies page.');
      return;
    }
    this.api.get(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: d => this.apply(d),
      error: (e: unknown) => this.loadError.set(errorText(e, 'The IPA could not be loaded.'))
    });
    this.api.options().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: o => this.options.set(o), error: () => {} });
    this.destroyRef.onDestroy(() => clearTimeout(this.toastTimer));
  }

  protected title(): string {
    const d = this.ipa();
    return d ? `${d.ipa.status === 'Draft' ? 'Draft ' : ''}${d.ipa.seqLabel} · ${d.ipa.agencyName}` : 'In-Principal Approval';
  }

  protected subtitle(): string {
    const d = this.ipa();
    return d ? `${d.ipa.eoiRefNo} · ${d.schemeName} · FY ${d.financialYear} · Sanction Order ${d.sanctionOrderNo}` : '';
  }

  protected summaryRows(): TargetSummaryRow[] {
    return (this.ipa()?.summary ?? []).map((r, i) => ({ sNo: i + 1, particular: r.particular, value: r.value }));
  }

  protected newLine = newLineForm;
  protected screenTarget = (): number => totals(this.lines).target;
  protected dateTime = formatDateTime;

  /** Whether the backend offers the action now ("edit" is the backend's "save" link). */
  has(action: string): boolean {
    const actions = this.ipa()?.actions ?? {};
    return !!actions[(action === 'edit' ? 'save' : action) as keyof IpaDetail['actions']];
  }

  /** Batch rules of the rows on screen (the backend checks the same when signing). */
  /** A row's trainees per batch: its course's (Course Finance), else 30. */
  protected readonly batchSizeOf = computed(() => batchSizeLookup(this.ipa()?.budget));
  protected batchIssues = (): string[] => batchProblems(this.lines, this.batchSizeOf());

  canEdit(): boolean {
    return this.has('edit');
  }

  changed(): boolean {
    const d = this.ipa();
    return !!d && !!this.form && (contentChanged(this.form, d.content) || linesChanged(this.lines, d.lines));
  }

  save(): void {
    const d = this.ipa();
    if (!d || !this.form) return;
    this.busy.set(true);
    this.api.save(d, { content: toContent(this.form), lines: this.lines.map(toLineRequest) }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.apply(saved);
        this.showToast(saved.blockers.length ? 'Saved. Some items still stop it from being signed.' : 'Saved. It is ready to sign.');
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.showToast(errorText(e, 'The IPA could not be saved.'));
      }
    });
  }

  discard(): void {
    const d = this.ipa();
    if (!d || !window.confirm(`Discard ${d.ipa.seqLabel} of ${d.ipa.agencyName}? Its target is free again.`)) return;
    this.busy.set(true);
    this.api.discard(d).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.goBack();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.showToast(errorText(e, 'The IPA could not be discarded.'));
      }
    });
  }

  /** The view API: a draft as it will print (save first to see unsaved edits), a signed IPA as signed. */
  viewPdf(): void {
    const d = this.ipa();
    if (!d) return;
    if (this.changed()) this.showToast('The PDF shows the saved IPA. Save to see your changes in it.');
    this.busy.set(true);
    this.api.pdf(d.ipa.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        openBlob(blob);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.showToast(errorText(e, 'The PDF could not be opened.'));
      }
    });
  }

  goBack(): void {
    const ref = this.ipa()?.ipa.eoiRefNo;
    void this.router.navigate(ref ? ['/admin/ipa/companies'] : ['/admin/ipa'], ref ? { queryParams: { eoiRefNo: ref } } : {});
  }

  private apply(d: IpaDetail): void {
    this.ipa.set(d);
    this.form = toContentForm(d.content);
    this.lines = d.lines.map(toLineForm);
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 4000);
  }
}
