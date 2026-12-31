import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, DOCUMENT } from '@angular/common';
import { Router, RouterOutlet, NavigationEnd } from '@angular/router';
import { fromEvent } from 'rxjs';
import { filter } from 'rxjs/operators';
import { HeaderComponent } from './core/layout/header/header.component';
import { SidebarComponent } from './core/layout/sidebar/sidebar.component';
import { AuthService } from './core/auth/auth.service';
import { SsoRedirectModalComponent } from './core/auth/components/sso-redirect-modal/sso-redirect-modal.component';
import { SsoLoginStepsModalComponent } from './core/auth/components/sso-login-steps-modal/sso-login-steps-modal.component';
import { SsoLoginFlowService } from './core/auth/sso-login-flow.service';
import { TableAccessService } from './core/permissions/table-access.service';
import { ToastOutletComponent } from './shared/components/toast-outlet/toast-outlet.component';
import { BackdropComponent } from './shared/components/backdrop/backdrop.component';
import { ActionModalComponent } from './shared/components/action-modal/action-modal.component';
import { AppPopupHostComponent } from './shared/ui/popup/components/app-popup-host.component';
import { DocumentUploadModalComponent } from './shared/components/document-upload-modal/document-upload-modal.component';
import { ConnectivityService } from './core/services/connectivity.service';
import { ChatbotWidgetComponent } from './core/layout/chatbot/chatbot-widget.component';
import { LoaderComponent } from './shared/components/loader/loader.component';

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
    BackdropComponent,
    ActionModalComponent,
    AppPopupHostComponent,
    DocumentUploadModalComponent,
    ChatbotWidgetComponent,
    LoaderComponent
  ],
  template: `
    <div class="h-screen overflow-hidden flex flex-col text-slate-900 antialiased relative" style="background-color: #FFFFFF;">
      <!-- Global toast notifications (NotificationService) -->
      <app-toast-outlet></app-toast-outlet>
      <!-- Global programmatic confirmation/alert popups (PopupService) -->
      <app-popup-host />
      <!-- Global document upload popup (name + file picker for all upload inputs) -->
      <app-document-upload-modal />
      <!-- Help chatbot (bottom right, every page) -->
      <app-chatbot-widget />

      <!-- Theme-Based Blurred SSO Redirection Popup -->
      @if (authService.isRedirecting()) {
        <app-sso-redirect-modal></app-sso-redirect-modal>
      }

      <!-- Sign-in steps after the return from RajSSO (role choice, OTP / PIN); renders nothing when idle -->
      <app-sso-login-steps-modal />

      <!-- Sign-in done: covers the landing page until the first portal screen has opened -->
      @if (authService.openingPortal()) {
        <app-loader activity="login-initialization" />
      } @else if (authService.signingOut()) {
        <!-- Logout: covers the old screen until the landing page has opened -->
        <app-loader activity="logout" />
      }

      <!-- Main Portal Header (Always visible across all pages except standalone pages) -->
      @if (showHeader()) {
        <app-header
          [isSticky]="true"
          class="shrink-0 sticky top-0 z-40"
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
              class="fixed top-0 bottom-0 left-0 z-50 md:hidden flex flex-col bg-[#520A2E] shadow-2xl transition-transform duration-300 w-64 max-w-[85vw]"
              role="dialog"
              aria-label="Mobile Navigation Menu"
            >
              <app-sidebar
                class="w-full h-full block"
                (linkClicked)="closeMobileSidebar()"
                (closeMobileNav)="closeMobileSidebar()"
              ></app-sidebar>
            </div>
          }

          <!-- pb-24: room below the last content (a table's Next button) so the help chat button (fixed bottom-right) never covers it -->
          <main class="main-workspace flex-1 min-w-0 overflow-y-auto flex flex-col pb-24 print:pb-0">
            <router-outlet></router-outlet>
          </main>
        </div>
      } @else {
        <main 
          class="flex-1 min-w-0 overflow-y-auto overflow-x-hidden flex flex-col relative" 
          [style.background-color]="isLandingRoute() && !authService.currentUser() ? '#070e18' : '#FFFFFF'"
        >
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
    </div>
  `
})
export class AppComponent {
  authService = inject(AuthService);
  connectivityService = inject(ConnectivityService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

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

  // Help & Support is a normal portal page: the header always, and the sidebar for a signed-in user.
  readonly showHeader = () => true;

  readonly showSidebar = () => {
    return !!this.authService.currentUser() && !this.isLandingRoute() && !this.isSsoRoute();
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
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event: NavigationEnd) => {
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
