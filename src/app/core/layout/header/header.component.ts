import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Input,
  Output,
  EventEmitter,
  inject,
  signal,
  computed
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService, AssignedRole, UserRole } from '../../auth/auth.service';
import { SsoLoginFlowService } from '../../auth/sso-login-flow.service';
import { humanizeRoleName } from '../../auth/sso-session.util';
import { TableAccessService } from '../../permissions/table-access.service';
import { PermissionService } from '../../permissions/permission.service';
import { ClickOutsideDirective } from '../../../shared/directives/click-outside.directive';
import { HeaderNotificationComponent } from './header-notification.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { ActionModalComponent } from '../../../shared/components/action-modal/action-modal.component';
import { ModalService } from '../../../shared/services/modal.service';

@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterModule,
    ClickOutsideDirective,
    HeaderNotificationComponent,
    ButtonComponent,
    IconComponent,
    ActionModalComponent
  ],
  host: {
    class: 'block w-full sticky top-0',
    '[class.z-40]': '!modalService.hasOpenModal()',
    '[class.z-0]': 'modalService.hasOpenModal()'
  },
  template: `
    <header
      class="public-header sticky top-0 select-none font-sans"
      [class.z-40]="!modalService.hasOpenModal()"
      [class.z-0]="modalService.hasOpenModal()"
      role="banner"
    >
      <!-- Main Institutional Branding Header -->
      <div class="institutional-header">
        <div class="public-header-container branding-inner">
          <div class="flex items-center gap-2 sm:gap-3 min-w-0">
            @if (currentUser() && !isLandingPage() && !isSsoPage()) {
              <button
                appButton
                variant="ghost"
                size="sm"
                iconOnly
                type="button"
                (click)="toggleMobileMenu.emit()"
                class="md:hidden -ml-1 shrink-0"
                aria-label="Toggle navigation menu"
                title="Open Navigation Menu"
              >
                <app-icon name="menu" size="lg" [stroke]="2" />
              </button>
            }

            <a [routerLink]="homeRoute()" class="institutional-brand no-underline cursor-pointer" aria-label="ISMS 2.0 Home">
              <div class="official-logos">
                <img
                  class="government-emblem"
                  src="/Rajasthan-Sarkar.png"
                  alt="Government of Rajasthan"
                />
                <img
                  class="rsldc-emblem"
                  src="/rsldc-logo.png"
                  alt="Rajasthan Skill and Livelihoods Development Corporation"
                  onerror="this.src='/Rajasthan-Sarkar.png'"
                />
              </div>

              <span class="institutional-divider" aria-hidden="true"></span>

              <div class="public-application-brand">
                <div class="department-name">
                  Rajasthan Skill &amp; Livelihoods Development Corporation
                </div>
                <div class="application-name">
                  ISMS <span>2.0</span>
                </div>
                <div class="application-subtitle">
                  Integrated Scheme Management System
                </div>
              </div>
            </a>
          </div>

          <div class="public-header-actions flex items-center gap-2 sm:gap-3 shrink-0">
            @if (currentUser() && !isSsoPage()) {
              @if (!isLandingPage()) {
                <app-header-notification></app-header-notification>
              } @else {
                <a
                  appButton
                  [routerLink]="homeRoute()"
                  size="sm"
                  aria-label="Open Portal"
                >
                  <span>Go to Portal</span>
                  <app-icon name="chevron-right" size="sm" [stroke]="2" />
                </a>
              }

              <div class="w-px h-5 sm:h-6 bg-[#E2E8F0] shrink-0"></div>

              <div class="relative z-[90]" id="user-menu-container" (appClickOutside)="closeDropdown()">
                <button
                  type="button"
                  id="user-menu-btn"
                  (click)="toggleDropdown()"
                  [attr.aria-expanded]="dropdownOpen()"
                  aria-haspopup="menu"
                  aria-label="User profile and role menu"
                  class="inline-flex h-10 sm:h-[42px] items-center gap-2 rounded-[8px] border border-[#E2E4E8] px-2 sm:px-2.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25"
                  [class.bg-[#F5F6F8]]="dropdownOpen()"
                  [class.bg-white]="!dropdownOpen()"
                  [class.hover:bg-[#F5F6F8]]="!dropdownOpen()"
                  [class.hover:border-[#D0D5DD]]="!dropdownOpen()"
                >
                  <!-- Avatar with existing brand accent -->
                  <div
                    class="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-semibold text-xs uppercase shrink-0 select-none text-white"
                    [ngClass]="avatarBgClass()"
                  >
                    {{ avatarChar() }}
                  </div>

                  <!-- Username and active role (compact on narrow mobile) -->
                  <div class="hidden sm:flex flex-col text-left leading-none max-w-44 truncate">
                    <span class="text-[13px] font-semibold text-[#20242C] truncate">
                      {{ displayName() }}
                    </span>
                    <span class="text-[11px] text-[#667085] font-normal truncate mt-0.5">
                      {{ userSubLabel() }}
                    </span>
                  </div>

                  <!-- Chevron -->
                  <app-icon
                    name="chevron-down"
                    size="xs"
                    class="text-[#667085] shrink-0 transition-transform duration-150"
                    [class.rotate-180]="dropdownOpen()"
                  />
                </button>

                <!-- Dropdown Menu -->
                @if (dropdownOpen()) {
                  <div
                    class="isms-modal-panel absolute right-0 top-full mt-2 w-[264px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-80px)] overflow-y-auto bg-white border border-[#E2E4E8] rounded-[12px] z-[90] font-sans"
                    style="box-shadow: 0 12px 32px -8px rgba(16, 24, 40, 0.14), 0 2px 6px -1px rgba(16, 24, 40, 0.05);"
                    role="menu"
                  >
                    <!-- 1. User Info Header -->
                    <div class="px-3.5 py-3 border-b border-[#EEF0F2] bg-white">
                      <div class="flex items-center gap-2.5">
                        <div
                          class="w-9 h-9 rounded-full flex items-center justify-center font-semibold text-sm uppercase shrink-0 text-white"
                          [ngClass]="avatarBgClass()"
                        >
                          {{ avatarChar() }}
                        </div>
                        <div class="min-w-0 flex-1">
                          <p class="text-[14px] font-semibold text-[#20242C] truncate leading-tight">{{ displayName() }}</p>
                          <p class="text-[12px] text-[#667085] truncate mt-0.5 font-normal">{{ userSubLabel() }}</p>
                        </div>
                      </div>
                    </div>

                    <!-- 2. Profile & Navigation Actions -->
                    <div class="p-1.5 space-y-0.5">
                      @if (isLandingPage()) {
                        <a
                          [routerLink]="homeRoute()"
                          (click)="closeDropdown()"
                          class="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 min-h-[44px] sm:min-h-[36px] text-[13.5px] font-medium text-[#344054] hover:bg-[#F5F6F8] hover:text-[#20242C] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25"
                          role="menuitem"
                        >
                          <app-icon name="forward" size="sm" class="text-[#667085] shrink-0" />
                          <span>Back to portal</span>
                        </a>
                      }

                      <a
                        routerLink="/profile"
                        (click)="closeDropdown()"
                        class="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 min-h-[44px] sm:min-h-[36px] text-[13.5px] font-medium text-[#344054] hover:bg-[#F5F6F8] hover:text-[#20242C] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25"
                        role="menuitem"
                      >
                        <app-icon name="user" size="sm" class="text-[#667085] shrink-0" />
                        <span>View profile</span>
                      </a>

                      <!-- 3. Switch Role Section -->
                      @if (canSwitchRole()) {
                        <div class="my-1 border-t border-[#EEF0F2]"></div>

                        <div class="px-2.5 pt-1.5 pb-1 text-[11.5px] font-medium text-[#667085]">
                          Switch role
                        </div>

                        @for (role of assignedRoles(); track role.id) {
                          @let active = isActiveRole(role.id);
                          <button
                            type="button"
                            role="menuitem"
                            (click)="onSelectRole(role.id)"
                            class="flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 min-h-[44px] sm:min-h-[36px] text-[13px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25"
                            [class.bg-[#F8EDF3]]="active"
                            [class.text-[#7B1049]]="active"
                            [class.font-medium]="active"
                            [class.bg-white]="!active"
                            [class.text-[#344054]]="!active"
                            [class.font-normal]="!active"
                            [class.hover:bg-[#F5F6F8]]="!active"
                            [class.hover:text-[#20242C]]="!active"
                            [attr.aria-current]="active ? 'true' : null"
                          >
                            <span class="truncate">{{ role.label }}</span>
                            @if (active) {
                              <app-icon name="check" size="xs" class="text-[#7B1049] shrink-0" />
                            }
                          </button>
                        }
                      }

                      @if (sessionSwitchRoles().length > 1) {
                        <div class="my-1 border-t border-[#EEF0F2]"></div>

                        <div class="px-2.5 pt-1.5 pb-1 text-[11.5px] font-medium text-[#667085]">
                          Switch role
                        </div>

                        @for (role of sessionSwitchRoles(); track role.id) {
                          @let active = role.id === activeSessionRoleId();
                          <button
                            type="button"
                            role="menuitem"
                            (click)="onSwitchSessionRole(role.id)"
                            class="flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 min-h-[44px] sm:min-h-[36px] text-[13px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25"
                            [class.bg-[#F8EDF3]]="active"
                            [class.text-[#7B1049]]="active"
                            [class.font-medium]="active"
                            [class.bg-white]="!active"
                            [class.text-[#344054]]="!active"
                            [class.font-normal]="!active"
                            [class.hover:bg-[#F5F6F8]]="!active"
                            [class.hover:text-[#20242C]]="!active"
                            [attr.aria-current]="active ? 'true' : null"
                          >
                            <span class="truncate">{{ roleLabel(role.name) }}</span>
                            @if (active) {
                              <app-icon name="check" size="xs" class="text-[#7B1049] shrink-0" />
                            }
                          </button>
                        }
                      }

                      <!-- 4. Back to SSO & Sign Out -->
                      <div class="my-1 border-t border-[#EEF0F2]"></div>

                      @if (canGoBackToSso()) {
                        <button
                          type="button"
                          (click)="onBackToSso()"
                          class="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 min-h-[44px] sm:min-h-[36px] text-[13.5px] font-medium text-[#344054] hover:bg-[#F5F6F8] hover:text-[#20242C] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25"
                          role="menuitem"
                        >
                          <app-icon name="external-link" size="sm" class="text-[#667085] shrink-0" />
                          <span>Back to SSO</span>
                        </button>
                      }

                      <button
                        type="button"
                        (click)="onLogout()"
                        class="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 min-h-[44px] sm:min-h-[36px] text-[13.5px] font-medium text-[#B42318] hover:bg-[#FEF3F2] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B42318]/25"
                        role="menuitem"
                      >
                        <app-icon name="logout" size="sm" class="text-[#B42318] shrink-0" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>
                }
              </div>
            } @else if (!isSsoPage()) {
              <button
                appButton
                type="button"
                id="public-portal-login-btn"
                [loading]="authService.isRedirecting()"
                [disabled]="authService.isRedirecting()"
                (click)="onLoginClick()"
                aria-label="Login with SSO"
              >
                <app-icon name="shield-check" size="lg" [stroke]="2" />
                <span>Login with SSO</span>
              </button>
            }
          </div>
        </div>
      </div>
    </header>

    <!-- Sign Out Confirmation Modal (outside <header> stacking context) -->
    <app-action-modal
      [isOpen]="showLogoutConfirmModal()"
      title="Sign out?"
      description="You will need to sign in again to access the ISMS 2.0 portal."
      [showCloseButton]="false"
      [closeOnBackdrop]="true"
      [showAccentBar]="false"
      primaryLabel="Sign out"
      primaryVariant="primary"
      secondaryLabel="Cancel"
      maxWidthClass="max-w-[400px]"
      (primaryAction)="confirmLogout()"
      (secondaryAction)="cancelLogout()"
      (close)="cancelLogout()"
    />
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }
  `]
})
export class HeaderComponent {
  private router = inject(Router);
  protected readonly authService = inject(AuthService);
  private permissions = inject(PermissionService);
  private destroyRef = inject(DestroyRef);
  protected readonly modalService = inject(ModalService);

  @Input() isSticky = true;
  @Input() currentLang: 'en' | 'hi' = 'en';

  @Output() languageChanged = new EventEmitter<'en' | 'hi'>();
  @Output() loginClicked = new EventEmitter<void>();
  @Output() toggleMobileMenu = new EventEmitter<void>();

  readonly selectedLanguage = signal<'en' | 'hi'>('en');
  readonly isLandingPage = signal<boolean>(true);
  readonly isSsoPage = signal<boolean>(false);
  readonly dropdownOpen = signal<boolean>(false);

  readonly currentUser = this.authService.currentUser;

  /** Roles granted to the signed-in user, and the one currently active */
  readonly assignedRoles = this.authService.assignedRoles;
  readonly canSwitchRole = this.authService.canSwitchRole;
  readonly activeRoleLabel = this.authService.activeRoleLabel;

  private readonly tableAccess = inject(TableAccessService);

  /**
   * Logo, "Go to Portal" and "Back to Portal": the first screen of the signed-in user's permitted menu (the same as
   * after sign-in; the profile when the role has no menu item), the portal home otherwise. No role has a fixed screen.
   */
  readonly homeRoute = computed(() => (this.currentUser() ? this.tableAccess.firstPermittedRoute() ?? '/profile' : '/'));

  readonly displayName = computed(() => {
    const u = this.currentUser();
    if (!u) return '';
    return u.label || u.ssoId || u.id;
  });

  /** Always the active role - never a designation or a person name */
  readonly userSubLabel = computed(() => {
    const u = this.currentUser();
    if (!u) return '';
    return this.activeRoleLabel() || u.subLabel || 'SSOID User';
  });

  isActiveRole(roleId: string): boolean {
    return this.permissions.hasRole(roleId as UserRole);
  }

  readonly avatarChar = computed(() => {
    const name = this.displayName();
    if (!name) return 'U';
    const clean = name.replace(/^(Dr\.|Sh\.|Smt\.|Er\.)\s*/i, '').trim();
    return clean ? clean.charAt(0).toUpperCase() : name.charAt(0).toUpperCase();
  });

  readonly avatarBgClass = computed(() => {
    if (this.permissions.hasRole(['dept_admin', 'super_admin'])) {
      return 'bg-navy text-white';
    }
    if (this.permissions.hasRole('new_user')) {
      return 'bg-amber-600 text-white';
    }
    return 'bg-primary text-white';
  });

  constructor() {
    const checkUrl = (url: string) => {
      const cleanUrl = url.split('?')[0].split('#')[0];
      this.isLandingPage.set(cleanUrl === '/' || cleanUrl === '');
      this.isSsoPage.set(cleanUrl.includes('/sso-login'));
    };

    checkUrl(this.router.url);

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event: NavigationEnd) => {
        checkUrl(event.urlAfterRedirects);
        // Close dropdown on navigation
        this.dropdownOpen.set(false);
      });
  }


  toggleDropdown(): void {
    this.dropdownOpen.update(v => !v);
  }

  closeDropdown(): void {
    this.dropdownOpen.set(false);
  }

  onLanguageChange(lang: 'en' | 'hi'): void {
    this.selectedLanguage.set(lang);
    this.languageChanged.emit(lang);
  }

  onLoginClick(): void {
    this.loginClicked.emit();
  }

  readonly showLogoutConfirmModal = signal<boolean>(false);

  onLogout(): void {
    this.dropdownOpen.set(false);
    this.showLogoutConfirmModal.set(true);
  }

  confirmLogout(): void {
    this.showLogoutConfirmModal.set(false);
    this.authService.logout();
  }

  cancelLogout(): void {
    this.showLogoutConfirmModal.set(false);
  }

  canGoBackToSso(): boolean {
    return this.authService.canGoBackToSso();
  }

  onBackToSso(): void {
    this.dropdownOpen.set(false);
    this.authService.backToSso();
  }

  onSelectRole(roleId: AssignedRole['id']): void {
    this.dropdownOpen.set(false);
    this.authService.switchActiveRole(roleId);
  }

  // ---- Real sign-in: switch the backend session to another role (may ask for 2FA) ----
  private readonly loginFlow = inject(SsoLoginFlowService);
  readonly sessionSwitchRoles = this.authService.switchableSessionRoles;
  readonly activeSessionRoleId = computed(() => this.authService.sessionRoles().activeRoleId);

  protected roleLabel(name: string): string {
    return humanizeRoleName(name);
  }

  onSwitchSessionRole(roleId: number): void {
    this.dropdownOpen.set(false);
    if (roleId === this.activeSessionRoleId()) return;
    this.loginFlow.switchRole(roleId);
  }
}
