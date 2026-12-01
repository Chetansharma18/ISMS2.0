import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, DOCUMENT } from '@angular/common';
import {
  Router,
  RouterOutlet,
  NavigationStart,
  NavigationEnd,
  NavigationCancel,
  NavigationError,
  NavigationSkipped
} from '@angular/router';
import { fromEvent } from 'rxjs';
import { filter } from 'rxjs/operators';
import { HeaderComponent } from './core/layout/header/header.component';
import { SidebarComponent } from './core/layout/sidebar/sidebar.component';
import { AuthService } from './core/auth/auth.service';
import { SsoRedirectModalComponent } from './core/auth/components/sso-redirect-modal/sso-redirect-modal.component';
import { SsoLoginStepsModalComponent } from './core/auth/components/sso-login-steps-modal/sso-login-steps-modal.component';
import { SsoLoginFlowService } from './core/auth/sso-login-flow.service';
import { TableAccessService } from './core/permissions/table-access.service';
import { LoadingService } from './core/http/loading.service';
import { ToastOutletComponent } from './shared/components/toast-outlet/toast-outlet.component';
import { ButtonComponent } from './shared/components/button/button.component';
import { IconComponent } from './shared/components/icon/icon.component';
import { BackdropComponent } from './shared/components/backdrop/backdrop.component';
import { ActionModalComponent } from './shared/components/action-modal/action-modal.component';
import { LoaderComponent } from './shared/components/loader/loader.component';
import { AppPopupHostComponent } from './shared/ui/popup/components/app-popup-host.component';
import { ConnectivityService } from './core/services/connectivity.service';
import { ModalService } from './shared/services/modal.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    HeaderComponent,
    SidebarComponent,
    SsoRedirectModalComponent,
    SsoLoginStepsModalComponent,
    ToastOutletComponent,
    ButtonComponent,
    IconComponent,
    BackdropComponent,
    ActionModalComponent,
    LoaderComponent,
    AppPopupHostComponent
  ],
  template: `
    <div class="h-screen overflow-hidden flex flex-col text-slate-900 antialiased relative" style="background-color: #FFFFFF;">
      <!-- Global Universal Full-Screen Loader -->
      @if (loadingService.isFullScreenLoading()) {
        <app-loader mode="fullscreen" [text]="loadingService.fullScreenMessage()" />
      }

      <!-- Global toast notifications (NotificationService) -->
      <app-toast-outlet></app-toast-outlet>

      <!-- Theme-Based Blurred SSO Redirection Popup -->
      @if (authService.isRedirecting()) {
        <app-sso-redirect-modal></app-sso-redirect-modal>
      }

      <!-- Sign-in steps after the return from RajSSO (role choice, OTP / PIN); renders nothing when idle -->
      <app-sso-login-steps-modal />

      <!-- Main Portal Header (Always visible across all pages except standalone pages) -->
      @if (showHeader()) {
        <app-header
          [isSticky]="true"
          class="shrink-0 sticky top-0"
          [class.z-40]="!modalService.hasOpenModal()"
          [class.z-0]="modalService.hasOpenModal()"
          (loginClicked)="onLoginClick()"
          (toggleMobileMenu)="toggleMobileSidebar()"
        ></app-header>
      }

      <!-- Main Content Area: Flex layout with Fixed Sidebar when logged in -->
      @if (showSidebar()) {
        <div class="flex-1 flex w-full overflow-hidden relative">
          <!-- Desktop Sidebar: Visible on md screens and larger -->
          <app-sidebar class="hidden md:block h-full shrink-0"></app-sidebar>

          <!-- Mobile Sidebar Overlay Drawer: Visible on small screens when open -->
          @if (isMobileSidebarOpen()) {
            <!-- Backdrop -->
            <app-backdrop z="z-50" class="md:hidden" (click)="closeMobileSidebar()" />

            <!-- Drawer Slider Panel -->
            <div
              class="fixed top-0 bottom-0 left-0 z-50 md:hidden flex flex-col bg-white shadow-2xl transition-transform duration-300 w-65 max-w-[85vw]"
              role="dialog"
              aria-label="Mobile Navigation Menu"
            >
              <!-- Drawer Header -->
              <div class="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 bg-slate-50">
                <span class="text-xs font-bold text-navy uppercase tracking-wider">Navigation Menu</span>
                <button
                  appButton
                  variant="ghost"
                  size="sm"
                  iconOnly
                  type="button"
                  (click)="closeMobileSidebar()"
                  aria-label="Close menu"
                >
                  <app-icon name="close" size="lg" />
                </button>
              </div>

              <!-- Drawer Navigation Content -->
              <div class="flex-1 overflow-y-auto">
                <app-sidebar class="w-full h-full block" (linkClicked)="closeMobileSidebar()"></app-sidebar>
              </div>
            </div>
          }

          <main class="main-workspace flex-1 min-w-0 overflow-y-auto flex flex-col relative" style="background-color: #FFFFFF;">
            <div
              class="absolute inset-0 z-30 flex items-center justify-center bg-white/90 isms-loader-fade"
              [class.opacity-0]="!loadingService.isPageLoading()"
              [class.invisible]="!loadingService.isPageLoading()"
              [class.pointer-events-none]="!loadingService.isPageLoading()"
              [attr.aria-hidden]="!loadingService.isPageLoading()"
            >
              <app-loader mode="page" [text]="loadingService.pageMessage()" />
            </div>
            <div class="workspace-content flex-1 flex flex-col min-w-0 min-h-full">
              <router-outlet></router-outlet>
            </div>
          </main>
        </div>
      } @else {
        <main 
          class="flex-1 min-w-0 overflow-y-auto overflow-x-hidden flex flex-col relative" 
          [style.background-color]="isLandingRoute() && !authService.currentUser() ? '#070e18' : '#FFFFFF'"
        >
          <div
            class="absolute inset-0 z-30 flex items-center justify-center bg-white/90 isms-loader-fade"
            [class.opacity-0]="!loadingService.isPageLoading()"
            [class.invisible]="!loadingService.isPageLoading()"
            [class.pointer-events-none]="!loadingService.isPageLoading()"
            [attr.aria-hidden]="!loadingService.isPageLoading()"
          >
            <app-loader mode="page" [text]="loadingService.pageMessage()" />
          </div>
          <div class="w-full flex-1 flex flex-col bg-white">
            <router-outlet></router-outlet>
          </div>
        </main>
      }

      <!-- Global Offline Alert Modal (Centrally blocks the entire application) -->
      <app-action-modal
        [isOpen]="!connectivityService.isOnline()"
        title="No Internet Connection"
        description="Please enable your internet connection and try again."
        [showCloseButton]="false"
        [closeOnBackdrop]="false"
        maxWidthClass="max-w-md"
        primaryLabel=""
        secondaryLabel=""
      ></app-action-modal>

      <!-- Centralized Enterprise Popup Host -->
      <app-popup-host />
    </div>
  `
})
export class AppComponent {
  authService = inject(AuthService);
  connectivityService = inject(ConnectivityService);
  loadingService = inject(LoadingService);
  modalService = inject(ModalService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private navLoaderId: string | null = null;

  private getInitialRoute(): { isLanding: boolean; isSso: boolean; isHelpSupport: boolean } {
    if (typeof window !== 'undefined' && window.location && window.location.pathname) {
      const cleanPath = window.location.pathname.split('?')[0].split('#')[0];
      const isLanding = cleanPath === '/' || cleanPath === '';
      const isSso = cleanPath.includes('/sso-login');
      const isHelpSupport = cleanPath === '/help-support' || cleanPath.startsWith('/help-support/');
      return { isLanding, isSso, isHelpSupport };
    }
    return { isLanding: false, isSso: false, isHelpSupport: false };
  }

  isLandingRoute = signal<boolean>(this.getInitialRoute().isLanding);
  isSsoRoute = signal<boolean>(this.getInitialRoute().isSso);
  isHelpSupportRoute = signal<boolean>(this.getInitialRoute().isHelpSupport);
  isMobileSidebarOpen = signal<boolean>(false);

  readonly showHeader = () => {
    return !this.isHelpSupportRoute();
  };

  readonly showSidebar = () => {
    return !!this.authService.currentUser() && !this.isLandingRoute() && !this.isSsoRoute() && !this.isHelpSupportRoute();
  };

  constructor() {
    // RajSSO sends the user back through the backend with ?verifylogin=...; finish the sign-in from here.
    const ssoReturn = inject(SsoLoginFlowService).handleReturn();

    // Already signed in (reload): show the tab's cached permissions straight away and fetch them again in the
    // background, so a permission granted (or removed) since shows up on the next reload. Returning to the tab
    // reloads them only when the cache is old; other changes arrive through permissionsSyncInterceptor (403).
    const tableAccess = inject(TableAccessService);
    if (!ssoReturn && this.authService.currentUser()) {
      tableAccess.refresh();
      // The user's roles too (GET /auth/me `availableRoles`): a role assigned since sign-in appears in
      // "Switch Role" after a page reload, without signing out.
      this.authService.loadProfile();
    }
    const doc = inject(DOCUMENT);
    fromEvent(doc, 'visibilitychange')
      .pipe(
        filter(() => doc.visibilityState === 'visible' && !!this.authService.currentUser()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => tableAccess.refreshIfStale());

    this.router.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(event => {
        if (event instanceof NavigationStart) {
          this.loadingService.stop(this.navLoaderId);
          this.navLoaderId = this.loadingService.start({
            scope: 'router',
            mode: 'page',
            messageKey: 'loadingPage',
            thresholdMs: 0
          });
          return;
        }

        if (
          event instanceof NavigationEnd ||
          event instanceof NavigationCancel ||
          event instanceof NavigationError ||
          event instanceof NavigationSkipped
        ) {
          this.loadingService.stop(this.navLoaderId);
          this.navLoaderId = null;
          this.loadingService.markAppReady();
        }

        if (event instanceof NavigationEnd) {
          const cleanUrl = event.urlAfterRedirects.split('?')[0].split('#')[0];
          const isLanding = cleanUrl === '/' || cleanUrl === '';
          const isSso = cleanUrl.includes('/sso-login');
          const isHelpSupport = cleanUrl === '/help-support' || cleanUrl.startsWith('/help-support/');

          this.isLandingRoute.set(isLanding);
          this.isSsoRoute.set(isSso);
          this.isHelpSupportRoute.set(isHelpSupport);
          this.isMobileSidebarOpen.set(false);

          // Reset scroll position on route change so new pages open at the top
          if (typeof document !== 'undefined') {
            const scrollMains = document.querySelectorAll('main');
            scrollMains.forEach(el => {
              el.scrollTop = 0;
            });
            window.scrollTo(0, 0);
          }
        }
      });
  }

  onLoginClick(): void {
    this.authService.triggerSsoRedirect();
  }

  toggleMobileSidebar(): void {
    this.isMobileSidebarOpen.update(v => !v);
  }

  closeMobileSidebar(): void {
    this.isMobileSidebarOpen.set(false);
  }
}
