import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonComponent, DocumentPageComponent, InputDirective } from '../../shared';
import { ClauseListComponent } from '../eoi/components/document-editor/clause-list.component';
import { DEFAULT_LEFT_LOGO_URL, DEFAULT_RIGHT_LOGO_URL } from '../eoi/components/document-editor/document-editor.util';
import { FileNoDateRowComponent } from '../eoi/components/document-editor/file-no-date-row.component';
import { LetterheadComponent } from '../eoi/components/document-editor/letterhead.component';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import { IpaQualificationBlockComponent } from '../eoi/pages/ipa-editor/components/ipa-qualification-block.component';
import { IpaSignatoryBlockComponent } from '../eoi/pages/ipa-editor/components/ipa-signatory-block.component';
import { IpaSubjectBlockComponent } from '../eoi/pages/ipa-editor/components/ipa-subject-block.component';
import { SanctionFooterComponent } from '../eoi/pages/eoi-sanction-editor/components/sanction-footer.component';
import { formatDateTime } from '../sanction-orders/sanction-orders.util';
import { IpaApiService } from './ipa-api.service';
import type { IpaTemplate } from './ipa.models';
import { IpaContentForm, contentChanged, toContent, toContentForm } from './ipa.util';

/**
 * The IPA text of one EOI (`?eoiRefNo=`): letterhead, file number, reference, subject, preamble, qualification note,
 * terms, CC list and signatory. Every save is a new version; new IPA drafts copy the newest one (drafts already made
 * keep their own text). The company's name, address and courses are filled in each IPA.
 * Child blocks edit the form in place, so this page stays on default change detection.
 */
@Component({
  selector: 'app-ipa-template',
  standalone: true,
  imports: [
    FormsModule, DocumentPageComponent, ButtonComponent, InputDirective, LetterheadComponent, FileNoDateRowComponent, IpaSubjectBlockComponent,
    IpaQualificationBlockComponent, ClauseListComponent, IpaSignatoryBlockComponent, SanctionFooterComponent
  ],
  template: `
    <app-document-page [title]="'IPA Text · ' + eoiRefNo" [badge]="badge()" [subtitle]="subtitle()" backLabel="Back to IPA" [toast]="toast()" (back)="goBack()">
      @if (loadError()) {
        <p class="m-0 font-sans text-xs text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (!form) {
        <p class="m-0 font-sans text-xs text-slate-500">Loading the IPA text...</p>
      } @else {
        <p class="mt-0 mb-4 p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-sans text-xs text-slate-600 leading-relaxed">
          Placeholders filled in on each IPA: {{ template()!.placeholders.join(' ') }}. The company's name, address and courses are entered on each IPA.
        </p>
        <app-letterhead [official]="true" [(headerTitle)]="form.headerTitle" [(headerSubtitle)]="form.headerSubtitle" [(headerAddress)]="form.headerAddress"
          [leftLogoUrl]="leftLogo" [rightLogoUrl]="rightLogo" />
        <app-file-no-date-row [official]="true" [showFileLabel]="false" [(fileNo)]="form.fileNo" [(date)]="form.dated" marginClass="mb-3" />
        <app-ipa-subject-block [(referenceNo)]="form.reference" [(subjectText)]="form.subject" [(preambleText)]="form.preamble" />
        <app-ipa-qualification-block [(note)]="form.qualificationNote" [(title)]="form.qualificationTitle" [(text)]="form.qualificationText" />
        <app-clause-list [official]="true" [clauses]="form.terms" intro="IPA is issued subject to following terms and conditions: -"
          listClass="list-none m-0 p-0 space-y-1.5 text-slate-900" labelClass="shrink-0 w-6" labelFormat="alpha"
          (add)="form.terms.push('')" (remove)="form.terms.splice($event, 1)" />
        <div class="mt-6 flex flex-col items-end gap-1 font-sans text-xs">
          <label class="sr-only" for="ipa-signatory-title">Signatory title</label>
          <input appInput id="ipa-signatory-title" class="w-64 text-right font-semibold" placeholder="Signatory title" [(ngModel)]="form.signatoryTitle" />
          <label class="sr-only" for="ipa-signatory-sub">Signatory line</label>
          <input appInput id="ipa-signatory-sub" class="w-64 text-right" placeholder="Signatory line" [(ngModel)]="form.signatorySub" />
        </div>
        <app-ipa-signatory-block [copyToList]="form.copyTo" />
        <app-sanction-footer [lines]="form.footerLines" [editable]="canEdit()" />
      }

      <ng-container actions>
        @if (canEdit()) {
          <button appButton size="lg" [disabled]="busy() || !changed()" (click)="save()">{{ busy() ? 'Saving...' : 'Save as New Version' }}</button>
        }
      </ng-container>

      @if (template(); as t) {
        <div afterSheet class="font-sans bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-1">
          <h3 class="m-0 mb-1 text-sm font-semibold text-slate-900">Versions of this EOI's IPA text</h3>
          @for (v of t.versions; track v.version) {
            <span class="block text-slate-600">Version {{ v.version }} · saved {{ dateTime(v.createdAt) }} by {{ v.createdBy }}</span>
          } @empty {
            <span class="block text-slate-500">Nothing saved yet: new IPAs use the built-in text.</span>
          }
        </div>
      }
    </app-document-page>
  `
})
export class IpaTemplateComponent implements OnInit {
  private readonly api = inject(IpaApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly eoiRefNo = this.route.snapshot.queryParamMap.get('eoiRefNo') ?? '';
  protected readonly leftLogo = DEFAULT_LEFT_LOGO_URL;
  protected readonly rightLogo = DEFAULT_RIGHT_LOGO_URL;
  protected readonly dateTime = formatDateTime;
  readonly template = signal<IpaTemplate | null>(null);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly toast = signal('');
  form: IpaContentForm | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    if (!this.eoiRefNo) {
      this.loadError.set('Open the IPA text from the IPA page.');
      return;
    }
    this.api.template(this.eoiRefNo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: t => this.apply(t),
      error: (e: unknown) => this.loadError.set(errorText(e, 'The IPA text could not be loaded.'))
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.toastTimer));
  }

  protected badge(): string {
    const t = this.template();
    return !t ? '' : t.version === null ? 'Built-in text' : `Version ${t.version}`;
  }

  protected subtitle(): string {
    return this.template()?.schemeName ?? '';
  }

  /** From the backend: the signed-in user's role holds IpaTemplates POST. */
  canEdit(): boolean {
    return !!this.template()?.canEdit;
  }

  changed(): boolean {
    const t = this.template();
    return !!t && !!this.form && (t.version === null || contentChanged(this.form, t.content));
  }

  save(): void {
    if (!this.form) return;
    this.busy.set(true);
    this.api.saveTemplate(this.eoiRefNo, toContent(this.form)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: t => {
        this.busy.set(false);
        this.apply(t);
        this.showToast(`Saved as version ${t.version}. New IPA drafts of this EOI use it.`);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.showToast(errorText(e, 'The IPA text could not be saved.'));
      }
    });
  }

  goBack(): void {
    void this.router.navigate(['/admin/ipa/companies'], { queryParams: { eoiRefNo: this.eoiRefNo } });
  }

  private apply(t: IpaTemplate): void {
    this.template.set(t);
    this.form = toContentForm(t.content);
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 4000);
  }
}
