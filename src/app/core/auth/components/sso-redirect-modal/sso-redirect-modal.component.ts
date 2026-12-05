import { ChangeDetectionStrategy, Component, OnInit, OnDestroy, inject } from '@angular/core';
import { AuthService } from '../../auth.service';
import { LoaderComponent } from '../../../../shared/components/loader/loader.component';

@Component({
  selector: 'app-sso-redirect-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoaderComponent],
  host: {
    class: 'block'
  },
  template: `
    <app-loader
      activity="login-initialization"
      message="Redirecting to SSO Login Screen..."
    />
  `
})
export class SsoRedirectModalComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private timerRedirect: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    // Smooth, clean transition directly to SSO login
    this.timerRedirect = setTimeout(() => {
      this.authService.proceedToSsoLogin();
    }, 1300);
  }

  ngOnDestroy(): void {
    if (this.timerRedirect) clearTimeout(this.timerRedirect);
  }
}
