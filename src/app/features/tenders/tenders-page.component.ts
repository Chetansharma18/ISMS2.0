import { Component, DestroyRef, HostListener, inject, signal, computed, effect, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Observable, finalize, forkJoin, map, of, switchMap } from 'rxjs';
import { CommonModule } from '@angular/common';
import { NotificationService } from '../../core/services/notification.service';
import { PortalNotificationService } from '../../core/services/portal-notification.service';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { MemoryStoreService } from '../../core/services/memory-store.service';
import { EOI_WIZARD_STEP_COUNT, EoiDraft, EoiDraftService } from '../../core/services/eoi-draft.service';
import { PermissionService } from '../../core/permissions/permission.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { SchemeService } from './services/scheme.service';
import { ApiError } from '../../core/http/api-error';
import { HttpService } from '../../core/http/http.service';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { unwrapData } from '../../core/http/response-adapter';
import { hasFilledOtrFromRegStatus } from '../profile/profile-view.util';
import type { OtrRegistrationStatusDto } from '../registration/models/otr-api.model';
import { EoiDetail } from './services/eoi-config.model';
import {
  annexureItemsFrom,
  committeeErrorText,
  mergeCommitteePeople,
  toCommitteeAdmin,
  detailToForm,
  detailToScheme,
  docItemsFrom,
  eoiListParams,
  statusChoicesFrom,
  mapSaveErrors,
  noticeDetailToScheme,
  schemeFinanceFor,
  schemeItemsFrom
} from './services/eoi-config.util';
import {
  TableComponent,
  ActionModalComponent,
  ButtonComponent,
  IconComponent,
  LoaderComponent,
  PageHeaderComponent,
  TableColumn,
  MasterFilterBarComponent,
  MasterFilterConfig,
  SkeletonComponent,
  StatusFilterOption,
  scrollPageToTop
} from '../../shared';
import {
  SchemeMasterItem,
  SchemeCategoryMasterItem,
  DocMasterItem,
  AnnexureMasterItem
} from '../../core/models/admin-masters.model';
import { DataEngineService } from '../../core/services/data-engine.service';

import { SchemeDetailViewComponent } from './scheme-detail-view.component';
import { CommitteeAdmin, EoiAttachment, EoiDocumentItem, EoiFormData, EoiRequiredInfoItem, SchemeTender } from './tenders.models';
import {
  createEmptyEoiForm,
  isSchemeClosed,
  parseMasterEntriesByScheme,
  toInputDate,
  validateEoiFormComplete
} from './tenders-page/tenders-page.util';
import { publishValueErrors } from './tenders-page/publish-fields.util';
import { StepperComponent, StepperStep } from '../../shared/components/stepper/stepper.component';
import { ConfigureEoiFormComponent } from './tenders-page/configure-eoi-form.component';
import { CommitteeAssignmentModalComponent, CommitteeSavePayload } from './tenders-page/committee-assignment-modal.component';
import { OtrPromptModalComponent } from './tenders-page/otr-prompt-modal.component';
import { AttachmentUploadModalComponent } from './tenders-page/attachment-upload-modal.component';
import { CorrigendumModalComponent, CorrigendumSubmission } from './tenders-page/corrigendum-modal.component';
import { SchemeRowActionsComponent } from './tenders-page/scheme-row-actions.component';
import { SchemesHeaderComponent } from './tenders-page/schemes-header.component';

// Keep the historical import path working for other files.
export type { SchemeTender, EoiDocumentItem } from './tenders.models';

@Component({
  selector: 'app-tenders-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    TableComponent,
    ActionModalComponent,
    ButtonComponent,
    IconComponent,
    PageHeaderComponent,
    StepperComponent,
    SchemeDetailViewComponent,
    ConfigureEoiFormComponent,
    CommitteeAssignmentModalComponent,
    OtrPromptModalComponent,
    AttachmentUploadModalComponent,
    CorrigendumModalComponent,
    SchemeRowActionsComponent,
    SchemesHeaderComponent,
    MasterFilterBarComponent,
    SkeletonComponent,
    LoaderComponent
  ],
  template: `
    <div class="w-full min-h-full text-slate-800 font-sans" style="background-color: #ffffff;">
      
      <!-- ====================================================================
           VIEW 1: CONFIGURE / EDIT EOI SCREEN (Full Page View)
           ==================================================================== -->
      @if (showConfigureScreen()) {
        <div class="w-full font-sans" style="background-color: #ffffff;">
          <!-- Sticky Top Header & Stepper Bar -->
          <div class="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 space-y-3">
            <app-page-header
              [title]="editingSchemeRefNo() ? 'Edit EOI Configuration' : 'Configure New EOI'"
              [breadcrumbs]="[
                { label: 'Home', url: '/' },
                { label: 'Configure EOI', url: '/admin/eoi-configuration' },
                { label: editingSchemeRefNo() ? 'Edit EOI' : 'Configure New EOI' }
              ]"
              [showBack]="true"
              (back)="closeConfigureScreen()"
              backTitle="Back to Configure EOI"
            >
            </app-page-header>

            <!-- Step progress card -->
            <div class="w-full">
              <app-stepper
                variant="wizard"
                ariaLabel="EOI Configuration Steps"
                [steps]="eoiWizardSteps"
                [currentStep]="eoiCurrentStep()"
                [completedSteps]="completedEoiSteps()"
                (stepClick)="goToEoiStep($event)"
              ></app-stepper>
            </div>
          </div>

          <div class="p-4 sm:p-5">
            <!-- Main Form Card Container - Styled exactly like Registration Form Box -->
            <div class="bg-white rounded-xl border border-[#D6E3F0] shadow-xs p-5 sm:p-7 space-y-6">

            <!-- Card Header Strip -->
            <div class="pb-4 border-b border-[#E8EEF5] flex items-center justify-between gap-3">
              <div class="min-w-0">
                <h2 class="text-lg sm:text-[19px] font-bold text-[#1E3A5F] leading-tight">
                  @if (eoiCurrentStep() === 1) {
                    {{ editingSchemeRefNo() ? 'Edit Expression of Interest' : 'Expression of Interest Details' }}
                  } @else if (eoiCurrentStep() === 2) {
                    Uploading Details
                  } @else {
                    Preview EOI
                  }
                </h2>
                <p class="text-xs text-slate-500 mt-0.5">
                  @if (eoiCurrentStep() === 1) {
                    {{ editingSchemeRefNo() ? 'Update scheme parameters and EOI details' : 'Enter the required scheme parameters and EOI details' }}
                  } @else if (eoiCurrentStep() === 2) {
                    Configure required supporting documents and annexures for proposal upload
                  } @else {
                    Review all Publish Details and Uploading Details before submitting
                  }
                </p>
              </div>
              <div class="flex items-center gap-3 shrink-0">
                @if (editingSchemeRefNo()) {
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold bg-[#FCF0F2] text-[#7C0E44] border border-[#E2E8F0]">
                    Ref: {{ editingSchemeRefNo() }}
                  </span>
                }
                @if (eoiCurrentStep() === 1) {
                  <span class="text-xs text-slate-500 font-medium">
                    Required fields marked <span class="text-[#DC2626] font-bold">*</span>
                  </span>
                }
              </div>
            </div>

            <!-- Form Content Component -->
            <app-configure-eoi-form
              [activeStep]="eoiCurrentStep()"
              [data]="newEoiData"
              [submitted]="newEoiSubmitted()"
              [fileError]="fileError()"
              [isEditing]="!!editingSchemeRefNo()"
              [schemeNameOptions]="schemeNameOptions()"
              [schemeCategoryOptions]="schemeCategoryOptions()"
              [eoiCategoryOptions]="eoiCategoryOptions()"
              [requiredInfo]="eoiRequiredInfo"
              [schemeMasterItems]="schemeMasterItems()"
              [docMasterItems]="docMasterItems()"
              [annexureMasterItems]="annexureMasterItems()"
              [existingRefNos]="existingRefNos()"
              [currentRefNo]="editingSchemeRefNo()"
              [externalVersion]="eoiFormVersion()"
              [keptDates]="keptDates()"
              [eoiOptions]="eoiOptions()"
              (schemeChange)="onSchemeSelected($event)"
              (formChange)="onFormChange()"
              (attach)="openAttachmentModal()"
              (removeAttachment)="removeAttachment($event)"
              (addDocument)="addEoiDocument()"
              (removeDocument)="removeEoiDocument($event)"
              (addAnnexure)="addEoiAnnexure()"
              (removeAnnexure)="removeEoiAnnexure($event)"
              (editStep)="goToEoiStep($event)"
            ></app-configure-eoi-form>

            <!-- Card Footer / Actions -->
            <div class="pt-5 border-t border-[#E8EEF5]">
              @if (eoiCurrentStep() === 1) {
                <div class="flex items-center justify-end w-full">
                  <button
                    appButton
                    variant="primary"
                    size="md"
                    type="button"
                    (click)="nextEoiStep()"
                  >
                    <span>Next: Uploading Details</span>
                    <app-icon name="chevron-right" />
                  </button>
                </div>
              } @else if (eoiCurrentStep() === 2) {
                <div class="flex items-center justify-between w-full gap-3">
                  <button
                    appButton
                    variant="outline"
                    size="md"
                    type="button"
                    (click)="prevEoiStep()"
                  >
                    <app-icon name="chevron-left" />
                    <span>Back to Publish Details</span>
                  </button>
                  <button
                    appButton
                    variant="primary"
                    size="md"
                    type="button"
                    (click)="nextEoiStep()"
                  >
                    <span>Next: Preview</span>
                    <app-icon name="chevron-right" />
                  </button>
                </div>
              } @else {
                <div class="flex items-center justify-between w-full gap-3">
                  <button
                    appButton
                    variant="outline"
                    size="md"
                    type="button"
                    [disabled]="isSubmitting()"
                    (click)="prevEoiStep()"
                  >
                    <app-icon name="chevron-left" />
                    <span>Back to Uploading Details</span>
                  </button>
                  <button
                    appButton
                    variant="primary"
                    size="md"
                    type="button"
                    [disabled]="isSubmitting()"
                    [loading]="isSubmitting()"
                    (click)="submitNewEoi()"
                  >
                    <span>{{ isSubmitting() ? (editingSchemeRefNo() ? 'Updating...' : 'Submitting...') : (editingSchemeRefNo() ? 'Update EOI' : 'Submit EOI') }}</span>
                    @if (!isSubmitting()) {
                      <app-icon name="chevron-right" />
                    }
                  </button>
                </div>
              }
            </div>

            </div>
          </div>
        </div>
      } @else if (detailLoading()) {
        <!-- The EOI is being read (opened from the list, or reopened from the URL while the list loads) -->
        <div class="p-4 sm:p-5">
          <app-skeleton shape="detail" [sections]="3" label="Loading EOI details" />
        </div>
      } @else if (selectedScheme(); as s) {
        <!-- ====================================================================
             VIEW 2: SCHEME DETAILS VIEW (Tabular Layout matching Government eProcurement)
             ==================================================================== -->
        <app-scheme-detail-view
          [scheme]="s"
          [rfpDocs]="rfpDocsFor(s)"
          [annexures]="getSchemeAnnexures(s)"
          [requiredInfo]="getSchemeRequiredDocs(s)"
          [hideApplyButton]="isSuperAdmin()"
          (back)="backToList()"
          (apply)="handleApplyForScheme()"
          (download)="downloadDoc($event)"
        ></app-scheme-detail-view>
      } @else {
        <!-- ====================================================================
           VIEW 3: ACTIVE EOI TABLE (Using Reusable PageHeader & DataTable)
           ==================================================================== -->
        <div class="p-4 sm:p-5 space-y-4 font-sans bg-transparent">
          
          <div class="sticky top-0 z-30 bg-white -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 px-4 sm:px-5 pt-4 sm:pt-5 pb-1 space-y-3">
            <app-schemes-header
              [(searchQuery)]="searchQuery"
              [suggestions]="searchSuggestions()"
              [isSuperAdmin]="isSuperAdmin()"
              (searchChange)="onSearchChange($event)"
              (configureEoi)="openConfigureScreen()"
            ></app-schemes-header>

            <!-- Schemes Filter Bar (Dropdown filters - NO BUTTONS) -->
            <app-master-filter-bar
              [(searchQuery)]="searchQuery"
              searchPlaceholder="Search by scheme name, ref no, category..."
              [(status)]="statusFilter"
              [showStatusFilter]="true"
              [statusOptions]="statusFilterOptions()"
              [filters]="schemeFilters()"
              [(filterValues)]="filterValues"
              (resetFilters)="resetFilters()"
            />
          </div>

          <!-- Unfinished EOI applications of the signed-in applicant -->
          @for (draft of pendingDrafts(); track draft.refNo) {
            <div
              class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900"
              role="alert"
            >
              <p class="flex items-start gap-2 text-[13px] leading-snug">
                <app-icon name="warning-triangle" [stroke]="2" class="mt-0.5 shrink-0 text-amber-600" />
                <span>
                  <strong class="font-semibold">Application pending:</strong>
                  your EOI application for <strong class="font-semibold">{{ draft.schemeName }}</strong>
                  ({{ draft.refNo }}) is incomplete. You stopped at Step {{ draft.step }} of {{ draftStepCount }}.
                </span>
              </p>
              <button appButton size="sm" type="button" (click)="resumeApplication(draft.refNo)" class="shrink-0">
                Continue Application
              </button>
            </div>
          }

          <!-- Schemes Table via Reusable TableComponent -->
          <app-table
            [columns]="schemeColumns()"
            [data]="filteredSchemes()"
            [pagination]="true"
            [pageSize]="pageSize"
            [totalItems]="schemeService.total()"
            [page]="schemeService.page()"
            [loading]="schemeService.loading()"
            (pageChange)="loadListPage($event)"
            [rowClass]="getRowClass"
            itemUnit="schemes"
            emptyMessage="No active schemes available matching your search query."
            [customTemplates]="{
              schemeName: schemeNameTemplate,
              closingDate: closingDateTemplate,
              eoiDescription: descTemplate,
              viewAction: viewActionTemplate
            }"
          >
          </app-table>

          <!-- Scheme name centered, with top-left "NEW" / "EXPIRED" corner badge and inline "Pending" status tag -->
          <ng-template #schemeNameTemplate let-item>
            @if (isSchemeExpired(item)) {
              <svg
                viewBox="0 0 40 40"
                class="pointer-events-none select-none absolute top-0 left-0 w-11 h-11"
                role="img"
                [attr.aria-label]="'Expired, closing date ' + item.closingDate"
              >
                <title>Scheme Expired &bull; Closing Date: {{ item.closingDate }}</title>
                <polygon points="0,19 19,0 38,0 0,38" fill="#DC2626" />
                <text
                  x="14.2"
                  y="14.2"
                  fill="#FFFFFF"
                  font-size="6.2"
                  font-weight="800"
                  letter-spacing="0.4"
                  text-anchor="middle"
                  dominant-baseline="central"
                  transform="rotate(-45 14.2 14.2)"
                >
                  EXPIRED
                </text>
              </svg>
            } @else if (isNewScheme(item)) {
              <img
                src="new-badge.png"
                alt="NEW"
                title="Newly Added Scheme"
                class="pointer-events-none select-none absolute top-0 left-0 w-9 h-9 object-contain"
              />
            }
            <div class="flex flex-wrap items-center justify-center gap-1.5 min-h-[28px] px-1">
              <span class="text-slate-800 font-medium text-[13px] leading-snug text-center">{{ item.schemeName }}</span>
              @if (draftFor(item.refNo); as draft) {
                <span class="inline-flex items-center gap-1 shrink-0">
                  <span
                    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-amber-300 bg-amber-100 text-amber-800 text-[9px] font-semibold leading-none"
                    title="Application Pending &bull; Step {{ draft.step }} of {{ draftStepCount }}"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true"></span>
                    Pending
                  </span>
                </span>
              }
            </div>
          </ng-template>

          <!-- Custom Template for Closing Date -->
          <ng-template #closingDateTemplate let-item>
            <span class="text-slate-700 font-normal text-[12.5px] whitespace-nowrap">{{ item.closingDate }}</span>
          </ng-template>

          <ng-template #descTemplate let-item>
            <span class="line-clamp-2 text-[11px] leading-relaxed text-slate-600">
              {{ item.eoiDescription }}
            </span>
          </ng-template>

          <ng-template #viewActionTemplate let-item>
            <app-scheme-row-actions
              [item]="item"
              [isSuperAdmin]="isSuperAdmin()"
              [hasPendingApplication]="!!draftFor(item.refNo)"
              (viewScheme)="viewSchemeDetails($event)"
              (resumeScheme)="resumeApplication($event.refNo)"
              (manageCommittee)="openAddCommitteeModal($event)"
              (editScheme)="editScheme($event)"
              (toggleActive)="toggleActiveStatus($event)"
            ></app-scheme-row-actions>
          </ng-template>

        </div>
      }

      <!-- MODAL: CREATE COMMITTEE -->
      <app-committee-assignment-modal
        [isOpen]="showCommitteeModal()"
        [scheme]="selectedSchemeForCommittee()"
        [admins]="availableAdmins()"
        [serverError]="committeeError()"
        [saving]="committeeSaving()"
        (save)="saveCommittee($event)"
        (close)="closeCommitteeModal()"
      ></app-committee-assignment-modal>

      <!-- MODAL: ORGANIZATION REGISTRATION FORM POPUP PROMPT -->
      <app-otr-prompt-modal
        [isOpen]="showOtrPromptModal()"
        (completeRegistration)="goToRegistration()"
        (dismiss)="dismissOtrPrompt()"
      ></app-otr-prompt-modal>

      <!-- MODAL: UPLOAD ATTACHMENT -->
      <app-attachment-upload-modal
        [isOpen]="showAttachmentModal()"
        (attachmentAdded)="onAttachmentAdded($event)"
        (close)="closeAttachmentModal()"
      ></app-attachment-upload-modal>

      <!-- MODAL: UPLOAD CORRIGENDUM (EDIT EOI: OPTIONAL, REQUIRED ONCE CLOSED) -->
      <app-corrigendum-modal
        [isOpen]="showCorrigendumModal()"
        [required]="corrigendumRequired()"
        (submitted)="submitCorrigendumAndSave($event)"
        (close)="closeCorrigendumModal()"
      ></app-corrigendum-modal>

      <!-- Saving the EOI (and uploading its documents): covers the screen so nothing is clicked twice -->
      @if (isSubmitting()) {
        <app-loader scope="fullscreen" backdrop="soft" variant="infinity-flow" [showMessage]="true" [message]="submittingMessage()" />
      }

      <!-- MODAL: CONFIRM SUBMIT EOI -->
      <app-action-modal
        [isOpen]="showConfirmSubmitEoiModal()"
        [showCloseButton]="false"
        title="Confirm Submission"
        description="Are you sure you want to submit this EOI configuration?"
        primaryLabel="Submit EOI"
        secondaryLabel="No, Cancel"
        (primaryAction)="confirmSubmitNewEoi()"
        (secondaryAction)="closeConfirmSubmitEoiModal()"
        (close)="closeConfirmSubmitEoiModal()"
      >
      </app-action-modal>

    </div>
  `
})
export class TendersPageComponent {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  protected readonly schemeService = inject(SchemeService);
  private storage = inject(MemoryStoreService);
  private destroyRef = inject(DestroyRef);

  private permissions = inject(PermissionService);
  private tableAccess = inject(TableAccessService);
  readonly currentUser = this.authService.currentUser;


  private readonly http = inject(HttpService);
  private readonly dataEngine = inject(DataEngineService);
  private readonly portalNotifications = inject(PortalNotificationService, { optional: true });
  /** EOI administration: the EOI Configuration route and the EoiNotices permission (from the backend). */
  readonly isSuperAdmin = computed(() => this.router.url.startsWith('/admin/eoi-configuration') && this.schemeService.isAdmin());
  readonly isNewOrExistingUser = computed(() => this.permissions.hasRole(['new_user', 'existing_user']));

  // Schemes reactive state managed via SchemeService (connected to central Mock/API engine)
  readonly schemes = this.schemeService.schemes;
  /** The Configure EOI form's dropdowns, with the Financial Years and the Scheme Finance fees. */
  readonly eoiOptions = this.schemeService.options;
  /** Id of the EOI whose full details are being read for the detail view. */
  private readonly loadingDetailId = signal<number | null>(null);
  /** True while the URL names an EOI to view (`?view=` / `?viewRefNo=`). */
  private readonly viewInUrl = toSignal(
    this.route.queryParamMap.pipe(map(q => !q.get('action') && !!(q.get('view') || q.get('viewRefNo') || q.get('refNo')))),
    { initialValue: false }
  );
  /** Skeleton instead of a half-filled detail view: while its details load, or while the list loads for an EOI named in the URL. */
  readonly detailLoading = computed(() =>
    this.loadingDetailId() !== null || (this.viewInUrl() && !this.selectedScheme() && this.schemeService.loading())
  );

  selectedScheme = signal<SchemeTender | null>(null);
  readonly showOtrPromptModal = signal<boolean>(false);
  readonly showConfigureScreen = signal<boolean>(false);
  /** Alias for backward compatibility */
  readonly showConfigureEoiModal = this.showConfigureScreen;
  readonly showConfirmSubmitEoiModal = signal<boolean>(false);
  readonly showCommitteeModal = signal<boolean>(false);
  readonly selectedSchemeForCommittee = signal<SchemeTender | null>(null);

  /** Stepper configuration for Configure / Edit EOI form wizard. */
  readonly eoiWizardSteps: StepperStep[] = [
    { label: 'Publish Details' },
    { label: 'Uploading Details' },
    { label: 'Preview' }
  ];
  readonly eoiCurrentStep = signal<number>(1);

  readonly completedEoiSteps = computed<number[]>(() => {
    const res: number[] = [];
    if (this.eoiCurrentStep() >= 2) res.push(1);
    if (this.eoiCurrentStep() >= 3) res.push(2);
    return res;
  });

  /** People who can sit on a committee (backend committee-candidates), loaded when the dialog opens. */
  readonly availableAdmins = signal<CommitteeAdmin[]>([]);
  /** The backend's message when Save Committee was rejected (shown inside the dialog). */
  readonly committeeError = signal('');
  readonly committeeSaving = signal(false);
  private readonly notifications = inject(NotificationService);

  readonly schemeMasterItems = signal<SchemeMasterItem[]>([]);
  readonly docMasterItems = signal<DocMasterItem[]>([]);
  readonly annexureMasterItems = signal<AnnexureMasterItem[]>([]);
  readonly schemeMasterNames = signal<string[]>([]);
  readonly schemeCategoryNames = signal<string[]>([]);
  readonly eoiCategoryNames = signal<string[]>([]);

  /** Scheme names available in the "Configure New EOI" scheme dropdown (sourced from Scheme Master). */
  readonly schemeNameOptions = computed(() => {
    const list = [...this.schemeMasterNames()];
    const current = this.newEoiData?.scheme;
    if (current && !list.includes(current)) {
      list.unshift(current);
    }
    return list;
  });

  /** Scheme Category options for the "Configure New EOI" form (sourced from Scheme Category Master). */
  readonly schemeCategoryOptions = computed(() => {
    this.eoiFormVersion();
    const list = [...this.schemeCategoryNames()];
    // An EOI saved with a category that is no longer active still shows it.
    for (const current of (this.newEoiData?.schemeCategory ?? '').split(',').map(s => s.trim()).filter(Boolean)) {
      if (!list.includes(current)) list.unshift(current);
    }
    return list;
  });

  /** EOI Category options for the "Configure New EOI" form (sourced from EOI Category Master). */
  readonly eoiCategoryOptions = computed(() => {
    const list = [...this.eoiCategoryNames()];
    const current = this.newEoiData?.eoiCategory;
    if (current && !list.includes(current)) {
      list.unshift(current);
    }
    return list;
  });

  newEoiData: EoiFormData = createEmptyEoiForm();
  /** The backend EOI being edited (its id, documents and attachments). */
  private editingDetail: EoiDetail | null = null;
  readonly eoiFormVersion = signal<number>(0);
  newEoiSubmitted = signal<boolean>(false);
  isSubmitting = signal<boolean>(false);
  fileError = signal<string>('');
  editingSchemeRefNo = signal<string | null>(null);
  readonly existingRefNos = computed(() => this.schemes().map(s => s.refNo));

  readonly showAttachmentModal = signal<boolean>(false);
  readonly showCorrigendumModal = signal<boolean>(false);
  /** The EOI being edited has closed: the backend saves the edit only after a corrigendum is uploaded. */
  readonly corrigendumRequired = signal<boolean>(false);
  /** Saved dates of the closed EOI being edited (the backend accepts them unchanged); null otherwise. */
  readonly keptDates = signal<{ publishedDate: string; submissionDate: string } | null>(null);
  /** Edit confirmed, waiting for the corrigendum (optional, or required once closed) before it is saved. */
  private pendingEditSave = false;
  private pendingApplyAfterOtrDismiss = false;

  pageSize = 10;
  searchQuery = signal<string>('');

  private readonly draftService = inject(EoiDraftService);
  protected readonly draftStepCount = EOI_WIZARD_STEP_COUNT;

  /** Unfinished applications for schemes that are still listed. Admins do not apply, so they never see any. */
  readonly pendingDrafts = computed(() =>
    this.isSuperAdmin()
      ? []
      : this.draftService.drafts().filter(d => this.schemes().some(s => s.refNo === d.refNo))
  );

  readonly statusFilter = signal<string>('ALL');
  readonly filterValues = signal<Record<string, string>>({});

  /** Status choices from the backend ("All Status" first, then its options with counts). */
  readonly statusFilterOptions = computed<StatusFilterOption[]>(() => statusChoicesFrom(this.schemeService.listFilters()));

  /** The backend's filters without the status (the status has its own dropdown). */
  readonly schemeFilters = computed<MasterFilterConfig[]>(() =>
    (this.schemeService.listFilters() ?? []).filter(f => f.key !== 'status')
  );

  /**
   * The backend searches, filters, sorts and pages the list for everyone: administrators GET /eoi/configurations,
   * applicants GET /eoi/notices. The filters, the status, the NEW flag and the row actions come from it.
   */
  loadListPage(page = 1): void {
    const askFilters = this.schemeService.listFilters() === null;
    const params = eoiListParams(page, this.pageSize, this.searchQuery(), this.statusFilter(), this.filterValues(), askFilters);
    this.schemeService.loadPage(params).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  /** After a save: the page shown again from the backend. */
  private reloadList(): void {
    this.loadListPage(this.schemeService.page());
  }

  /** The page the backend returned (already filtered, sorted and paged). */
  readonly filteredSchemes = computed(() => this.schemes());

  parseDate(dateStr?: string): number {
    if (!dateStr) return 0;
    const separator = dateStr.includes('/') ? '/' : dateStr.includes('-') ? '-' : null;
    if (!separator) return 0;
    const parts = dateStr.split(separator);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getTime();
      }
      return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0])).getTime();
    }
    return 0;
  }

  /** The backend decides the NEW ribbon (created, published or opened in the last 7 days). */
  isNewScheme(item: SchemeTender): boolean {
    return !!item.isNew;
  }

  isSchemeExpired(item: SchemeTender): boolean {
    return isSchemeClosed(item);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('ALL');
    this.filterValues.set({});
  }

  readonly searchSuggestions = computed(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    for (const s of this.schemes()) {
      if (s.schemeName && !seen.has(s.schemeName)) {
        seen.add(s.schemeName);
        list.push(s.schemeName);
      }
      if (s.refNo && !seen.has(s.refNo)) {
        seen.add(s.refNo);
        list.push(s.refNo);
      }
      if (s.schemeCategory && !seen.has(s.schemeCategory)) {
        seen.add(s.schemeCategory);
        list.push(s.schemeCategory);
      }
      const cat = (s as any).category;
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
      const code = (s as any).code;
      if (code && !seen.has(code)) {
        seen.add(code);
        list.push(code);
      }
    }
    return list;
  });

  onSearchChange(val: string): void {
    this.searchQuery.set(val);
  }

  /** Debounces typed search before asking the backend. */
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSearch = '';
  /** Which list API the filters shown belong to (undefined before the first load). */
  private listAsAdmin: boolean | undefined;
  /** The query of the page last asked (admin, search, status, filters). */
  private lastListKey = '';

  constructor() {
    // Every search / status / filter change asks the backend for page 1 (typing waits 350 ms). The list API
    // follows the user's permissions; when they change (first load, role switch) the filters are asked again.
    // Asked only when the query really changes: a permissions reload or a filter bar handing back an equal filter
    // object re-runs this effect, but must not fetch the same page again.
    effect(() => {
      const search = this.searchQuery();
      const status = this.statusFilter();
      const filters = this.filterValues();
      const admin = this.schemeService.isAdmin();
      const key = JSON.stringify([admin, search.trim(), status, Object.entries(filters).filter(([, v]) => !!v).sort()]);
      if (key === this.lastListKey) return;
      this.lastListKey = key;
      if (admin !== this.listAsAdmin) {
        this.listAsAdmin = admin;
        untracked(() => this.schemeService.listFilters.set(null));
      }
      if (this.searchTimer) clearTimeout(this.searchTimer);
      const typed = search !== this.lastSearch;
      this.lastSearch = search;
      if (typed) this.searchTimer = setTimeout(() => untracked(() => this.loadListPage(1)), 350);
      else untracked(() => this.loadListPage(1));
    });
    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) clearTimeout(this.searchTimer);
    });
    this.loadMasterOptions();

    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const action = params['action'];
      const configure = params['configure'] === 'true' || action === 'create' || action === 'configure';
      if (configure) {
        if (!this.showConfigureScreen()) {
          this.openConfigureScreen(false);
        }
      } else if (action === 'edit' && params['refNo']) {
        const found = this.schemes().find(s => s.refNo === params['refNo']);
        if (found && (!this.showConfigureScreen() || this.editingSchemeRefNo() !== found.refNo)) {
          this.editScheme(found, false);
        }
      } else if (!action && !configure && this.showConfigureScreen()) {
        this.showConfigureScreen.set(false);
        this.editingSchemeRefNo.set(null);
      }

      const view = params['view'] || params['viewRefNo'] || params['refNo'];
      if (view && action !== 'edit' && !this.showConfigureScreen()) {
        const found = this.findSchemeForView(this.schemes(), String(view));
        if (found && found.refNo !== this.selectedScheme()?.refNo) {
          this.viewSchemeDetails(found, false);
        }
      }
    });

    effect(() => {
      const list = this.schemes();
      const action = this.route.snapshot.queryParams['action'];
      const refNo = this.route.snapshot.queryParams['refNo'];
      if (action === 'edit' && refNo && list.length > 0 && !this.showConfigureScreen()) {
        const found = list.find(s => s.refNo === refNo);
        if (found) {
          this.editScheme(found, false);
        }
      }

      const query = this.route.snapshot.queryParams;
      const view = query['view'] || query['viewRefNo'] || (action !== 'edit' ? refNo : null);
      if (view && list.length > 0 && !untracked(this.selectedScheme) && !untracked(this.showConfigureScreen)) {
        const found = this.findSchemeForView(list, String(view));
        // Reopens the EOI named in the URL after a reload (with its full details from the backend).
        if (found) untracked(() => this.viewSchemeDetails(found, false));
        else untracked(() => this.openLinkedOffPage(String(view), 'view'));
      }
      if (action === 'edit' && refNo && list.length > 0 && !list.some(s => s.refNo === refNo) && !untracked(this.showConfigureScreen)) {
        untracked(() => this.openLinkedOffPage(refNo, 'edit'));
      }
    });
  }

  /** The EOI a link names is not on the page the backend sent: looked up once by id or reference number. */
  private linkedLookupDone = new Set<string>();
  private openLinkedOffPage(key: string, mode: 'view' | 'edit'): void {
    if (this.linkedLookupDone.has(`${mode}:${key}`)) return;
    this.linkedLookupDone.add(`${mode}:${key}`);
    const id = /^\d+$/.test(key) ? Number(key) : null;
    const admin = this.schemeService.isAdmin();
    if (!admin && mode === 'edit') return;
    const found$: Observable<SchemeTender | null> = id === null
      ? this.schemeService.findByRefNo(key)
      : admin
        ? this.schemeService.getDetail(id).pipe(map(d => detailToScheme(d) as SchemeTender))
        : this.schemeService.getNoticeDetail(id).pipe(map(d => noticeDetailToScheme(d) as SchemeTender));
    found$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: scheme => {
        if (!scheme) return;
        if (mode === 'edit') this.editScheme(scheme, false);
        else this.viewSchemeDetails(scheme, false);
      },
      error: () => this.fileError.set('The EOI named in the link was not found.')
    });
  }

  private isOtrRecordRegistered(record: Record<string, unknown> | null): boolean {
    if (!record) return false;
    const status = String(record['status'] ?? '').trim().toLowerCase();
    return (
      status === 'submitted' ||
      status === 'approved' ||
      status === 'verified' ||
      (!!record['id'] && status !== 'draft' && status !== 'incomplete' && status !== '')
    );
  }

  /** GET /otr/me/reg-status, read fresh: true when the user has any Organization Registration Form. */
  private registrationStatus$(): Observable<boolean> {
    return this.http
      .call<OtrRegistrationStatusDto>(API_ENDPOINTS.OTR.REG_STATUS, {
        flags: { skipErrorToast: true, skipCache: true }
      })
      .pipe(map(response => hasFilledOtrFromRegStatus(unwrapData(response) as OtrRegistrationStatusDto)));
  }

  dismissOtrPrompt(): void {
    this.showOtrPromptModal.set(false);
    this.pendingApplyAfterOtrDismiss = false;
  }

  /** The EOI's published files (RFP, SOP, corrigenda) for the detail view. */
  rfpDocsFor(scheme: SchemeTender): EoiDocumentItem[] {
    return scheme.attachedDocs ?? [];
  }

  /** No fixed list of "required information" rows: the EOI's documents come from the backend. */
  readonly eoiRequiredInfo: EoiRequiredInfoItem[] = [];

  readonly schemeColumns = computed<TableColumn<SchemeTender>[]>(() => [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14 whitespace-nowrap' },
    {
      key: 'refNo',
      label: 'EOI Reference No.',
      cellClass: 'text-[12.5px] font-normal text-slate-800 whitespace-nowrap'
    },
    {
      key: 'schemeName',
      label: 'Scheme Name',
      align: 'center',
      type: 'custom',
      cellClass: 'relative text-[13px] font-medium text-slate-800'
    },
    {
      key: 'schemeCategory',
      label: 'Scheme Category',
      align: 'center',
      cellClass: 'text-[12.5px] font-normal text-slate-700'
    },
    {
      key: 'datePublished',
      label: 'Date of Opening',
      subLabel: '(dd/mm/yyyy)',
      align: 'center',
      cellClass: 'whitespace-nowrap text-[12.5px] font-normal text-slate-700'
    },
    {
      key: 'closingDate',
      label: 'Date of Closing',
      subLabel: '(dd/mm/yyyy)',
      align: 'center',
      type: 'custom',
      cellClass: 'whitespace-nowrap text-[12.5px] font-normal text-slate-700'
    },
    {
      key: 'eoiCategory',
      label: 'EOI Category',
      align: 'center',
      cellClass: 'whitespace-nowrap text-[12.5px] font-normal text-slate-700'
    },
    {
      key: 'viewAction',
      label: 'Action',
      align: 'center',
      width: 'w-px whitespace-nowrap',
      type: 'custom'
    }
  ]);

  getRowClass = (item: SchemeTender): string => {
    const isInactive = item.isActive === false;
    if (isInactive) {
      // Kit style: faded content on a solid background, so the pinned Action column hides what scrolls under it.
      return 'app-row-muted';
    }
    return this.draftFor(item.refNo)
      ? '!bg-amber-50 hover:!bg-amber-100 transition-colors'
      : 'bg-white hover:bg-slate-50 transition-colors';
  };

  /** Pending (unfinished) application the signed-in applicant has for the given scheme, if any. */
  draftFor(refNo: string): EoiDraft | null {
    return this.pendingDrafts().find(d => d.refNo === refNo) ?? null;
  }

  /** Reopens the wizard exactly where the applicant left it. */
  resumeApplication(refNo: string): void {
    const draft = this.draftFor(refNo);
    if (draft) {
      this.router.navigate(['/scheme-form'], { queryParams: { ...draft.queryParams, refNo: draft.refNo } });
      return;
    }
    // A draft the backend reports (the row's "continue" action) but this browser has no progress for: the wizard
    // resumes it on the backend from the EOI id.
    this.navigateToSchemeForm(this.schemes().find(s => s.refNo === refNo) ?? null);
  }

  onRowClick(scheme: SchemeTender): void {
    this.viewSchemeDetails(scheme);
  }

  viewSchemeDetails(scheme: SchemeTender, updateUrl = true): void {
    this.selectedScheme.set(scheme);
    scrollPageToTop();
    // The open EOI is kept in the URL so a reload shows it again.
    if (updateUrl) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { view: this.backendId(scheme) ?? scheme.refNo } });
    }
    const id = this.backendId(scheme);
    if (id === null) return;
    this.loadingDetailId.set(id);
    // The list rows carry no documents. Administrators read the full EOI from the configuration API;
    // applicants (TP / User) from the apply API, which returns the same required documents, annexures and files.
    const detail$ = this.schemeService.isAdmin()
      ? this.schemeService.getDetail(id).pipe(map(detailToScheme))
      : this.schemeService.getNoticeDetail(id).pipe(map(noticeDetailToScheme));
    detail$.pipe(
      finalize(() => { if (this.loadingDetailId() === id) this.loadingDetailId.set(null); }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: full => {
        if (this.selectedScheme()?.refNo === scheme.refNo) this.selectedScheme.set({ ...full, sNo: scheme.sNo });
      },
      error: (error: unknown) => this.fileError.set(error instanceof ApiError ? error.message : 'The EOI details could not be loaded.')
    });
  }

  /** The list row named in the URL: by backend id (`?view=11`), or by reference number for older links. */
  private findSchemeForView(list: SchemeTender[], view: string): SchemeTender | undefined {
    return list.find(s => String(this.backendId(s)) === view) ?? list.find(s => s.refNo === view);
  }

  /** The backend EOI id of a list row. */
  private backendId(scheme: SchemeTender | null | undefined): number | null {
    const id = Number((scheme as { id?: string } | null)?.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  backToList(): void {
    this.pendingApplyAfterOtrDismiss = false;
    this.selectedScheme.set(null);
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
    scrollPageToTop();
  }

  /** Opens the Apply for EOI wizard; it starts (or resumes) the application on the backend from the EOI id. */
  private navigateToSchemeForm(scheme: SchemeTender | null): void {
    const eoiId = this.backendId(scheme);
    if (!scheme || eoiId === null) return;
    this.router.navigate(['/scheme-form'], { queryParams: { eoiId, refNo: scheme.refNo } });
  }

  handleApplyForScheme(): void {
    if (this.currentUser() && !this.isSuperAdmin() && !this.tableAccess.can('OtrMeRegistrationStatus', 'GET')) {
      this.notifications.error('Your user role is not valid as an organisation to apply for EOI or tenders.');
      return;
    }

    if (!this.currentUser() || this.isSuperAdmin()) {
      this.navigateToSchemeForm(this.selectedScheme());
      return;
    }

    // Asked of the backend on every Apply: the prompt shows only when reg-status reports no registration at all.
    this.registrationStatus$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: registered => {
          if (registered) {
            this.navigateToSchemeForm(this.selectedScheme());
            return;
          }
          this.pendingApplyAfterOtrDismiss = true;
          this.showOtrPromptModal.set(true);
        },
        error: (err: ApiError | unknown) => {
          if (err instanceof ApiError && (err.status === 403 || err.code === 'FORBIDDEN')) {
            this.notifications.error('Your user role is not valid as an organisation to apply for EOI or tenders.');
            return;
          }
          // The check failed: go on; the application form shows the backend's own answer.
          this.navigateToSchemeForm(this.selectedScheme());
        }
      });
  }

  goToProfile(): void {
    this.pendingApplyAfterOtrDismiss = false;
    this.dismissOtrPrompt();
    this.router.navigate(['/profile']);
  }

  goToRegistration(): void {
    this.pendingApplyAfterOtrDismiss = false;
    this.dismissOtrPrompt();
    this.router.navigate(['/profile']);
  }

  /** Opens one of the EOI's published files (matched by its title) from the backend. */
  downloadDoc(docType: string): void {
    const id = this.backendId(this.selectedScheme());
    if (id === null) return;
    this.schemeService
      .openAttachment(id, docType)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(blob => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      });
  }

  getSchemeDescription(scheme: SchemeTender | null): string {
    return scheme?.eoiDescription ?? '';
  }

  // ---- Configure / edit EOI ------------------------------------------------

  /**
   * Back on this tab while configuring an EOI (e.g. after adding a Scheme Finance in Finance Master, opened in a new
   * tab): the options are read again, so the EMD and processing fee fill in without reopening the form.
   */
  @HostListener('window:focus')
  onWindowFocus(): void {
    if (this.showConfigureScreen()) this.loadMasterOptions();
  }

  /** The form's dropdowns from GET /eoi/configurations/options (only what the backend accepts for an EOI). */
  private loadMasterOptions(): void {
    if (!this.schemeService.isAdmin()) return;
    this.loadSchemeCategories();
    this.schemeService
      .loadOptions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: options => {
          const schemes = schemeItemsFrom(options);
          this.schemeMasterItems.set(schemes);
          this.schemeMasterNames.set(Array.from(new Set(schemes.map(s => s.schemeName))));
          // Scheme Categories come from Scheme Category Master (loadSchemeCategories); the options list is used
          // only when the master could not be read.
          if (this.schemeCategoryNames().length === 0 && options.schemeCategories?.length) {
            this.schemeCategoryNames.set(options.schemeCategories.map(c => c.name));
          }
          this.eoiCategoryNames.set(options.eoiCategories.map(c => c.name));
          this.docMasterItems.set(docItemsFrom(options));
          this.annexureMasterItems.set(annexureItemsFrom(options));
          this.eoiFormVersion.update(v => v + 1);
        },
        error: () => {
          this.schemeMasterItems.set([]);
          this.schemeMasterNames.set([]);
          this.eoiCategoryNames.set([]);
          this.docMasterItems.set([]);
          this.annexureMasterItems.set([]);
        }
      });
  }

  /** Active Scheme Category Master entries (GET /api/master/scheme-categories) for the multi-select. */
  private loadSchemeCategories(): void {
    this.dataEngine
      .for<SchemeCategoryMasterItem>('SCHEME_CATEGORIES', { idKey: 'id' })
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: items => {
          const names = (items ?? [])
            .filter(c => c.status !== 'Inactive')
            .map(c => c.categoryName?.trim())
            .filter((n): n is string => !!n);
          if (names.length > 0) {
            this.schemeCategoryNames.set(Array.from(new Set(names)));
            this.eoiFormVersion.update(v => v + 1);
          }
        },
        error: () => { /* the options list (loadMasterOptions) is the fallback */ }
      });
  }

  onSchemeSelected(schemeName: string): void {
    if (!schemeName) {
      this.newEoiData.documents = [];
      this.newEoiData.annexures = [];
      this.newEoiData.documentFiles = {};
      this.eoiFormVersion.update(v => v + 1);
      return;
    }

    // Documents and annexures start empty: the admin adds the ones this EOI needs ("+ Add Document / Annexure"),
    // choosing from those linked to the scheme.
    this.newEoiData.documents = [];
    this.newEoiData.annexures = [];
    this.newEoiData.documentFiles = {};
    this.eoiFormVersion.update(v => v + 1);
  }

  /** Clears a backend error once the form changes. */
  onFormChange(): void {
    if (this.fileError()) this.fileError.set('');
  }

  openConfigureScreen(updateUrl = true): void {
    this.loadMasterOptions();
    this.editingSchemeRefNo.set(null);
    this.editingDetail = null;
    this.keptDates.set(null);
    this.newEoiSubmitted.set(false);
    this.fileError.set('');
    this.eoiCurrentStep.set(1);
    this.newEoiData = createEmptyEoiForm();
    this.eoiFormVersion.update(v => v + 1);
    this.selectedScheme.set(null);
    this.showConfigureScreen.set(true);
    if (updateUrl) {
      this.router.navigate([], { relativeTo: this.route, queryParams: { action: 'create' } });
    }
    scrollPageToTop();
  }

  openConfigureEoiModal(): void {
    this.openConfigureScreen();
  }

  nextEoiStep(): void {
    this.eoiCurrentStep.update(step => Math.min(3, step + 1));
    scrollPageToTop();
  }

  prevEoiStep(): void {
    this.eoiCurrentStep.update(step => Math.max(1, step - 1));
    scrollPageToTop();
  }

  goToEoiStep(step: number): void {
    if (step >= 1 && step <= 3) {
      this.eoiCurrentStep.set(step);
      scrollPageToTop();
    }
  }

  /** Opens the form with the EOI as the backend has it (documents, attachments, custom fields). */
  editScheme(scheme: SchemeTender, updateUrl = true): void {
    const id = this.backendId(scheme);
    if (id === null) return;
    this.loadMasterOptions();
    this.schemeService
      .getDetail(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(detail => {
        // The backend decides when an EOI can be edited (scheduled, or closed with a corrigendum; not while open).
        if (!detail.isEditable) {
          this.notifications.error(detail.editDisabledReason || 'This EOI cannot be edited now.');
          return;
        }
        this.editingDetail = detail;
        this.keptDates.set(
          detail.requiresCorrigendum
            ? { publishedDate: detail.publishedDate ?? '', submissionDate: detail.closingDate ?? '' }
            : null
        );
        this.editingSchemeRefNo.set(detail.refNo);
        this.newEoiSubmitted.set(false);
        this.fileError.set('');
        this.eoiCurrentStep.set(1);
        this.newEoiData = detailToForm(detail);
        this.eoiFormVersion.update(v => v + 1);
        this.selectedScheme.set(null);
        this.showConfigureScreen.set(true);
        if (updateUrl) {
          this.router.navigate([], { relativeTo: this.route, queryParams: { action: 'edit', refNo: detail.refNo } });
        }
        scrollPageToTop();
      });
  }

  closeConfigureScreen(): void {
    this.showConfigureScreen.set(false);
    this.editingSchemeRefNo.set(null);
    this.editingDetail = null;
    this.keptDates.set(null);
    this.newEoiSubmitted.set(false);
    this.fileError.set('');
    this.eoiCurrentStep.set(1);
    const action = this.route.snapshot.queryParams['action'];
    if (action === 'create' || action === 'edit') {
      this.router.navigate([], { relativeTo: this.route, queryParams: {} });
    }
  }

  closeConfigureEoiModal(): void {
    this.closeConfigureScreen();
  }

  addEoiDocument(): void {
    this.newEoiData.documents.push('');
    this.eoiFormVersion.update(v => v + 1);
  }

  removeEoiDocument(index: number): void {
    this.newEoiData.documents.splice(index, 1);
    if (this.newEoiData.documentFiles) {
      const newFiles: Record<number, any> = {};
      for (const [key, val] of Object.entries(this.newEoiData.documentFiles)) {
        const k = Number(key);
        if (k < index) newFiles[k] = val;
        else if (k > index) newFiles[k - 1] = val;
      }
      this.newEoiData.documentFiles = newFiles;
    }
    this.eoiFormVersion.update(v => v + 1);
  }

  addEoiAnnexure(): void {
    if (!this.newEoiData.annexures) this.newEoiData.annexures = [];
    this.newEoiData.annexures.push('');
    this.eoiFormVersion.update(v => v + 1);
  }

  removeEoiAnnexure(index: number): void {
    if (this.newEoiData.annexures && index >= 0 && index < this.newEoiData.annexures.length) {
      this.newEoiData.annexures.splice(index, 1);
      this.eoiFormVersion.update(v => v + 1);
    }
  }

  getSchemeAnnexures(scheme: SchemeTender): EoiDocumentItem[] {
    return (scheme.annexures ?? []).map((ann, idx) => ({ sNo: idx + 1, name: ann, size: '' }));
  }

  /** What the EOI requires from applicants: its documents, then the details they fill in (Uploading Details fields). */
  getSchemeRequiredDocs(scheme: SchemeTender): EoiRequiredInfoItem[] {
    const docs = (scheme.requiredDocs ?? []).map(name => ({ name, note: '' }));
    const details = (scheme.requiredFields ?? []).map(f => ({ name: f.label, note: f.mandatory ? 'Details to fill in, mandatory' : 'Details to fill in' }));
    return [...docs, ...details].map((item, idx) => ({ sNo: idx + 1, ...item }));
  }

  // ---- Row actions ---------------------------------------------------------

  toggleActiveStatus(scheme: SchemeTender): void {
    const id = this.backendId(scheme);
    if (!this.isSuperAdmin() || scheme.isFrozen || id === null) return;
    const newActive = scheme.isActive === false;
    this.schemeService
      .setActive(id, newActive)
      .pipe(takeUntilDestroyed(this.destroyRef))
      // The page again from the backend: the row's actions and the status counts change with it.
      .subscribe({ next: () => this.reloadList(), error: (error: unknown) => this.fileError.set(this.errorText(error)) });
  }

  // ---- Committee assignment ------------------------------------------------

  /**
   * Loads the eligible people (GET /eoi/configurations/committee-candidates) and the EOI's current committee
   * (GET /eoi/configurations/{id}/committee) together, then opens the dialog. People are keyed by SSO ID.
   */
  openAddCommitteeModal(scheme: SchemeTender): void {
    const id = this.backendId(scheme);
    if (!this.isSuperAdmin() || id === null) return;
    this.committeeError.set('');
    forkJoin({ candidates: this.schemeService.committeeCandidates(), committee: this.schemeService.getCommittee(id) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ candidates, committee }) => {
          const current = [committee.approver, ...committee.members].filter((u): u is NonNullable<typeof u> => !!u);
          this.availableAdmins.set(mergeCommitteePeople(candidates, current.map(toCommitteeAdmin)));
          this.selectedSchemeForCommittee.set({
            ...scheme,
            eoiDescription: committee.description ?? scheme.eoiDescription,
            committeeApprover: committee.approver?.ssoid ?? '',
            committeeMembers: committee.members.map(m => m.ssoid),
            committeeOfficeOrders: (committee.officeOrders ?? []).map(o => ({ id: o.id, title: o.title, fileName: o.fileName }))
          });
          this.showCommitteeModal.set(true);
        },
        error: (error: unknown) => this.fileError.set(error instanceof ApiError ? error.message : 'The committee could not be loaded.')
      });
  }

  closeCommitteeModal(): void {
    if (this.committeeSaving()) return;
    this.showCommitteeModal.set(false);
    this.selectedSchemeForCommittee.set(null);
    this.committeeError.set('');
  }

  /**
   * Uploads the office order (attachments, kind=CommitteeOrder) when a new one was chosen, then
   * PUT /eoi/configurations/{id}/committee with the selected SSO IDs. The backend requires the order and
   * validates eligibility.
   */
  saveCommittee(payload: CommitteeSavePayload): void {
    const scheme = this.selectedSchemeForCommittee();
    const id = this.backendId(scheme);
    if (!scheme || id === null || this.committeeSaving()) return;
    this.committeeSaving.set(true);
    this.committeeError.set('');
    const order = payload.officeOrder;
    const upload$: Observable<EoiDetail | null> = order
      ? this.schemeService.addCommitteeOrder(id, order.title, order.file)
      : of(null);
    upload$
      .pipe(
        switchMap(() => this.schemeService.saveCommittee(id, payload.approver ?? '', payload.members)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: () => {
          this.committeeSaving.set(false);
          this.closeCommitteeModal();
          this.notifications.success('Committee saved and assigned members notified.');
          this.portalNotifications?.refresh();
          this.reloadList();
        },
        error: (error: unknown) => {
          this.committeeSaving.set(false);
          this.committeeError.set(committeeErrorText(error));
        }
      });
  }

  // ---- Attachments ---------------------------------------------------------

  openAttachmentModal(): void {
    this.showAttachmentModal.set(true);
  }

  closeAttachmentModal(): void {
    this.showAttachmentModal.set(false);
  }

  onAttachmentAdded(attachment: EoiAttachment): void {
    this.newEoiData.attachments.push(attachment);
    this.showAttachmentModal.set(false);
    this.eoiFormVersion.update(v => v + 1);
  }

  removeAttachment(index: number): void {
    this.newEoiData.attachments.splice(index, 1);
    this.eoiFormVersion.update(v => v + 1);
  }

  // ---- Corrigendum (edit mode) ---------------------------------------------

  /**
   * Saves the confirmed edit with its corrigendum. A closed EOI uploads the corrigendum first (the backend
   * saves the edit only after one); otherwise the edit is saved and the optional corrigendum issued after it.
   */
  submitCorrigendumAndSave(submission: CorrigendumSubmission): void {
    if (!this.pendingEditSave) return;
    const editing = this.editingDetail;
    const file = submission.file;
    const title = submission.title?.trim() ?? '';
    if (!this.corrigendumRequired() || !editing || !file || !title) {
      this.pendingEditSave = false;
      this.showCorrigendumModal.set(false);
      this.saveToBackend(false, submission);
      return;
    }
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.fileError.set('');
    this.schemeService
      .addCorrigendum(editing.id, title, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.pendingEditSave = false;
          this.showCorrigendumModal.set(false);
          this.saveToBackend(false, null);
        },
        error: (error: unknown) => {
          this.isSubmitting.set(false);
          this.pendingEditSave = false;
          this.showCorrigendumModal.set(false);
          this.showConfigureScreen.set(true);
          this.fileError.set(this.errorText(error));
        }
      });
  }

  closeCorrigendumModal(): void {
    this.pendingEditSave = false;
    this.showCorrigendumModal.set(false);
    this.showConfigureScreen.set(true);
  }

  // ---- Submit --------------------------------------------------------------

  submitNewEoi(): void {
    this.newEoiSubmitted.set(true);

    const validation = validateEoiFormComplete(this.newEoiData, {
      existingRefNos: this.existingRefNos(),
      currentRefNo: this.editingSchemeRefNo(),
      activeSchemeNames: this.schemeNameOptions(),
      activeEoiCategories: [...this.eoiCategoryOptions()],
      schemeMasterItems: this.schemeMasterItems(),
      isScheduled: true,
      keptDates: this.keptDates(),
      financeMissing: !!this.newEoiData.scheme && !!this.newEoiData.financialYear && !!this.eoiOptions()
        && schemeFinanceFor(this.eoiOptions(), this.newEoiData.scheme, this.newEoiData.financialYear) === null
    });

    if (!validation.isValid) {
      const firstInvalidKey = Object.keys(validation.errors)[0];
      if (firstInvalidKey) this.focusField(firstInvalidKey);
      return;
    }

    // Publish Details information needs its values (shown to applicants); the errors show under the fields.
    if (publishValueErrors(this.newEoiData.publishFields).length > 0) {
      this.goToEoiStep(1);
      this.notifications.error('Enter the values of the Additional EOI Information on Publish Details.');
      return;
    }

    this.showConfirmSubmitEoiModal.set(true);
  }

  /** "Save as Draft": the backend only needs the reference number and the scheme. */
  saveDraftEoi(): void {
    this.saveToBackend(true, null);
  }

  confirmSubmitNewEoi(): void {
    this.showConfirmSubmitEoiModal.set(false);
    if (this.editingDetail) {
      // Edit: ask for the corrigendum first (required for a closed EOI); the edit is saved when that dialog is submitted.
      this.pendingEditSave = true;
      this.corrigendumRequired.set(!!this.editingDetail.requiresCorrigendum);
      this.showConfigureScreen.set(false);
      this.showCorrigendumModal.set(true);
      return;
    }
    this.saveToBackend(false, null);
  }

  closeConfirmSubmitEoiModal(): void {
    this.showConfirmSubmitEoiModal.set(false);
  }

  /** The full-screen loader's message while the EOI is saved. */
  readonly submittingMessage = signal('Saving EOI...');

  private saveToBackend(saveAsDraft: boolean, corrigendum: CorrigendumSubmission | null): void {
    if (this.isSubmitting()) return;
    this.submittingMessage.set(
      saveAsDraft ? 'Saving EOI as draft...' : this.editingDetail ? 'Updating EOI...' : 'Publishing EOI and uploading its documents...'
    );
    this.isSubmitting.set(true);
    this.fileError.set('');
    const editing = this.editingDetail;
    const save$ = editing
      ? this.schemeService.updateEoi(editing.id, this.newEoiData, saveAsDraft)
      : this.schemeService.createEoi(this.newEoiData, saveAsDraft);

    save$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        const finish = (showSuccess = true) => {
          this.isSubmitting.set(false);
          this.showConfigureScreen.set(false);
          this.editingSchemeRefNo.set(null);
          this.editingDetail = null;
          this.keptDates.set(null);
          this.router.navigate([], { relativeTo: this.route, queryParams: {} });
          if (showSuccess) {
            const ref = saved.refNo || this.newEoiData.refNo;
            if (saveAsDraft) {
              this.notifications.success(`EOI "${ref}" saved as draft.`);
            } else if (!editing || editing.status === 'Draft') {
              this.notifications.success(`Congratulations! EOI "${ref}" configured and published.`);
            } else {
              this.notifications.success(`EOI "${ref}" configuration updated.`);
            }
          }
          this.portalNotifications?.refresh();
          this.reloadList();
        };
        if (corrigendum?.file && corrigendum.title?.trim()) {
          this.schemeService
            .addCorrigendum(saved.id, corrigendum.title.trim(), corrigendum.file)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: () => finish(true),
              error: (error: unknown) => {
                finish(false);
                this.fileError.set(this.errorText(error));
              }
            });
        } else {
          finish(true);
        }
      },
      error: (error: unknown) => {
        this.isSubmitting.set(false);
        this.showConfigureScreen.set(true);
        this.fileError.set(this.errorText(error));
        if (error instanceof ApiError && error.fieldErrors.length > 0) {
          const first = Object.keys(mapSaveErrors(error.fieldErrors))[0];
          if (first) this.focusField(first);
        }
      }
    });
  }

  /** The backend's messages, one per line (field errors first). */
  private errorText(error: unknown): string {
    if (!(error instanceof ApiError)) return 'The EOI could not be saved. Please try again.';
    const fields = Object.values(mapSaveErrors(error.fieldErrors));
    return fields.length > 0 ? fields.join(' ') : error.message;
  }

  /** Shows the wizard step of a form field and focuses it. */
  private focusField(key: string): void {
    const fieldMap: Record<string, string> = {
      refNo: 'eoiRefNoInput',
      scheme: 'eoiSchemeSelect',
      schemeCategory: 'eoiSchemeCategorySelect',
      eoiCategory: 'eoiCategorySelect',
      publishedDate: 'eoiPublishedDateInput',
      submissionDate: 'eoiSubmissionDateInput',
      eoiDurationValue: 'eoiDurationInput',
      description: 'eoiDescriptionInput',
      financialYear: 'eoiFinancialYearInput',
      emdFee: 'eoiEmdFeeInput',
      processFee: 'eoiProcessFeeInput'
    };
    const elId = fieldMap[key];
    const step = elId ? 1 : 2;
    const focus = () => {
      if (!elId || typeof document === 'undefined') return;
      const el = document.getElementById(elId);
      el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      el?.focus();
    };
    if (this.eoiCurrentStep() !== step) {
      this.eoiCurrentStep.set(step);
      setTimeout(focus);
    } else {
      focus();
    }
  }
}
