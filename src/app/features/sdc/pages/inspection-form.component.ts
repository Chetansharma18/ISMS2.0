import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, map, switchMap } from 'rxjs';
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
import { OrderApi, fileBody, linkOf, openBlob, unwrap } from '../../orders/order-api';
import { SDC_STATUS_BADGE, SdcFile, SdcInspectionDetail, SdcInspectionForm, SdcValues, statusLabel } from '../api/sdc-api.models';
import { answersPayload, errorMap } from '../api/sdc-form.util';
import { SdcAnswersFormComponent } from '../parts/sdc-answers-form.component';
import { SdcAnswersViewComponent } from '../parts/sdc-answers-view.component';
import { SdcIpaBlockComponent } from '../parts/sdc-ipa-block.component';

/**
 * One inspection round of the field officer (`/sdc-inspections/:rid`): the centre as the company submitted it, the
 * inspection sheet to carry, and the report (Form Manager "sdc-inspection") with save, files and submit. The backend
 * checks the officer's GPS against the centre's when the report is submitted.
 */
@Component({
  selector: 'app-inspection-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    IconComponent,
    PageHeaderComponent,
    PageShellComponent,
    SdcAnswersFormComponent,
    SdcAnswersViewComponent,
    SdcIpaBlockComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="detail() ? (detail()!.round.sdcCode || 'SDC') + ' · Round ' + detail()!.round.round : 'SDC Inspection'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'SDC Inspections', url: '/sdc-inspections' }, { label: detail()?.round?.sdcCode || 'Inspection' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to SDC Inspections"
      >
        @if (detail()) {
          @if (hasDetail('sheet')) {
            <button appButton variant="outline" size="sm" type="button" (click)="sheet()">
              <app-icon name="print" size="sm" /><span>Inspection Sheet</span>
            </button>
          }
          @if (has('save')) {
            <button appButton variant="outline" size="sm" type="button" [loading]="busy() && step() === 'save'" [disabled]="busy()" (click)="save()">Save</button>
          }
          @if (has('submit')) {
            <button appButton size="sm" type="button" [loading]="busy() && step() === 'submit'" [disabled]="busy()" (click)="confirmSubmit.set(true)">Submit Report</button>
          }
        }
      </app-page-header>

      @if (loading() && !detail()) {
        <app-skeleton shape="form" [items]="10" label="Loading the inspection" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (detail(); as d) {
        <div class="space-y-5">
          <app-section-card title="Inspection">
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
              <app-detail-field label="Status">
                <app-status-badge [variant]="badge(d.round.status)">{{ label(d.round.status) }}</app-status-badge>
              </app-detail-field>
              <app-detail-field label="Centre" [value]="d.round.centreName || '-'" />
              <app-detail-field label="Assigned By" [value]="d.round.assignedByName + ' · ' + (d.round.assignedAt | date: 'dd/MM/yyyy')" />
              <app-detail-field label="Due Date" [value]="((d.round.dueDate | date: 'dd/MM/yyyy') || '-') + (d.round.overdue ? ' (overdue)' : '')" />
              @if (d.centreLatitude !== null && d.centreLatitude !== undefined) {
                <app-detail-field label="Centre GPS" [value]="d.centreLatitude + ', ' + d.centreLongitude" />
              }
            </div>
            @if (d.instructions) {
              <p class="mt-3 text-[13px] text-slate-700"><strong>Instructions:</strong> {{ d.instructions }}</p>
            }
          </app-section-card>

          <app-sdc-ipa-block [ipa]="d.ipa" />

          @if (d.centre; as c) {
            <app-section-card title="Centre as Submitted by the Company">
              <app-sdc-answers-view [answers]="c.answers" (viewFile)="viewFile($event)" />
            </app-section-card>
          }

          @if (form(); as f) {
            <app-section-card [title]="f.form.title">
              @if (f.form.description) { <p class="mb-4 text-xs text-slate-600">{{ f.form.description }}</p> }
              <app-sdc-answers-form
                [form]="f.form"
                [initialValues]="initial()"
                [files]="f.files"
                [ctx]="{ hasResidential: d.ipa.hasResidential, districtId: d.ipa.districtId, scheme: d.ipa.schemeCategory }"
                [errors]="errors()"
                [disabled]="!has('save')"
                [busyField]="fileBusy()"
                (valuesChange)="values = $event"
                (upload)="upload($event.field, $event.file)"
                (removeFile)="removeFile($event)"
                (viewFile)="viewFile($event)"
              />
            </app-section-card>
            @if (f.blockers.length > 0 && has('submit')) {
              <app-section-card title="Before it can be submitted">
                <ul class="pl-5 list-disc text-xs text-amber-900 space-y-0.5">
                  @for (b of f.blockers; track $index) { <li><strong>{{ b.label }}</strong>: {{ b.message }}</li> }
                </ul>
              </app-section-card>
            }
          }
          @if (message()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ message() }}</p> }
        </div>
      }
    </app-page-shell>

    <app-action-modal
      [isOpen]="confirmSubmit()"
      title="Submit Inspection Report"
      description="The report is saved and sent to the department. It cannot be changed after that."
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
  `
})
export class InspectionFormComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly detail = signal<SdcInspectionDetail | null>(null);
  readonly form = signal<SdcInspectionForm | null>(null);
  readonly initial = signal<SdcValues>({});
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly step = signal<'save' | 'submit' | null>(null);
  readonly fileBusy = signal<string | null>(null);
  readonly message = signal('');
  readonly confirmSubmit = signal(false);
  private readonly saveErrors = signal<Record<string, string>>({});

  values: SdcValues = {};

  readonly errors = computed(() => ({ ...errorMap(this.form()?.blockers), ...this.saveErrors() }));

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  /** An action of the report form (save, submit, upload). */
  has(action: string): boolean {
    return linkOf(this.form()?.actions, action) !== null;
  }

  hasDetail(action: string): boolean {
    return linkOf(this.detail()?.actions, action) !== null;
  }

  badge(status: string) {
    return SDC_STATUS_BADGE[status] ?? 'neutral';
  }

  label(status: string): string {
    return statusLabel(status);
  }

  back(): void {
    void this.router.navigate(['/sdc-inspections']);
  }

  private load(): void {
    const id = this.route.snapshot.paramMap.get('rid') ?? '';
    this.loading.set(true);
    this.loadError.set('');
    forkJoin({
      detail: this.api.call<unknown>(API_ENDPOINTS.SDC_INSPECTIONS.GET, { id }).pipe(map(r => unwrap<SdcInspectionDetail>(r))),
      form: this.api.call<unknown>(API_ENDPOINTS.SDC_INSPECTIONS.FORM, { id }).pipe(map(r => unwrap<SdcInspectionForm>(r)))
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, form }) => {
          this.detail.set(detail);
          this.adopt(form, true);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The inspection could not be loaded.');
        }
      });
  }

  private adopt(f: SdcInspectionForm, reset: boolean): void {
    this.form.set(f);
    if (reset) {
      this.values = { ...(f.values ?? {}) };
      this.initial.set(this.values);
    }
  }

  private fail(err: unknown, fallback: string): void {
    this.busy.set(false);
    this.step.set(null);
    this.fileBusy.set(null);
    const e = err instanceof ApiError ? err : null;
    this.saveErrors.set(errorMap(e?.fieldErrors));
    this.message.set(e?.message ?? fallback);
  }

  private persist() {
    const f = this.form()!;
    return this.api
      .follow<unknown>(linkOf(f.actions, 'save')!, { answers: answersPayload(f.form.fields, this.values) })
      .pipe(map(r => unwrap<SdcInspectionForm>(r)));
  }

  save(): void {
    if (this.busy() || !this.has('save')) return;
    this.busy.set(true);
    this.step.set('save');
    this.message.set('');
    this.persist()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: f => {
          this.busy.set(false);
          this.step.set(null);
          this.saveErrors.set({});
          this.adopt(f, false);
          this.notifications.success('Inspection report saved.');
        },
        error: err => this.fail(err, 'The report could not be saved.')
      });
  }

  submit(): void {
    if (this.busy() || !this.has('submit')) return;
    this.busy.set(true);
    this.step.set('submit');
    this.message.set('');
    this.persist()
      .pipe(
        switchMap(f => {
          this.adopt(f, false);
          const link = linkOf(f.actions, 'submit');
          if (!link) throw new Error('This report cannot be submitted now.');
          return this.api.follow<unknown>(link, {});
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.step.set(null);
          this.confirmSubmit.set(false);
          this.notifications.success('Inspection report submitted to the department.');
          this.load();
        },
        error: err => {
          this.confirmSubmit.set(false);
          this.fail(err, 'The report could not be submitted.');
        }
      });
  }

  upload(field: string, file: File): void {
    const link = linkOf(this.form()?.actions, 'upload');
    if (!link || this.fileBusy()) return;
    this.fileBusy.set(field);
    this.message.set('');
    this.api
      .follow<unknown>(link, fileBody('file', file), { field })
      .pipe(map(r => unwrap<SdcInspectionForm>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: f => {
          this.fileBusy.set(null);
          this.adopt(f, false);
        },
        error: err => this.fail(err, 'The file could not be uploaded.')
      });
  }

  removeFile(file: SdcFile): void {
    if (this.fileBusy()) return;
    this.fileBusy.set(file.fieldKey);
    this.api
      .follow<unknown>({ method: 'DELETE', url: file.url })
      .pipe(map(r => unwrap<SdcInspectionForm>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: f => {
          this.fileBusy.set(null);
          this.adopt(f, false);
        },
        error: err => this.fail(err, 'The file could not be removed.')
      });
  }

  viewFile(file: SdcFile): void {
    this.api.file(file.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  sheet(): void {
    const link = linkOf(this.detail()?.actions, 'sheet');
    if (link) this.api.file(link.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }
}
