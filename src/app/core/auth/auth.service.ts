import { Injectable, signal, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { UserRole, RoleConfig } from '../models/role.model';
import { UserPersona } from '../models/user.model';
import { StorageService } from '../services/storage.service';
import { environment } from '../../../environments/environment';
import { API_ENDPOINTS, buildApiUrl } from '../config/api.config';
import { AuthApiService } from './auth-api.service';
import type { BackendRoleSummary, BackendUser, CurrentUserResponse } from './auth-api.models';

/** The user's roles and the one the backend session is scoped to (real sign-in). */
export interface SessionRoles {
  roles: BackendRoleSummary[];
  activeRoleId: number | null;
}
import { humanizeRoleName, landingRouteFor, toPortalRole } from './sso-session.util';

/** Where a real sign-in lands when the backend menu has no item for the role. */
const NO_MENU_LANDING = '/profile';

/** Posts the SSO token to RajSSO the way its "Back To SSO" integration expects (a form POST, full-page). */
function postToSso(url: string, fieldName: string, token: string): void {
  const form = document.createElement('form');
  form.method = 'post';
  form.action = url;
  form.style.display = 'none';
  const field = document.createElement('input');
  field.type = 'hidden';
  field.name = fieldName;
  field.value = token;
  form.appendChild(field);
  document.body.appendChild(form);
  form.submit();
}
import { TableAccessService } from '../permissions/table-access.service';
import { TokenService } from './token.service';

// Canonical definitions live in core/models. Re-exported here so existing
// `import { UserRole } from '.../auth.service'` call sites keep working.
export type { UserRole, RoleConfig } from '../models/role.model';
export type { UserPersona } from '../models/user.model';

export const USER_ROLES: RoleConfig[] = [
  {
    role: 'new_user',
    label: 'New User',
    badge: 'First Time User',
    description: 'First time applicant with incomplete OTR profile'
  },
  {
    role: 'existing_user',
    label: 'Existing User',
    badge: 'Registered TP/PIA',
    description: 'Registered agency with verified  profile'
  },
  {
    role: 'dept_admin',
    label: 'Department User',
    badge: 'Department User',
    description: 'Departmental scheme officer and scrutiny incharge'
  },
  {
    role: 'super_admin',
    label: 'Super Admin',
    badge: 'Super Admin',
    description: 'System administrator with full access'
  },
  {
    role: 'aspirant',
    label: 'Aspirant',
    badge: 'First Time User',
    description: 'First time candidate looking for skill training programs'
  }
];

export const ASPIRANT_ROLE_CONFIG: RoleConfig = USER_ROLES[4];

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private router = inject(Router);
  private storage = inject(StorageService);
  private tokens = inject(TokenService);
  private authApi = inject(AuthApiService);
  private tableAccess = inject(TableAccessService);
  private readonly STORAGE_KEY = 'isms_user';
  private readonly USER_DETAILS_KEY = 'isms_user_details';
  private readonly SESSION_ROLES_KEY = 'isms_session_roles';
  private readonly OTP_VERIFIED_KEY = 'isms_dept_admin_otp_verified';
  private readonly OTR_PROMPT_DISMISSED_KEY = 'isms_otr_prompt_dismissed';

  /** Controls visibility of the theme-based SSO redirecting modal */
  isRedirecting = signal<boolean>(false);

  /** Active logged in user persona */
  currentUser = signal<UserPersona | null>(null);

  /** Flag indicating whether the current department admin session has verified OTP */
  isDeptAdminOtpVerified = signal<boolean>(false);

  /** Label of the active role (the backend role the session is scoped to, e.g. "Super Admin"). */
  readonly activeRoleLabel = computed<string>(() => {
    const user = this.currentUser();
    if (!user) return '';
    return user.subLabel || this.getRoleConfig(user.role).label;
  });

  constructor() {
    this.initUser();
  }

  private initUser(): void {
    try {
      const parsed = this.storage.getItem<UserPersona>(this.STORAGE_KEY);
      if (parsed) {
        this.currentUser.set(parsed);
        this.userDetails.set(this.storage.getItem<BackendUser>(this.USER_DETAILS_KEY));
        this.sessionRoles.set(this.storage.getItem<SessionRoles>(this.SESSION_ROLES_KEY) ?? { roles: [], activeRoleId: null });
      } else {
        // Nobody is signed in until RajSSO says so.
        this.currentUser.set(null);
      }
    } catch {
      // Fallback gracefully
    }
    if (this.storage.getSessionString(this.OTP_VERIFIED_KEY) === 'true') {
      this.isDeptAdminOtpVerified.set(true);
    }
  }

  /** "Login" on the landing page. A user who is still signed in goes straight back into the portal. */
  triggerSsoRedirect(): void {
    const user = this.currentUser();
    if (user) {
      const home = landingRouteFor(user.role);
      void this.router.navigate([home.path], home.queryParams ? { queryParams: home.queryParams } : {});
      return;
    }
    this.isRedirecting.set(true);
  }

  closeSsoRedirect(): void {
    this.isRedirecting.set(false);
  }

  /**
   * Leaves the app for the RajSSO login page. After sign-in, RajSSO posts the user to the backend callback
   * (`/api/auth/verify-sso-token`), which redirects back to the frontend.
   */
  proceedToSsoLogin(): void {
    this.isRedirecting.set(false);
    if (environment.sso.loginUrl) window.location.assign(environment.sso.loginUrl);
  }

  /** True when "Back to SSO" can be offered (someone is signed in through RajSSO). */
  canGoBackToSso(): boolean {
    return !!this.currentUser();
  }

  /**
   * Returns to the RajSSO portal without signing out of ISMS. RajSSO expects the SSO token POSTed as a form field
   * ("userdetails"), so the portal asks the backend for the address and token (GET /auth/backtosso/target) and
   * submits that form itself; the browser then leaves for RajSSO. If the call fails, the backend's own redirect page
   * is opened instead.
   */
  backToSso(): void {
    if (!this.canGoBackToSso()) return;
    const fallback = () => window.location.assign(buildApiUrl(API_ENDPOINTS.AUTH.BACK_TO_SSO.url as string));
    this.authApi
      .backToSsoTarget()
      .subscribe({
        next: target => (target?.url && /^https:\/\//i.test(target.url) ? postToSso(target.url, target.fieldName || 'userdetails', target.token ?? '') : fallback()),
        error: fallback
      });
  }

  /**
   * Opens the portal session for a user signed in through RajSSO (called by SsoLoginFlowService once the backend
   * session exists). The backend already ran the second-factor check, so the department OTP is not asked again.
   */
  completeSignIn(persona: UserPersona, details?: BackendUser | null, redirectTo?: string): void {
    // Short user details from the sign-in response, cached so a reload keeps them without calling /auth/me.
    if (details) {
      this.userDetails.set(details);
      this.storage.setItem(this.USER_DETAILS_KEY, details);
    }
    this.storage.removeSessionItem(this.OTR_PROMPT_DISMISSED_KEY);
    this.login(persona, null);
    this.setDeptAdminOtpVerified(persona.role === 'dept_admin' || persona.role === 'super_admin');

    // Load the table permissions (GET /auth/permissions), then open the first screen the user may use.
    const goHome = () => {
      // e.g. "Forgot PIN" opens the profile to set a new PIN.
      if (redirectTo) {
        this.router.navigateByUrl(redirectTo);
        return;
      }
      // The backend menu decides the first screen. With no menu item (all tables hidden or none permitted) the user
      // lands on the profile; the old role default screens are never used with real sign-in.
      this.router.navigateByUrl(this.tableAccess.firstPermittedRoute() ?? NO_MENU_LANDING);
    };
    this.tableAccess.clear();
    this.tableAccess.load().subscribe({ next: goHome, error: goHome });
  }

  /**
   * Real sign-in: all roles of the user (`{ id, name }`, from the sign-in steps or `/me.availableRoles`) and the one the
   * backend session is scoped to. Drives "Switch Role" in the header; kept in localStorage.
   */
  readonly sessionRoles = signal<SessionRoles>({ roles: [], activeRoleId: null });
  /** Roles the user can switch to (more than one role held). */
  readonly switchableSessionRoles = computed(() => {
    const { roles } = this.sessionRoles();
    return roles.length > 1 ? roles : [];
  });

  setSessionRoles(roles: readonly BackendRoleSummary[], activeRoleId: number | null): void {
    const unique = roles.filter((r, i) => roles.findIndex(x => x.id === r.id) === i);
    const value: SessionRoles = { roles: unique, activeRoleId };
    this.sessionRoles.set(value);
    this.storage.setItem(this.SESSION_ROLES_KEY, value);
  }

  /** Short user details returned at sign-in (id, SSOID, name, email, mobile, roles); kept in localStorage. */
  readonly userDetails = signal<BackendUser | null>(null);

  /** Full profile from `/auth/me`; loaded only when the profile page opens (sign-in uses the short details). */
  readonly profile = signal<CurrentUserResponse | null>(null);
  readonly profileLoading = signal(false);

  /** Loads the full profile (`/auth/me`) for the profile page. No-op when nobody is signed in. */
  loadProfile(): void {
    if (!this.currentUser() || this.profileLoading()) return;
    this.profileLoading.set(true);
    this.authApi.session().subscribe({
      next: me => {
        this.profile.set(me);
        this.profileLoading.set(false);
        // Keep the header in step with the server profile: the name, and the role the session is scoped to
        // (`selectedRole`, the role chosen at sign-in).
        const user = this.currentUser();
        if (!user) return;
        const name = me?.name?.trim() || me?.displayName?.trim() || user.label;
        const sessionRoleName = me?.selectedRole?.name ?? (me?.roles?.length === 1 ? me.roles[0] : null);
        const role = sessionRoleName ? toPortalRole(sessionRoleName) : user.role;
        const subLabel = sessionRoleName ? humanizeRoleName(sessionRoleName) : user.subLabel;
        if (name !== user.label || role !== user.role || subLabel !== user.subLabel) {
          this.login({ ...user, label: name, role, subLabel }, null);
        }
        // Role list for "Switch Role": the backend's full list when it sends one, and the session's active role.
        const current = this.sessionRoles();
        const roles = me?.availableRoles?.length ? me.availableRoles : current.roles;
        const activeRoleId = me?.selectedRoleId ?? me?.selectedRole?.id ?? current.activeRoleId;
        this.setSessionRoles(roles, activeRoleId);
      },
      error: () => this.profileLoading.set(false)
    });
  }

  login(persona: UserPersona, redirectUrl: string | null = '/registration'): void {
    this.currentUser.set(persona);
    this.storage.setItem(this.STORAGE_KEY, persona);
    if (redirectUrl) {
      this.router.navigate([redirectUrl]);
    }
  }

  markProfileCompleted(): void {
    const user = this.currentUser();
    if (user) {
      const updated: UserPersona = { ...user, isProfileComplete: true };
      this.currentUser.set(updated);
      this.storage.setItem(this.STORAGE_KEY, updated);
    }
  }

  setDeptAdminOtpVerified(verified: boolean): void {
    this.isDeptAdminOtpVerified.set(verified);
    if (verified) {
      this.storage.setSessionString(this.OTP_VERIFIED_KEY, 'true');
    } else {
      this.storage.removeSessionItem(this.OTP_VERIFIED_KEY);
    }
  }

  logout(): void {
    this.clearLocalSession();

    // End the server session, then redirect to the portal landing page.
    this.authApi.logout().subscribe({
      next: () => this.router.navigate(['/']),
      error: () => this.router.navigate(['/'])
    });
  }

  /**
   * A role switch ended the server session (switch-role clears the cookies) but the new role was not opened
   * (cancelled or failed): the portal session ends here too. RajSSO stays signed in, so Login brings the user back
   * without entering credentials again.
   */
  endSessionLocally(): void {
    this.clearLocalSession();
    this.router.navigate(['/']);
  }

  private clearLocalSession(): void {
    this.tokens.clear();
    this.currentUser.set(null);
    this.setDeptAdminOtpVerified(false);
    this.storage.removeItem(this.STORAGE_KEY);
    this.storage.removeSessionItem(this.OTR_PROMPT_DISMISSED_KEY);
    this.storage.removeItem(this.USER_DETAILS_KEY);
    this.userDetails.set(null);
    this.storage.removeItem(this.SESSION_ROLES_KEY);
    this.sessionRoles.set({ roles: [], activeRoleId: null });
    this.tableAccess.clear();
    this.profile.set(null);
  }

  getRoleConfig(role: UserRole): RoleConfig {
    if (role === 'aspirant') return ASPIRANT_ROLE_CONFIG;
    return USER_ROLES.find(r => r.role === role) || USER_ROLES[0];
  }


}
