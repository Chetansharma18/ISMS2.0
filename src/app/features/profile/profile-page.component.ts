import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { PermissionService } from '../../core/permissions/permission.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NgTemplateOutlet } from '@angular/common';
import { IconComponent, LoaderComponent, ProgressRingComponent } from '../../shared';
import { AspirantProfileFormComponent } from '../aspirant/components/aspirant-profile-form.component';
import { AspirantPortalService } from '../aspirant/services/aspirant-portal.service';
import { OtrFormDef, OtrRecords, OtrRegistrationStatusDto } from '../registration/models/otr-api.model';
import { formSteps, documentsFrom, referenceNumber } from '../registration/otr-form.util';
import { OtrFormService } from '../registration/services/otr-form.service';
import { OtrPdfService } from '../registration/services/otr-pdf.service';
import { OtrRegistrationService } from '../registration/services/otr-registration.service';
import { ProfileAccountCardComponent } from './parts/profile-account-card.component';
import { ProfileOtrCardComponent } from './parts/profile-otr-card.component';
import { SecurityPinCardComponent } from './parts/security-pin-card.component';
import { OtrProfilePermissions, ProfileMode, accountFields, hasFilledOtrFromRegStatus, profileMode, sessionRoleName } from './profile-view.util';

/** Backend table of the Organization Registration Form check (verified via /api/otr/me/reg-status). */
const OTR_TABLE = 'OtrMeRegistrationStatus';

/**
 * Profile. Aspirants have their own profile form. For everyone else:
 * - a user who has saved a Organization Registration Form (any role) sees it as filled, built from the backend form
 *   definition and their records (fixed and FormManager fields);
 * - a user signed in with the default role (`User`, every new RajSSO user) who has not filled it sees its steps
 *   to start from;
 * - any other user sees the account details of GET /auth/me.
 */
@Component({
  selector: 'app-profile-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    IconComponent,
    AspirantProfileFormComponent,
    LoaderComponent,
    ProgressRingComponent,
    ProfileAccountCardComponent,
    ProfileOtrCardComponent,
    SecurityPinCardComponent
  ],
  template: `
    <!-- KYC status shown on every profile. No KYC check is connected yet, so it reads "Pending". -->
    <ng-template #kycBadge>
      <span
        class="relative z-10 inline-flex items-center gap-1.5 self-start md:self-center px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs select-none"
        role="status"
        title="Your KYC verification is pending"
      >
        <app-icon name="alert-triangle" size="sm" [stroke]="2.2" />
        <span>KYC Pending</span>
      </span>
    </ng-template>

    <div class="w-full min-h-full font-sans p-4 sm:p-5 space-y-5" style="background-color: #FFFFFF;">

      @if (isAspirant()) {
        <!-- ASPIRANT PROFILE VIEW -->
        <div class="relative w-full rounded-[10px] overflow-hidden border border-[#E4E7F1] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 py-3.5 sm:px-7 sm:py-4 bg-[#FEF1F6]">
          <div
            class="absolute inset-0 bg-cover bg-no-repeat pointer-events-none"
            style="background-image: url('/raj.png'); background-position: right 20%; opacity: 0.95;"
          ></div>
          <div
            class="absolute inset-0 pointer-events-none"
            style="background: linear-gradient(90deg, #FEF1F6 0%, #FEF1F6 28%, rgba(252, 240, 242, 0.90) 52%, rgba(252, 240, 242, 0.30) 72%, transparent 100%);"
          ></div>
          <div class="relative z-10 flex items-center gap-3">
            <div>
<<<<<<< HEAD
              <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-[#7C0E44]">
                Aspirant Profile Summary
              </h1>
              <p class="text-xs sm:text-[13px] text-[#625663] mt-1 font-normal">
=======
              <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B2A6B] m-0">
                Aspirant Profile Summary
              </h1>
              <p class="text-xs sm:text-[13px] text-[#525B76] mt-1 m-0 font-normal">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                Complete your candidate registration steps to become eligible to express interest in training programs under RSLDC.
              </p>
            </div>
          </div>
          <ng-container *ngTemplateOutlet="kycBadge" />
        </div>

        <div class="w-full bg-white border border-[#E4E7F1] rounded-[10px] p-4 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
          <div class="flex flex-col sm:flex-row items-center sm:items-start md:items-center text-center sm:text-left gap-4 sm:gap-6 flex-1 min-w-0">
            <app-progress-ring
              [value]="aspirantCompletionPercentage()"
              [complete]="isAspirantComplete()"
              class="w-20 h-20 sm:w-24 sm:h-24"
            />
            <div class="flex-1 min-w-0 space-y-1.5 sm:space-y-2">
<<<<<<< HEAD
              <h2 class="text-base sm:text-[17px] font-bold text-[#25212A]">Aspirant Registration</h2>
              <p class="text-xs sm:text-[13px] text-[#625663] leading-relaxed max-w-3xl">
=======
              <h2 class="text-base sm:text-[17px] font-bold text-[#1A2240] m-0">Aspirant Registration</h2>
              <p class="text-xs sm:text-[13px] text-[#525B76] leading-relaxed m-0 max-w-3xl">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                Complete all mandatory candidate registration steps to become eligible for skill training admissions. Once complete, you can express interest for all open training programs.
              </p>
            </div>
          </div>
        </div>

        <app-aspirant-profile-form (profileSaved)="onAspirantProfileSaved()"></app-aspirant-profile-form>
      } @else {
        <!-- HERO BANNER -->
        <div class="relative w-full rounded-[10px] overflow-hidden border border-[#E4E7F1] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 py-3.5 sm:px-7 sm:py-4 bg-[#FEF1F6]">
          <div
            class="absolute inset-0 bg-cover bg-no-repeat pointer-events-none"
            style="background-image: url('/raj.png'); background-position: right 20%; opacity: 0.95;"
          ></div>
          <div
            class="absolute inset-0 pointer-events-none"
            style="background: linear-gradient(90deg, #FEF1F6 0%, #FEF1F6 28%, rgba(252, 240, 242, 0.90) 52%, rgba(252, 240, 242, 0.30) 72%, transparent 100%);"
          ></div>
          <div class="relative z-10 flex items-center gap-3">
            <div>
<<<<<<< HEAD
              <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-[#7C0E44]">Profile Summary</h1>
              <p class="text-xs sm:text-[13px] text-[#625663] mt-1 font-normal">
=======
              <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B2A6B] m-0">Profile Summary</h1>
              <p class="text-xs sm:text-[13px] text-[#525B76] mt-1 m-0 font-normal">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                @if (mode() === 'account') {
                  Your account details as registered with the portal.
                } @else {
                  
                }
              </p>
            </div>
          </div>
          <ng-container *ngTemplateOutlet="kycBadge" />
        </div>

        @if (otrLoading()) {
          <app-loader activity="detail-page" text="Loading your profile..." />
        } @else {
          @switch (mode()) {
            @case ('account') {
              <app-profile-account-card [fields]="account()" [roleLabel]="roleLabel()" [loading]="profileLoading()" />
            }
            @default {
              <app-profile-otr-card
                [form]="otrForm()"
                [records]="otrRecords()"
                [regStatus]="regStatus()"
                [detailsOpen]="otrDetailsOpen()"
                [detailsLoading]="otrDetailsLoading()"
                [permissions]="otrPermissions()"
                (openStep)="openRegistration($event)"
                (editStep)="openRegistration($event, true)"
                (toggleDetails)="toggleOtrDetails()"
                (viewDocument)="viewDocument($event)"
                (downloadPdf)="downloadOtrPdf()"
              />
              @if (profileLoading() || account().length > 0) {
                <app-profile-account-card [fields]="account()" [roleLabel]="roleLabel()" [loading]="profileLoading()" />
              }
            }
          }
        }
      }

      <!-- Security PIN for PIN sign-in: only with real (RajSSO) sign-in, the backend owns the PIN -->
      @if (showSecurityPin) {
        <app-security-pin-card />
      }
    </div>
  `
})
export class ProfilePageComponent {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly permissions = inject(PermissionService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly otr = inject(OtrRegistrationService);
  /** The backend registration in the shape the PDF uses (filled by OtrRegistrationService). */
  private readonly otrData = inject(OtrFormService);
  private readonly otrPdf = inject(OtrPdfService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly aspirantPortal = inject(AspirantPortalService);

  protected readonly showSecurityPin = !!this.authService.currentUser();

  readonly currentUser = this.authService.currentUser;
  readonly isAspirant = computed(() => this.currentUser()?.role === 'aspirant' || this.permissions.hasRole('aspirant'));
  readonly isAspirantComplete = this.aspirantPortal.isProfileComplete;
  readonly aspirantCompletionPercentage = computed(() => (this.isAspirantComplete() ? 100 : 0));

  readonly otrLoading = signal(false);
  readonly otrDetailsOpen = signal(false);
  readonly otrDetailsLoading = signal(false);
  readonly otrForm = signal<OtrFormDef | null>(null);
  readonly otrRecords = signal<OtrRecords>({});
  readonly regStatus = signal<OtrRegistrationStatusDto | null>(null);

  readonly otrPermissions = computed<OtrProfilePermissions>(() => ({
    canViewOrganisation: this.tableAccess.can('OtrMeOrganisation', 'GET'),
    canAddOrganisation: this.tableAccess.can('OtrMeOrganisation', 'POST'),
    canEditOrganisation: this.tableAccess.can('OtrMeOrganisation', 'PUT'),
    canViewAuthPerson: this.tableAccess.can('OtrMeAuthorizedPerson', 'GET'),
    canAddAuthPerson: this.tableAccess.can('OtrMeAuthorizedPerson', 'POST'),
    canEditAuthPerson: this.tableAccess.can('OtrMeAuthorizedPerson', 'PUT'),
    canViewBank: this.tableAccess.can('OtrMeBankDetails', 'GET'),
    canAddBank: this.tableAccess.can('OtrMeBankDetails', 'POST'),
    canEditBank: this.tableAccess.can('OtrMeBankDetails', 'PUT'),
    canSubmit: this.tableAccess.can('OtrMeSubmit', 'POST')
  }));

  readonly profileLoading = computed(() => this.authService.profileLoading());
  private readonly accountSource = computed(() => this.authService.profile() ?? this.authService.userDetails?.() ?? null);
  readonly account = computed(() => accountFields(this.accountSource()));

  /** The backend role the session is signed in with (cached profile/user details, else the sign-in role list). */
  private readonly roleName = computed(() => {
    const fromMe = sessionRoleName(this.accountSource());
    if (fromMe) return fromMe;
    const { roles, activeRoleId } = this.authService.sessionRoles();
    return roles.find(r => r.id === activeRoleId)?.name ?? (roles.length === 1 ? roles[0].name : null);
  });
  readonly roleLabel = computed(() => this.currentUser()?.subLabel ?? this.roleName() ?? '');

<<<<<<< HEAD

  /** The permissions response decides: the registration status may be read, and the first step may be saved. */
  private readonly canReadRegistration = computed(() => this.tableAccess.can(OTR_TABLE, 'GET'));
  private readonly canStartRegistration = computed(
    () => this.canReadRegistration() && this.tableAccess.can('OtrMeOrganisation', 'POST')
  );
=======
  /** Signed in with the default role of new users. */
  readonly defaultRole = computed(() => isDefaultRole(this.roleName()));
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

  readonly mode = computed<ProfileMode>(() => {
    if (!this.canReadRegistration()) return 'account';
    return profileMode(hasFilledOtrFromRegStatus(this.regStatus()), this.canStartRegistration());
  });

  constructor() {
    if (!this.isAspirant()) this.loadProfileData();
  }

  openRegistration(step: number, edit = false): void {
    void this.router.navigate(['/registration'], {
      queryParams: edit ? { step, edit: 'true' } : { step }
    });
  }

  /** Toggles the full OTR details view inline inside `/profile`, lazy-loading only permitted sections on first open. */
  toggleOtrDetails(): void {
    const nextOpen = !this.otrDetailsOpen();
    this.otrDetailsOpen.set(nextOpen);
    if (!nextOpen || this.otrForm() || this.otrDetailsLoading()) return;

    this.otrDetailsLoading.set(true);
    this.otr
      .loadForProfile(this.permittedStepKeys())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ form, records }) => {
          this.otrForm.set(form);
          this.otrRecords.set(records);
          this.otrDetailsLoading.set(false);
        },
        error: () => this.otrDetailsLoading.set(false)
      });
  }

  /** The PDF is built from the backend's records (GET /otr/me/*); they are read first when not loaded yet. */
  downloadOtrPdf(): void {
    const generate = (): void => {
      const refNo = this.regStatus()?.referenceNo ?? referenceNumber(this.otrRecords());
      void this.otrPdf.generateOtrPdf(this.otrData.formData(), refNo ?? undefined);
    };
    if (this.otrForm()) {
      generate();
      return;
    }
    this.otr
      .loadForProfile(this.permittedStepKeys())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ form, records }) => {
          this.otrForm.set(form);
          this.otrRecords.set(records);
          generate();
        },
        error: () => {}
      });
  }

  /** The registration steps the permissions response lets this user read. */
  private permittedStepKeys(): string[] {
    const p = this.otrPermissions();
    const keys: string[] = [];
    if (p.canViewOrganisation) keys.push('organisation');
    if (p.canViewAuthPerson) keys.push('authorized-person');
    if (p.canViewBank) keys.push('bank-details');
    return keys;
  }

  /** Opens an uploaded OTR document inline in a single new browser tab. */
  viewDocument(fieldKey: string): void {
    const form = this.otrForm();
    const field = form ? formSteps(form).flatMap(s => s.sections.flatMap(x => x.fields)).find(f => f.key === fieldKey) : undefined;
    if (!field?.documentType) return;
    const doc = documentsFrom(form!, this.otrRecords())[field.key];
    this.otr
      .openDocumentInNewTab(field.documentType, doc?.fileName)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => {} });
  }

  onAspirantProfileSaved(): void {
    this.authService.markProfileCompleted();
  }

  /**
   * Calls GET /api/auth/me for every signed-in user (including admins and OTR users) to show basic account details.
   * For non-admin OTR roles, also calls GET /api/otr/me/reg-status for step completion status.
   */
  private loadProfileData(): void {
    this.authService.loadProfile?.();

    if (!this.canReadRegistration()) return;

    this.otrLoading.set(true);
    this.otr
      .getRegistrationStatus()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: status => {
          this.regStatus.set(status);
          this.otrLoading.set(false);
        },
        error: () => this.otrLoading.set(false)
      });
  }
}
