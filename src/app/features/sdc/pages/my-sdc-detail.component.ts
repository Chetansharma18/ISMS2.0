import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ButtonComponent,
  DetailFieldComponent,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { OrderApi, linkOf, openBlob, unwrap } from '../../orders/order-api';
import { SDC_STATUS_BADGE, SdcDetail, SdcFile, statusLabel } from '../api/sdc-api.models';
import { SdcAnswersViewComponent } from '../parts/sdc-answers-view.component';
import { SdcIpaBlockComponent } from '../parts/sdc-ipa-block.component';
import { SdcTimelineComponent } from '../parts/sdc-timeline.component';

/** One of the company's SDCs, read-only (`/sdcs/:id`, GET /api/my/sdc/{id}): status, the last submit, remarks, timeline. */
@Component({
  selector: 'app-my-sdc-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ButtonComponent,
    DetailFieldComponent,
    PageHeaderComponent,
    PageShellComponent,
    SdcAnswersViewComponent,
    SdcIpaBlockComponent,
    SdcTimelineComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="detail() ? (detail()!.sdcCode || 'SDC') + ' · ' + detail()!.ipa.districtName + ' · ' + detail()!.ipa.sectorName : 'SDC'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'SDC Registration', url: '/sdcs' }, { label: detail()?.sdcCode || 'SDC' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to SDC Registration"
      >
        @if (has('form')) {
          <button appButton size="sm" type="button" (click)="edit()">{{ detail()?.status === 'Returned' ? 'Correct & Resubmit' : 'Edit' }}</button>
        }
      </app-page-header>

      @if (loading()) {
        <app-skeleton shape="detail" [sections]="3" label="Loading the SDC" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (detail(); as d) {
        <div class="space-y-5">
          <app-section-card title="SDC">
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
              <app-detail-field label="Status">
                <app-status-badge [variant]="badge(d.status)">{{ label(d.status) }}</app-status-badge>
              </app-detail-field>
              <app-detail-field label="SDC Code" [value]="d.sdcCode || '-'" />
              <app-detail-field label="Submitted" [value]="d.submitted ? ((d.submitted.submittedAt | date: 'dd/MM/yyyy hh:mm a') || '-') : '-'" />
              <app-detail-field label="Submits" [value]="'' + (d.history.length || (d.submitted ? 1 : 0))" />
              @if (d.decisionAt) {
                <app-detail-field label="Decision" [value]="(d.decisionByName || '') + ' · ' + (d.decisionAt | date: 'dd/MM/yyyy')" />
              }
            </div>
            @if (d.decisionRemark) {
              <p class="mt-3 text-[13px] text-slate-700 whitespace-pre-line"><strong>Department remark:</strong> {{ d.decisionRemark }}</p>
            }
            @if (d.withdrawReason) {
              <p class="mt-3 text-[13px] text-slate-700"><strong>Withdrawn:</strong> {{ d.withdrawReason }}</p>
            }
          </app-section-card>

          <app-sdc-ipa-block [ipa]="d.ipa" />

          @if (d.submitted; as s) {
            <app-section-card [title]="s.answers.form.title + ' (submit ' + s.submitNo + ')'">
              <app-sdc-answers-view [answers]="s.answers" (viewFile)="viewFile($event)" />
            </app-section-card>
          }

          <app-sdc-timeline [remarks]="d.remarks" [timeline]="d.timeline" />
        </div>
      }
    </app-page-shell>
  `
})
export class MySdcDetailComponent {
  private readonly api = inject(OrderApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly detail = signal<SdcDetail | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => {
      const id = p.get('id') ?? '';
      this.loading.set(true);
      this.api
        .call<unknown>(API_ENDPOINTS.SDC_MY.GET, { id })
        .pipe(map(r => unwrap<SdcDetail>(r)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: d => {
            this.detail.set(d);
            this.loading.set(false);
          },
          error: (err: unknown) => {
            this.loading.set(false);
            this.loadError.set(err instanceof ApiError ? err.message : 'The SDC could not be loaded.');
          }
        });
    });
  }

  has(action: string): boolean {
    return linkOf(this.detail()?.actions, action) !== null;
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

  edit(): void {
    const d = this.detail();
    if (d) void this.router.navigate(['/sdcs', d.id, 'edit']);
  }

  viewFile(file: SdcFile): void {
    this.api.file(file.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }
}
