import { ChangeDetectionStrategy, Component, OnInit, OnDestroy, inject } from '@angular/core';
import { AuthService } from '../../auth.service';
import { LoaderComponent } from '../../../../shared/components/loader/loader.component';

@Component({
  selector: 'app-sso-redirect-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
<<<<<<< HEAD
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
=======
  imports: [CommonModule, LoaderComponent],
  host: {
    class: 'block'
  },
  template: `<app-loader mode="fullscreen" messageKey="signingIn" />`
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
})
export class SsoRedirectModalComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private timerRedirect: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.timerRedirect = setTimeout(() => {
      this.authService.proceedToSsoLogin();
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.timerRedirect) clearTimeout(this.timerRedirect);
  }
}
