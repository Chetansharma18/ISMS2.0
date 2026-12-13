import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  IconComponent,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { FormField, FormSchema, OrderApi, formatNumber, linkOf, openBlob, unwrap } from '../order-api';
import { OrderFieldsComponent } from '../order-fields.component';
import { IPA_STATUS_BADGE, IpaDetail, formToLine, lineToForm } from './ipa.models';

/**
 * One IPA (`/admin/ipa/:id`), from GET /api/ipa/{id}: the letter text and the course rows, drawn from the backend's
 * own form (GET /api/ipa/form?id=, with the districts, sectors and courses this IPA may use). Save (PUT, If-Match) and
 * discard (DELETE) appear only when the IPA's `actions` offer them; the server works out costs, budget and target.
 */
@Component({
  selector: 'app-ipa-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    IconComponent,
    OrderFieldsComponent,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="detail() ? detail()!.ipa.agencyName + ' · ' + detail()!.ipa.seqLabel : 'IPA'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'IPA', url: '/admin/ipa' }, { label: detail()?.ipa?.eoiRefNo || 'IPA' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to the EOI's IPAs"
      >
        @if (detail(); as d) {
          <button appButton variant="outline" size="sm" type="button" (click)="viewPdf()">
            <app-icon name="eye" size="sm" /><span>{{ d.ipa.status === 'Draft' ? 'Preview PDF' : 'PDF' }}</span>
          </button>
          @if (canDiscard()) {
            <button appButton variant="danger" size="sm" type="button" [disabled]="busy()" (click)="confirmDiscard.set(true)">Discard</button>
          }
          @if (canSave()) {
            <button appButton size="sm" type="button" [loading]="busy()" (click)="save()">Save</button>
          }
        }
      </app-page-header>

      @if (loading() && !detail()) {
        <app-skeleton shape="detail" [sections]="3" label="Loading the IPA" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (detail(); as d) {
        <div class="space-y-5">
          <app-section-card title="IPA">
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
              <app-detail-field label="Status">
                <app-status-badge [variant]="badge(d.ipa.status)">{{ d.ipa.status }}</app-status-badge>
              </app-detail-field>
              <app-detail-field label="IPA No." [value]="d.ipa.ipaNo || '-'" />
              <app-detail-field label="Scheme" [value]="d.schemeName" />
              <app-detail-field label="Sanction Order" [value]="d.sanctionOrderNo" />
              <app-detail-field label="Target (this IPA)" [value]="num(d.totals.target)" />
              <app-detail-field label="Own Target Remaining" [value]="num(d.ownRemaining)" />
              <app-detail-field label="Free Pool" [value]="num(d.poolAvailable)" />
              <app-detail-field label="Budget (this IPA)" [value]="'₹ ' + num(d.totals.budget)" />
              @if (d.budget?.schemeFinanceReady) {
                <app-detail-field label="Scheme Budget Left" [value]="'₹ ' + num(d.budget.schemeAvailable ?? 0)" />
                <app-detail-field label="Left After This IPA" [value]="'₹ ' + num(d.budget.afterThisIpa ?? 0)" />
              }
              @if (d.ipa.signedAt) {
                <app-detail-field label="Signed" [value]="(d.ipa.signedByName || '') + ' · ' + (d.ipa.signedAt | date: 'dd/MM/yyyy')" />
              }
              @if (d.ipa.publishedAt) {
                <app-detail-field label="Published" [value]="(d.ipa.publishedAt | date: 'dd/MM/yyyy') || '-'" />
              }
            </div>
            @if (d.budget?.held) {
              <p class="mt-3 text-xs font-medium text-amber-700">The scheme budget left does not cover this IPA, so it is held from signing.</p>
            }
            @if (d.blockers.length > 0) {
              <div class="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p class="mb-1 text-xs font-semibold text-amber-900">Before it can be signed</p>
                <ul class="pl-5 list-disc text-xs text-amber-900 space-y-0.5">
                  @for (b of d.blockers; track $index) { <li>{{ b.message }}</li> }
                </ul>
              </div>
            }
          </app-section-card>

          <app-section-card title="Courses">
            @if (linesField(); as field) {
              <app-order-fields [fields]="[field]" [values]="{ lines: lines }" [disabled]="!canSave()" (valuesChange)="lines = $any($event)['lines'] ?? []" />
            } @else {
              <app-skeleton shape="form" [items]="6" label="Loading the course rows" />
            }
            <p class="mt-3 text-xs text-slate-600">
              Total: {{ num(d.totals.trainees) }} trainees per batch · target {{ num(d.totals.target) }} · budget ₹ {{ num(d.totals.budget) }}
              (worked out again by the server when saved).
            </p>
          </app-section-card>

          <app-section-card title="IPA Text">
            @if (contentField(); as field) {
              <app-order-fields [fields]="field.items ?? []" [values]="content" [disabled]="!canSave()" (valuesChange)="content = $event" />
              @if (d.placeholders.length > 0) {
                <p class="mt-3 text-[11px] text-slate-500">Filled in when printed: {{ d.placeholders.join(', ') }}</p>
              }
            } @else {
              <app-skeleton shape="form" [items]="8" label="Loading the IPA text" />
            }
          </app-section-card>

          @if (d.timeline.length > 0) {
            <app-section-card title="Timeline">
              <ol class="pl-5 list-decimal space-y-1 text-xs text-slate-700">
                @for (t of d.timeline; track $index) {
                  <li>{{ t.at | date: 'dd/MM/yyyy hh:mm a' }} · {{ t.action }} {{ t.toStatus ? '→ ' + t.toStatus : '' }} · {{ t.byName || t.by }}</li>
                }
              </ol>
            </app-section-card>
          }
        </div>
      }
    </app-page-shell>

    <app-action-modal
      [isOpen]="confirmDiscard()"
      title="Discard IPA Draft"
      description="The draft's target goes back to the company (and the pool)."
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Discard"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="discard()"
      (secondaryAction)="confirmDiscard.set(false)"
      (close)="confirmDiscard.set(false)"
    />
  `
})
export class IpaDetailComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.IPA;

  readonly detail = signal<IpaDetail | null>(null);
  readonly schema = signal<FormSchema | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly confirmDiscard = signal(false);

  content: Record<string, unknown> = {};
  lines: Record<string, unknown>[] = [];

  readonly contentField = computed(() => this.schema()?.fields.find(f => f.key === 'content') ?? null);
  readonly linesField = computed<FormField | null>(() => this.schema()?.fields.find(f => f.key === 'lines') ?? null);
  readonly canSave = computed(() => linkOf(this.detail()?.actions, 'save') !== null);
  readonly canDiscard = computed(() => linkOf(this.detail()?.actions, 'discard') !== null);

  private readonly id = Number(this.route.snapshot.paramMap.get('id'));

  constructor() {
    if (!Number.isInteger(this.id) || this.id <= 0) {
      this.loading.set(false);
      this.loadError.set('Open the IPA from the EOI\'s IPAs.');
      return;
    }
    forkJoin({
      detail: this.api.call<unknown>(this.e.GET, { id: this.id }).pipe(map(r => unwrap<IpaDetail>(r))),
      schema: this.api.call<unknown>(this.e.FORM, { params: { id: this.id } }).pipe(map(r => unwrap<FormSchema>(r)), catchError(() => of(null)))
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, schema }) => {
          this.schema.set(schema ?? { title: 'IPA', fields: [] });
          this.apply(detail);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The IPA could not be loaded.');
        }
      });
  }

  num(v: number): string {
    return formatNumber(v);
  }

  badge(status: string) {
    return IPA_STATUS_BADGE[status] ?? 'neutral';
  }

  back(): void {
    const ref = this.detail()?.ipa.eoiRefNo;
    void this.router.navigate(['/admin/ipa'], { queryParams: ref ? { eoiRefNo: ref } : {} });
  }

  private apply(d: IpaDetail): void {
    this.detail.set(d);
    this.content = { ...(d.content ?? {}) };
    const items = this.linesField()?.items ?? [];
    this.lines = (d.lines ?? []).map(l => lineToForm(l, items));
  }

  viewPdf(): void {
    this.api.blob(this.e.PDF, this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  save(): void {
    const link = linkOf(this.detail()?.actions, 'save');
    if (!link || this.busy()) return;
    this.busy.set(true);
    this.api
      .follow<unknown>(link, { content: this.content, lines: this.lines.map(formToLine) })
      .pipe(map(r => unwrap<IpaDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.busy.set(false);
          if (d?.ipa) this.apply(d);
          this.notifications.success('IPA saved.');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          // Changed meanwhile: show the stored copy (and its new stamp).
          if (err instanceof ApiError && err.status === 409) this.reload();
        }
      });
  }

  discard(): void {
    const link = linkOf(this.detail()?.actions, 'discard');
    if (!link || this.busy()) return;
    this.busy.set(true);
    this.api.follow(link).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirmDiscard.set(false);
        this.notifications.success('IPA draft discarded.');
        this.back();
      },
      error: () => this.busy.set(false)
    });
  }

  private reload(): void {
    this.api
      .call<unknown>(this.e.GET, { id: this.id })
      .pipe(map(r => unwrap<IpaDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe(d => this.apply(d));
  }
}
