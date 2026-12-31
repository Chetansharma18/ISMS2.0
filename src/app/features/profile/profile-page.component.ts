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
        class="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1 rounded-full text-[12px] font-medium bg-[#FFFAEB] text-[#946200] border border-[#FDE68A] select-none shrink-0"
        role="status"
        title="Your KYC verification is pending"
      >
        <app-icon name="alert-triangle" size="xs" [stroke]="2" />
        <span>KYC Pending</span>
      </span>
    </ng-template>

    <div class="w-full min-h-full font-sans p-4 sm:p-6">
      <div class="mx-auto w-full max-w-[1200px] space-y-5">

      @if (isAspirant()) {
        <!-- ASPIRANT PROFILE VIEW -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-[#7C0E44]">
              Aspirant Profile Summary
            </h1>
            <p class="mt-1 text-xs sm:text-[13px] text-[#625663]">
              Complete your candidate registration steps to become eligible to express interest in training programs under RSLDC.
            </p>
          </div>
          <ng-container *ngTemplateOutlet="kycBadge" />
        </div>

        <div class="w-full bg-white border border-[#E2E4E8] rounded-[12px] p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
          <div class="flex flex-col sm:flex-row items-center sm:items-start md:items-center text-center sm:text-left gap-4 sm:gap-6 flex-1 min-w-0">
            <app-progress-ring
              [value]="aspirantCompletionPercentage()"
              [complete]="isAspirantComplete()"
              class="w-20 h-20 sm:w-24 sm:h-24"
            />
            <div class="flex-1 min-w-0 space-y-1.5 sm:space-y-2">
              <h2 class="text-base sm:text-[17px] font-bold text-[#7C0E44]">Aspirant Registration</h2>
              <p class="text-[13px] text-[#625663] leading-relaxed max-w-3xl">
                Complete all mandatory candidate registration steps to become eligible for skill training admissions. Once complete, you can express interest for all open training programs.
              </p>
            </div>
          </div>
        </div>

        <app-aspirant-profile-form (profileSaved)="onAspirantProfileSaved()"></app-aspirant-profile-form>

        @if (showSecurityPin) {
          <app-security-pin-card />
        }
      } @else {
        <!-- 1. Compact Page Heading -->
        <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-[#7C0E44]">
              Profile summary
            </h1>
            <p class="mt-1 text-xs sm:text-[13px] text-[#625663]">
              View and manage your account information.
            </p>
          </div>
          <ng-container *ngTemplateOutlet="kycBadge" />
        </header>

        @if (otrLoading()) {
          <app-loader activity="detail-page" text="Loading your profile..." />
        } @else {
          <!-- 2. Profile Name Header (with Reference Number, Registration Status & Actions inside) -->
          <section id="otr-registration-header" class="w-full rounded-[12px] border border-[#E2E4E8] bg-white px-4 py-4 sm:px-6 sm:py-5 scroll-mt-24">
            <div class="flex items-center gap-3.5 sm:gap-4 min-w-0">
              <div
                class="flex h-12 w-12 sm:h-[52px] sm:w-[52px] shrink-0 items-center justify-center rounded-full bg-[#FCF0F2] text-[16px] sm:text-[18px] font-semibold text-[#7C0E44] uppercase select-none"
                aria-hidden="true"
              >
                {{ identityInitials() }}
              </div>
              <div class="min-w-0 flex-1">
                <h2 class="text-[18px] sm:text-[20px] font-bold tracking-tight text-[#7C0E44] truncate">
                  {{ identityName() }}
                </h2>
                <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-[#625663]">
                  @if (roleLabel()) {
                    <span>{{ roleLabel() }}</span>
                  }
                  @if (roleLabel() && identitySsoId()) {
                    <span aria-hidden="true">·</span>
                  }
                  @if (identitySsoId()) {
                    <span class="text-[12.5px] tabular-nums">{{ identitySsoId() }}</span>
                  }
                </div>
              </div>
            </div>

            @if (mode() !== 'account') {
              <app-profile-otr-card
                section="header-inline"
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
            }
          </section>

          <!-- 3. Two-Column Workspace: Account Information (Left) + Security PIN Card (Right) -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div [class]="showSecurityPin ? 'lg:col-span-8 min-w-0' : 'lg:col-span-12 min-w-0'">
              @if (mode() === 'account' || profileLoading() || account().length > 0) {
                <app-profile-account-card [fields]="account()" [roleLabel]="roleLabel()" [loading]="profileLoading()" />
              }
            </div>

            @if (showSecurityPin) {
              <div class="lg:col-span-4 min-w-0">
                <app-security-pin-card />
              </div>
            }
          </div>

          <!-- 4. Expandable Organization Registration Details (Bottom of Page) -->
          @if (mode() !== 'account') {
            <app-profile-otr-card
              section="details"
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
          }
        }
      }
      </div>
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

  protected readonly identityName = computed(() => {
    const src = this.accountSource() as { displayName?: string; name?: string; SSOID?: string; ssoId?: string } | null;
    return src?.displayName || src?.name || this.currentUser()?.label || src?.SSOID || src?.ssoId || this.currentUser()?.ssoId || 'User';
  });

  protected readonly identitySsoId = computed(() => {
    const src = this.accountSource() as { SSOID?: string; ssoId?: string } | null;
    return src?.SSOID || src?.ssoId || this.currentUser()?.ssoId || '';
  });

  protected readonly identityInitials = computed(() => {
    const parts = this.identityName().trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  });


  /** The permissions response decides: the registration status may be read, and the first step may be saved. */
  private readonly canReadRegistration = computed(() => this.tableAccess.can(OTR_TABLE, 'GET'));
  private readonly canStartRegistration = computed(
    () => this.canReadRegistration() && this.tableAccess.can('OtrMeOrganisation', 'POST')
  );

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

  /** Toggles the full OTR details view inline at the bottom of `/profile`, lazy-loading only permitted sections on first open. */
  toggleOtrDetails(): void {
    const nextOpen = !this.otrDetailsOpen();
    this.otrDetailsOpen.set(nextOpen);
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';

    if (nextOpen) {
      setTimeout(() => {
        document.getElementById('otr-inline-details')?.scrollIntoView({ behavior, block: 'start' });
      }, 40);
    } else {
      setTimeout(() => {
        document.getElementById('otr-registration-header')?.scrollIntoView({ behavior, block: 'start' });
        (document.getElementById('otr-view-details-btn') as HTMLElement | null)?.focus();
      }, 20);
    }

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
        error: () => { }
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
      .subscribe({ error: () => { } });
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
