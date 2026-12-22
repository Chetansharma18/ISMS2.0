import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, map, switchMap } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { OrderApi, fileBody, linkOf, openBlob, unwrap } from '../../orders/order-api';
import { SDC_STATUS_BADGE, SdcDetail, SdcEditForm, SdcFile, SdcValues, statusLabel } from '../api/sdc-api.models';
import { answersPayload, errorMap } from '../api/sdc-form.util';
import { SdcAnswersFormComponent } from '../parts/sdc-answers-form.component';
import { SdcIpaBlockComponent } from '../parts/sdc-ipa-block.component';

/**
 * The company's SDC form (GET /api/my/sdc/form):
 * - `/sdcs/register?ipaId=&districtId=&sectorId=`: the empty form of a slot; "Save Draft" creates the SDC (`create`).
 * - `/sdcs/:id/edit`: a Draft or Returned SDC; save (`save`, If-Match), files (`upload`), `submit`, `delete`.
 * The fields, prefill, blockers and every button come from the backend.
 */
@Component({
  selector: 'app-my-sdc-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionModalComponent,
    ButtonComponent,
    PageHeaderComponent,
    PageShellComponent,
    SdcAnswersFormComponent,
    SdcIpaBlockComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="title()"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'SDC Registration', url: '/sdcs' }, { label: data()?.sdcCode || 'SDC' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to SDC Registration"
      >
        @if (data(); as d) {
          @if (has('delete')) {
            <button appButton variant="danger" size="sm" type="button" [disabled]="busy()" (click)="confirmDelete.set(true)">Delete Draft</button>
          }
          @if (has('create') || has('save')) {
            <button appButton variant="outline" size="sm" type="button" [loading]="busy() && step() === 'save'" [disabled]="busy()" (click)="save()">Save Draft</button>
          }
          @if (has('submit')) {
            <button appButton size="sm" type="button" [loading]="busy() && step() === 'submit'" [disabled]="busy()" (click)="confirmSubmit.set(true)">
              {{ d.status === 'Returned' ? 'Resubmit' : 'Submit for Inspection' }}
            </button>
          }
        }
      </app-page-header>

      @if (loading() && !data()) {
        <app-skeleton shape="form" [items]="10" label="Loading the SDC form" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (data(); as d) {
        <div class="space-y-5">
          <app-sdc-ipa-block [ipa]="d.ipa" />

          @if (d.status === 'Returned' && d.decisionRemark) {
            <div class="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p class="text-xs font-semibold text-amber-900">Returned for correction</p>
              <p class="mt-1 text-[13px] text-amber-900 whitespace-pre-line">{{ d.decisionRemark }}</p>
            </div>
          }

          <app-section-card [title]="d.form.title">
            <div class="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <app-status-badge [variant]="badge(d.status)">{{ label(d.status) }}</app-status-badge>
              @if (d.form.description) { <span>{{ d.form.description }}</span> }
            </div>
            @if (!d.sdcId) {
              <p class="mb-4 text-xs text-slate-600">Save the draft first; the documents and photos can be uploaded after that.</p>
            }
            <app-sdc-answers-form
              [form]="d.form"
              [initialValues]="initial()"
              [files]="d.files"
              [ctx]="{ hasResidential: d.ipa.hasResidential, districtId: d.ipa.districtId, scheme: d.ipa.schemeCategory }"
              [errors]="errors()"
              [disabled]="!(has('create') || has('save'))"
              [busyField]="fileBusy()"
              (valuesChange)="values = $event; dirty = true"
              (upload)="upload($event.field, $event.file)"
              (removeFile)="removeFile($event)"
              (viewFile)="viewFile($event)"
            />
          </app-section-card>

          @if (d.blockers.length > 0) {
            <app-section-card title="Before it can be submitted">
              <ul class="pl-5 list-disc text-xs text-amber-900 space-y-0.5">
                @for (b of d.blockers; track $index) { <li><strong>{{ b.label }}</strong>: {{ b.message }}</li> }
              </ul>
            </app-section-card>
          }
          @if (message()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ message() }}</p> }
        </div>
      }
    </app-page-shell>

    <app-action-modal
      [isOpen]="confirmSubmit()"
      [title]="data()?.status === 'Returned' ? 'Resubmit SDC' : 'Submit SDC'"
      description="The answers are saved and frozen, and the SDC goes to the department for inspection. It cannot be changed unless the department returns it."
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Submit"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="submit()"
      (secondaryAction)="confirmSubmit.set(false)"
      (close)="confirmSubmit.set(false)"
    />
    <app-action-modal
      [isOpen]="confirmDelete()"
      title="Delete SDC Draft"
      description="The draft and its files are deleted. The slot can be registered again."
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Delete"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="remove()"
      (secondaryAction)="confirmDelete.set(false)"
      (close)="confirmDelete.set(false)"
    />
  `
})
export class MySdcFormComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = signal<SdcEditForm | null>(null);
  /** The answers the form starts from (changes only on load, not on every save, so typing is never reset). */
  readonly initial = signal<SdcValues>({});
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly step = signal<'save' | 'submit' | null>(null);
  readonly fileBusy = signal<string | null>(null);
  readonly message = signal('');
  readonly confirmSubmit = signal(false);
  readonly confirmDelete = signal(false);
  private readonly saveErrors = signal<Record<string, string>>({});

  values: SdcValues = {};
  dirty = false;

  readonly errors = computed(() => ({ ...errorMap(this.data()?.blockers), ...this.saveErrors() }));
  readonly title = computed(() => {
    const d = this.data();
    if (!d) return 'SDC';
    const where = `${d.ipa.districtName} · ${d.ipa.sectorName}`;
    return d.sdcCode ? `${d.sdcCode} · ${where}` : `Register SDC · ${where}`;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  has(action: string): boolean {
    return linkOf(this.data()?.actions, action) !== null;
  }

  badge(status: string) {
    return SDC_STATUS_BADGE[status] ?? 'neutral';
  }

  label(status: string): string {
    return statusLabel(status);
  }

  back(): void {
    void this.router.navigate(['/sdcs']);
  }

  private load(): void {
    const id = this.route.snapshot.paramMap.get('id');
    const q = this.route.snapshot.queryParamMap;
    const params: Record<string, string> = id
      ? { id }
      : { ipaId: q.get('ipaId') ?? '', districtId: q.get('districtId') ?? '', sectorId: q.get('sectorId') ?? '' };
    this.loading.set(true);
    this.loadError.set('');
    this.api
      .call<unknown>(API_ENDPOINTS.SDC_MY.FORM, { params })
      .pipe(map(r => unwrap<SdcEditForm>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => this.adopt(d, true),
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The SDC form could not be loaded.');
        }
      });
  }

  /** Takes the backend's answer. `reset`: the form starts again from its values (on load). */
  private adopt(d: SdcEditForm, reset: boolean): void {
    this.data.set(d);
    if (reset) {
      this.values = { ...(d.values ?? {}) };
      this.initial.set(this.values);
      this.dirty = false;
    }
    this.loading.set(false);
  }

  private fail(err: unknown, fallback: string): void {
    this.busy.set(false);
    this.step.set(null);
    this.fileBusy.set(null);
    const e = err instanceof ApiError ? err : null;
    this.saveErrors.set(errorMap(e?.fieldErrors));
    this.message.set(e?.message ?? fallback);
  }

  /** Saves the answers (create for a new slot). Emits the saved form. */
  private persist(): Observable<SdcEditForm> {
    const d = this.data()!;
    const answers = answersPayload(d.form.fields, this.values);
    const create = linkOf(d.actions, 'create');
    if (create) {
      const q = this.route.snapshot.queryParamMap;
      return this.api
        .follow<unknown>(create, { ipaId: Number(q.get('ipaId')), districtId: Number(q.get('districtId')), sectorId: Number(q.get('sectorId')), answers })
        .pipe(map(r => unwrap<SdcEditForm>(r)));
    }
    return this.api.follow<unknown>(linkOf(d.actions, 'save')!, { answers }).pipe(map(r => unwrap<SdcEditForm>(r)));
  }

  save(): void {
    if (this.busy() || !this.data()) return;
    this.busy.set(true);
    this.step.set('save');
    this.message.set('');
    const wasNew = !this.data()!.sdcId;
    this.persist()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.busy.set(false);
          this.step.set(null);
          this.saveErrors.set({});
          this.dirty = false;
          this.adopt(saved, false);
          this.notifications.success(wasNew ? `SDC draft ${saved.sdcCode ?? ''} created. Upload the documents next.` : 'SDC draft saved.');
          if (wasNew && saved.sdcId) void this.router.navigate(['/sdcs', saved.sdcId, 'edit'], { replaceUrl: true });
        },
        error: err => this.fail(err, 'The SDC could not be saved.')
      });
  }

  submit(): void {
    const d = this.data();
    if (this.busy() || !d) return;
    this.busy.set(true);
    this.step.set('submit');
    this.message.set('');
    this.persist()
      .pipe(
        switchMap(saved => {
          this.adopt(saved, false);
          const link = linkOf(saved.actions, 'submit');
          if (!link) throw new Error('This SDC cannot be submitted now.');
          return this.api.follow<unknown>(link, {});
        }),
        map(r => unwrap<SdcDetail>(r)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: detail => {
          this.busy.set(false);
          this.step.set(null);
          this.confirmSubmit.set(false);
          this.notifications.success(`SDC ${detail.sdcCode ?? ''} submitted for inspection.`);
          void this.router.navigate(['/sdcs', detail.id], { replaceUrl: true });
        },
        error: err => {
          this.confirmSubmit.set(false);
          this.fail(err, 'The SDC could not be submitted.');
          // The blockers of the saved answers explain why.
          this.refreshBlockers();
        }
      });
  }

  /** Reloads the backend's blockers without resetting what was typed. */
  private refreshBlockers(): void {
    const id = this.data()?.sdcId;
    if (!id) return;
    this.api
      .call<unknown>(API_ENDPOINTS.SDC_MY.FORM, { params: { id } })
      .pipe(map(r => unwrap<SdcEditForm>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: d => this.adopt(d, false), error: () => {} });
  }

  remove(): void {
    const link = linkOf(this.data()?.actions, 'delete');
    if (!link || this.busy()) return;
    this.busy.set(true);
    this.api.follow<unknown>(link).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirmDelete.set(false);
        this.notifications.success('SDC draft deleted.');
        this.back();
      },
      error: err => {
        this.confirmDelete.set(false);
        this.fail(err, 'The draft could not be deleted.');
      }
    });
  }

  upload(field: string, file: File): void {
    const link = linkOf(this.data()?.actions, 'upload');
    if (!link || this.fileBusy()) return;
    this.fileBusy.set(field);
    this.message.set('');
    this.api
      .follow<unknown>(link, fileBody('file', file), { field })
      .pipe(map(r => unwrap<SdcEditForm>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.fileBusy.set(null);
          this.adopt(d, false);
        },
        error: err => this.fail(err, 'The file could not be uploaded.')
      });
  }

  removeFile(file: SdcFile): void {
    if (this.fileBusy()) return;
    this.fileBusy.set(file.fieldKey);
    this.api
      .follow<unknown>({ method: 'DELETE', url: file.url })
      .pipe(map(r => unwrap<SdcEditForm>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.fileBusy.set(null);
          this.adopt(d, false);
        },
        error: err => this.fail(err, 'The file could not be removed.')
      });
  }

  viewFile(file: SdcFile): void {
    this.api.file(file.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }
}
