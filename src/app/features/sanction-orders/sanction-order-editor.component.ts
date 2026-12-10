import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { ButtonComponent, DocumentPageComponent, IconComponent, OtpDialogComponent } from '../../shared';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import { SanctionLetterHeadComponent } from './components/sanction-letter-head.component';
import { SanctionLetterTailComponent } from './components/sanction-letter-tail.component';
import { SanctionPanelComponent } from './components/sanction-panel.component';
import { SanctionReasonModalComponent } from './components/sanction-reason-modal.component';
import { SanctionTargetsComponent } from './components/sanction-targets.component';
import type { SanctionCompany, SanctionOptions, SanctionOrderDetail, SanctionSigner } from './sanction-orders.models';
import { SanctionOrdersService } from './sanction-orders.service';
import { ContentForm, LineForm, contentChanged, toContent, toContentForm, toLineRequest } from './sanction-orders.util';

type ReasonDialog = { kind: 'exclude'; company: SanctionCompany } | { kind: 'cancel' };

/**
 * One sanction order, on the backend. The sheet follows the RSLDC sanction order: letterhead, File No. and date,
 * title, subject, reference, preamble, the targets table, terms and conditions, signatory and "Copy to". On a draft
 * the text and the target lines are edited here; below the sheet are the readiness checklist, the agencies, the
 * signing authority, the drafts and the history.
 *
 * Flow: edit -> Generate Draft -> the chosen signing authority e-signs (OTP) -> a publisher releases it (OTP).
 * What each user may do comes from the order's `actions` (permissions, status and the two-person rule).
 */
@Component({
  selector: 'app-sanction-order-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule, DocumentPageComponent, ButtonComponent, IconComponent, SanctionLetterHeadComponent, SanctionLetterTailComponent,
    SanctionTargetsComponent, SanctionPanelComponent, OtpDialogComponent, SanctionReasonModalComponent
  ],
  template: `
    <app-document-page [title]="pageTitle()" [badge]="badge()" [subtitle]="subtitle()" backLabel="Back to Sanction Orders" [toast]="toast()" (back)="goBack()">
      @if (loadError()) {
        <p class="m-0 font-sans text-xs text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (!order() || !form) {
        <p class="m-0 font-sans text-xs text-slate-500">Loading the sanction order...</p>
      } @else {
        <app-sanction-letter-head [form]="form" [editable]="canEdit()" [orderNo]="order()!.orderNo" [placeholders]="order()!.placeholders" />

        <div class="mt-3">
          <app-sanction-targets [order]="order()!" [options]="options()" [editable]="canEdit()" [busy]="busy()"
            (save)="saveLine($event)" (remove)="deleteLine($event)" (add)="addLine($event)" (include)="includeById($event)" />
        </div>

        <app-sanction-letter-tail [form]="form" [editable]="canEdit()" />
      }

      <ng-container actions>
        @if (order(); as o) {
          @if (o.signedUrl) {
            <button appButton variant="outline" size="lg" [disabled]="busy()" (click)="viewSigned()">
              <app-icon name="document-download" size="sm" />
              <span>View Signed Order</span>
            </button>
          } @else if (o.drafts.length) {
            <button appButton variant="outline" size="lg" [disabled]="busy()" (click)="viewDraft()">
              <app-icon name="eye" size="sm" />
              <span>View Draft</span>
            </button>
          }
          @if (has('discard')) {
            <button appButton variant="danger" size="lg" [disabled]="busy()" (click)="discard()">Discard</button>
          }
          @if (has('cancel')) {
            <button appButton variant="danger" size="lg" [disabled]="busy()" (click)="dialog.set({ kind: 'cancel' })">Cancel Order</button>
          }
          @if (canEdit()) {
            <button appButton variant="outline" size="lg" [disabled]="busy()" title="Replace the text with the scheme's current template" (click)="reloadTemplate()">
              <app-icon name="refresh" size="sm" />
              <span>Reload from Template</span>
            </button>
            <button appButton variant="outline" size="lg" [disabled]="busy() || !textChanged()" (click)="saveText()">{{ saving() ? 'Saving...' : 'Save Text' }}</button>
          }
          @if (has('generate')) {
            <button appButton variant="secondary" size="lg" [disabled]="busy()" (click)="generate()">
              <app-icon name="refresh" size="sm" />
              <span>Generate Draft</span>
            </button>
          }
          @if (o.status === 'Draft') {
            <button appButton size="lg" [disabled]="busy() || !has('esign')" [attr.title]="eSignNote()" (click)="otpMode.set('esign')">
              <app-icon name="shield-check" size="sm" />
              <span>E-Sign</span>
            </button>
          }
          @if (has('publish')) {
            <button appButton size="lg" [disabled]="busy()" (click)="otpMode.set('publish')">
              <app-icon name="upload" size="sm" />
              <span>Publish</span>
            </button>
          }
        }
      </ng-container>

      @if (order(); as o) {
        <app-sanction-panel afterSheet [order]="o" [signers]="signers()" [financialYears]="options()?.financialYears ?? []" [editable]="canEdit()" [busy]="busy()"
          (exclude)="dialog.set({ kind: 'exclude', company: $event })" (include)="include($event)"
          (signer)="chooseSigner($event)" (financialYear)="chooseYear($event)" (viewDraft)="viewDraft($event)" (openOrder)="openOther($event)" />
      }

      @if (otpMode() && order(); as o) {
        <app-otp-dialog overlay
          [title]="otpMode() === 'esign' ? 'E-Sign Sanction Order' : 'Publish Sanction Order'"
          [subtitle]="o.eoiRefNo + ' · ' + o.schemeName"
          [action]="otpMode() === 'esign' ? 'sanction-sign' : 'sanction-publish'" [refId]="o.id"
          [submit]="otpMode() === 'esign' ? eSign : publish" [confirmLabel]="otpMode() === 'esign' ? 'E-Sign' : 'Publish'"
          (done)="afterOtp($any($event))" (close)="otpMode.set(null)">
          @if (otpMode() === 'esign') {
            Signing gives the order its number, puts your e-signature on every page and freezes the targets ({{ o.totalTarget }} candidates).
          } @else {
            Publishing releases {{ o.orderNo }} and notifies every agency on it by SMS, email and portal notice. It cannot be undone.
          }
        </app-otp-dialog>
      }
      @if (dialog(); as d) {
        <app-sanction-reason-modal overlay
          [title]="d.kind === 'cancel' ? 'Cancel Sanction Order' : 'Leave out ' + d.company.agencyName"
          [subtitle]="d.kind === 'cancel' ? 'The EOI can then get a new sanction order. The number is not reused.' : 'Its target lines are removed from the order.'"
          [confirmLabel]="d.kind === 'cancel' ? 'Cancel Order' : 'Leave Out'"
          [danger]="d.kind === 'cancel'" [busy]="busy()" [error]="dialogError()"
          (confirm)="confirmReason(d, $event)" (close)="closeDialog()" />
      }
    </app-document-page>
  `
})
export class SanctionOrderEditorComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SanctionOrdersService);
  private readonly destroyRef = inject(DestroyRef);


  readonly order = signal<SanctionOrderDetail | null>(null);
  readonly options = signal<SanctionOptions | null>(null);
  readonly signers = signal<SanctionSigner[]>([]);
  readonly loadError = signal('');
  readonly toast = signal('');
  readonly working = signal(false);
  readonly saving = signal(false);
  readonly busy = computed(() => this.working() || this.saving());
  readonly otpMode = signal<'esign' | 'publish' | null>(null);
  readonly dialog = signal<ReasonDialog | null>(null);
  readonly dialogError = signal('');
  /** The text being edited (plain object, bound with ngModel). */
  form: ContentForm | null = null;
  private id = 0;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  readonly canEdit = computed(() => this.has('edit'));
  readonly badge = computed(() => {
    const o = this.order();
    return o ? (o.revisionNo ? `${o.status} · Revision ${o.revisionNo}` : o.status) : '';
  });
  readonly pageTitle = computed(() => {
    const o = this.order();
    return o ? `${o.status === 'Draft' ? 'Draft ' : ''}Sanction Order · ${o.eoiRefNo}` : 'Sanction Order';
  });
  readonly subtitle = computed(() => {
    const o = this.order();
    if (!o) return '';
    const base = `${o.schemeName} · FY ${o.financialYear}`;
    switch (o.status) {
      case 'Draft': return `${base}. Edit the text and the targets, generate the draft, then the signing authority e-signs it.`;
      case 'Signed': return `${base}. E-signed by ${o.signedByName}. Publish it to release it to the agencies.`;
      case 'Released': return `${base}. Released to the agencies.`;
      case 'Cancelled': return `${base}. Cancelled: ${o.cancelReason}`;
      default: return `${base}. Discarded.`;
    }
  });
  readonly eSignNote = computed(() => {
    const o = this.order();
    if (!o || this.has('esign')) return null;
    if (o.blockers.length) return o.blockers.map(b => b.message).join(' ');
    return 'Only the chosen signing authority, who did not prepare or edit the order, can e-sign it.';
  });

  ngOnInit(): void {
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.id = Number(params['id']);
      if (!Number.isInteger(this.id) || this.id <= 0) {
        this.loadError.set('This sanction order link is not valid. Open the order from the Sanction Order list.');
        return;
      }
      this.load();
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.toastTimer));
  }

  has(action: string): boolean {
    return !!this.order()?.actions.includes(action as SanctionOrderDetail['actions'][number]);
  }

  textChanged(): boolean {
    const o = this.order();
    return !!o && !!this.form && contentChanged(this.form, o.content);
  }


  // ------------------------------------------------------------------ edits

  saveText(): void {
    const o = this.order();
    if (!o || !this.form) return;
    this.saving.set(true);
    this.run(this.api.saveContent(o, { content: toContent(this.form) }), 'Text saved. Generate the draft to see it in the PDF.', () => this.saving.set(false));
  }

  saveLine(row: LineForm): void {
    const o = this.order();
    if (!o || row.id === null) return;
    const result = toLineRequest(row);
    if ('error' in result) return this.showToast(result.error);
    this.withText(o, order => this.api.updateLine(order, row.id!, result.request), `${row.applicationNo}: row saved.`);
  }

  deleteLine(lineId: number): void {
    const o = this.order();
    if (o) this.withText(o, order => this.api.deleteLine(order, lineId), 'Row deleted. Add the agency again by its Application No., or leave it out with a reason.');
  }

  /** The row fetched by Application No. from the empanelment order, as checked in the entry row. */
  addLine(row: LineForm): void {
    const o = this.order();
    if (!o) return;
    const result = toLineRequest(row);
    if ('error' in result) return this.showToast(result.error);
    this.withText(o, order => this.api.addLine(order, result.request), `${row.applicationNo} added to the order.`);
  }
  includeById(applicationId: number): void {
    const company = this.order()?.companies.find(c => c.applicationId === applicationId);
    if (company) this.include(company);
  }

  include(company: SanctionCompany): void {
    const o = this.order();
    if (o) this.withText(o, order => this.api.include(order, company.applicationId), `${company.agencyName} is back on the order.`);
  }

  chooseSigner(ssoId: string): void {
    const o = this.order();
    if (o && ssoId !== (o.signer?.ssoId ?? '')) this.withText(o, order => this.api.saveContent(order, { signerSsoId: ssoId }), 'Signing authority saved.');
  }

  chooseYear(financialYear: string): void {
    const o = this.order();
    if (o && financialYear && financialYear !== o.financialYear) {
      this.withText(o, order => this.api.saveContent(order, { financialYear }), `Financial year ${financialYear} saved.`);
    }
  }

  /** The draft's text is replaced by the scheme's current template from the backend (lines are not touched). */
  reloadTemplate(): void {
    const o = this.order();
    if (!o) return;
    if (!window.confirm('Replace the text of this draft with the current sanction order template? Unsaved text changes are lost.')) return;
    this.run(this.api.reloadTemplate(o), 'The text was reloaded from the template.', undefined, true);
  }

  generate(): void {
    const o = this.order();
    if (o) this.withText(o, order => this.api.generate(order), 'Draft PDF generated.');
  }

  discard(): void {
    const o = this.order();
    if (!o) return;
    if (!window.confirm('Discard this draft sanction order? The EOI can then get a new one.')) return;
    this.run(this.api.discard(o), 'The draft was discarded.');
  }

  confirmReason(d: ReasonDialog, reason: string): void {
    const o = this.order();
    if (!o) return;
    this.working.set(true);
    this.dialogError.set('');
    const call = d.kind === 'cancel' ? this.api.cancel(o, reason) : this.api.exclude(o, d.company.applicationId, reason);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.working.set(false);
        this.closeDialog();
        this.apply(order, true);
        this.showToast(d.kind === 'cancel' ? 'The order was cancelled.' : `${d.company.agencyName} was left out.`);
      },
      error: (e: unknown) => {
        this.working.set(false);
        this.dialogError.set(errorText(e, 'The action could not be completed.'));
      }
    });
  }

  closeDialog(): void {
    this.dialog.set(null);
    this.dialogError.set('');
  }

  /** The OTP dialog's action calls: e-sign / publish with the entered code. */
  readonly eSign = (otp: string): Observable<SanctionOrderDetail> => this.api.eSign(this.order()!.id, otp);
  readonly publish = (otp: string): Observable<SanctionOrderDetail> => this.api.publish(this.order()!.id, otp);

  afterOtp(order: SanctionOrderDetail): void {
    const mode = this.otpMode();
    this.otpMode.set(null);
    this.apply(order, true);
    this.showToast(mode === 'esign' ? `E-signed: ${order.orderNo}.` : 'Released to the agencies.');
  }

  // ------------------------------------------------------------------ files

  viewDraft(draftNo?: number): void {
    const o = this.order();
    if (o) this.openPdf(this.api.draftPdf(o.id, draftNo));
  }

  viewSigned(): void {
    const o = this.order();
    if (o) this.openPdf(this.api.signedPdf(o.id));
  }

  /** Another sanction order of the same EOI (the route change reloads the editor). */
  openOther(id: number): void {
    this.form = null;
    this.order.set(null);
    void this.router.navigate(['/admin/sanction-orders', id]);
  }

  goBack(): void {
    void this.router.navigate(['/admin/sanction-orders']);
  }

  // ------------------------------------------------------------------ helpers

  private load(): void {
    this.api.get(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.apply(order, true);
        if (order.status === 'Draft') this.loadEditorData(order.id);
      },
      error: (e: unknown) => this.loadError.set(errorText(e, 'The sanction order could not be loaded.'))
    });
  }

  private loadEditorData(id: number): void {
    this.api.options(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: o => this.options.set(o), error: () => {} });
    this.api.signers(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: s => this.signers.set(s), error: () => {} });
  }

  /** Unsaved text is saved first, so a line edit or a draft never loses it (and the draft shows it). */
  private withText(o: SanctionOrderDetail, next: (order: SanctionOrderDetail) => Observable<SanctionOrderDetail>, message: string): void {
    if (!this.form || !this.textChanged()) {
      this.run(next(o), message);
      return;
    }
    this.working.set(true);
    this.api.saveContent(o, { content: toContent(this.form) }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.working.set(false);
        this.apply(saved, true);
        this.run(next(saved), message);
      },
      error: (e: unknown) => {
        this.working.set(false);
        this.showToast(errorText(e, 'The text could not be saved.'));
      }
    });
  }

  private run(call: Observable<SanctionOrderDetail>, message: string, after?: () => void, resetText = false): void {
    this.working.set(true);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.working.set(false);
        after?.();
        // Keep unsaved text when only a line or the signer changed.
        this.apply(order, resetText || !this.textChanged());
        this.showToast(message);
      },
      error: (e: unknown) => {
        this.working.set(false);
        after?.();
        this.showToast(errorText(e, 'The change could not be saved.'));
      }
    });
  }

  private apply(order: SanctionOrderDetail, resetText: boolean): void {
    this.order.set(order);
    if (resetText || !this.form) this.form = toContentForm(order.content);
  }

  private openPdf(call: Observable<Blob>): void {
    this.working.set(true);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.working.set(false);
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (e: unknown) => {
        this.working.set(false);
        this.showToast(errorText(e, 'The PDF could not be opened.'));
      }
    });
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), 4000);
  }
}
