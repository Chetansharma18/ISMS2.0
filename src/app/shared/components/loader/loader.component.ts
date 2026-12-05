import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpContextToken } from '@angular/common/http';

export type LoaderVariant =
  | 'signature-flow'
  | 'infinity-flow'
  | 'morphing-blocks'
  | 'soft-pulse'
  | 'linear-flow'
  | 'minimal-orbit';

export type LoaderScope =
  | 'fullscreen'
  | 'page'
  | 'section'
  | 'table'
  | 'modal'
  | 'inline';

export type LoaderBackdrop = 'solid' | 'soft' | 'transparent';

export type LegacyLoaderVariant = 'fullscreen' | 'content' | 'compact' | 'inline';

export type LoadingActivity =
  | 'startup'
  | 'refresh'
  | 'direct-access'
  | 'role-switch'
  | 'session-initialization'
  | 'login-initialization'
  | 'navigation'
  | 'dashboard'
  | 'detail-page'
  | 'report'
  | 'fetch-records'
  | 'search'
  | 'filter'
  | 'pagination'
  | 'sorting'
  | 'dropdown'
  | 'form-submit'
  | 'approval'
  | 'rejection'
  | 'eoi-submit'
  | 'esign'
  | 'sanction-order'
  | 'empanelment-order'
  | 'file-upload'
  | 'file-download'
  | 'excel-import'
  | 'excel-export'
  | 'pdf-generation'
  | 'save'
  | 'update'
  | 'login'
  | 'logout'
  | 'otp'
  | 'status-toggle'
  | 'modal-fetch'
  | 'background'
  | 'notification-polling'
  | 'silent-token-refresh';

export interface LoaderConfig {
  variant: LoaderVariant;
  scope: LoaderScope;
  backdrop: LoaderBackdrop;
  showMessage: boolean;
  message?: string;
  delayMs?: number;
}

export interface LoadingOperation {
  id: string;
  activity: LoadingActivity;
  targetId?: string;
  config: LoaderConfig;
  progress?: number;
}

const startupConfig: LoaderConfig = {
  variant: 'signature-flow',
  scope: 'fullscreen',
  backdrop: 'solid',
  showMessage: false,
  delayMs: 0
};

const navigationConfig: LoaderConfig = {
  variant: 'morphing-blocks',
  scope: 'page',
  backdrop: 'transparent',
  showMessage: false,
  delayMs: 150
};

const dataFetchConfig: LoaderConfig = {
  variant: 'soft-pulse',
  scope: 'table',
  backdrop: 'transparent',
  showMessage: false,
  delayMs: 150
};

const processingConfig: LoaderConfig = {
  variant: 'infinity-flow',
  scope: 'section',
  backdrop: 'soft',
  showMessage: true,
  delayMs: 150
};

const fileOperationConfig: LoaderConfig = {
  variant: 'linear-flow',
  scope: 'section',
  backdrop: 'transparent',
  showMessage: true,
  delayMs: 150
};

const inlineActionConfig: LoaderConfig = {
  variant: 'minimal-orbit',
  scope: 'inline',
  backdrop: 'transparent',
  showMessage: false,
  delayMs: 0
};

export const LOADER_CONFIG: Record<LoadingActivity, LoaderConfig | null> = {
  startup: startupConfig,
  refresh: startupConfig,
  'direct-access': startupConfig,

  'role-switch': {
    ...startupConfig,
    showMessage: true
  },

  'session-initialization': {
    ...startupConfig,
    showMessage: true,
    message: 'Verifying session...'
  },

  'login-initialization': {
    ...startupConfig,
    showMessage: true,
    message: 'Signing in...'
  },

  logout: {
    ...startupConfig,
    showMessage: true,
    message: 'Signing out...'
  },

  navigation: navigationConfig,
  dashboard: navigationConfig,
  'detail-page': navigationConfig,
  report: navigationConfig,

  'fetch-records': dataFetchConfig,
  search: dataFetchConfig,
  filter: dataFetchConfig,
  sorting: dataFetchConfig,
  pagination: dataFetchConfig,
  dropdown: { ...dataFetchConfig, scope: 'section' },

  'form-submit': { ...processingConfig, message: 'Submitting application...' },
  'eoi-submit': { ...processingConfig, message: 'Submitting application...' },
  approval: { ...processingConfig, scope: 'modal', message: 'Processing approval...' },
  rejection: { ...processingConfig, scope: 'modal', message: 'Processing rejection...' },
  esign: { ...processingConfig, scope: 'modal', message: 'Processing digital signature...' },
  'sanction-order': { ...processingConfig, message: 'Processing sanction order...' },
  'empanelment-order': { ...processingConfig, message: 'Processing empanelment order...' },

  'excel-import': { ...fileOperationConfig, message: 'Processing Excel file...' },
  'excel-export': { ...fileOperationConfig, message: 'Preparing Excel file...' },
  'file-upload': { ...fileOperationConfig, message: 'Uploading document...' },
  'file-download': { ...fileOperationConfig, message: 'Preparing document...' },
  'pdf-generation': { ...fileOperationConfig, message: 'Generating document...' },

  save: inlineActionConfig,
  update: inlineActionConfig,
  login: inlineActionConfig,
  otp: inlineActionConfig,
  'status-toggle': inlineActionConfig,
  'modal-fetch': { ...inlineActionConfig, scope: 'modal' },

  background: null,
  'notification-polling': null,
  'silent-token-refresh': null
};

export const LOADING_ACTIVITY = new HttpContextToken<LoadingActivity>(() => 'background');
export const LOADING_TARGET = new HttpContextToken<string | undefined>(() => undefined);

@Component({
  selector: 'app-loader',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  host: {
    '[class.loader-inverse]': 'isInverse()'
  },
  template: `
    <div
      [ngClass]="[
        resolvedScope() === 'fullscreen' ? 'app-loading-overlay' : 'app-loader',
        resolvedScope() === 'fullscreen' && resolvedBackdrop() === 'solid' ? 'app-loading-overlay--solid' : '',
        resolvedScope() !== 'fullscreen' ? 'app-loader--' + resolvedScope() : '',
        resolvedScope() !== 'fullscreen' && resolvedBackdrop() === 'soft' ? 'app-loader--soft' : '',
        'app-loader--' + resolvedVariant()
      ]"
      [attr.role]="resolvedVariant() === 'linear-flow' && progress() != null ? 'progressbar' : 'status'"
      [attr.aria-valuenow]="resolvedVariant() === 'linear-flow' && progress() != null ? clampedProgress() : null"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-live="polite"
      [attr.aria-label]="resolvedMessage() || text() || 'Loading'"
    >
      <div [class.app-loading-content]="resolvedScope() !== 'inline'">
        @switch (resolvedVariant()) {
          @case ('signature-flow') {
            <div class="signature-flow" aria-hidden="true">
              @for (i of nineItems; track i) {
                <span [style.--i]="i"></span>
              }
            </div>
          }
          @case ('infinity-flow') {
            <svg class="infinity-flow" viewBox="0 0 120 70" fill="none" aria-hidden="true">
              <path
                class="infinity-track"
                pathLength="244"
                d="M60 35 C42 8 12 8 12 35 S42 62 60 35 108 8 108 35 78 62 60 35Z"
              />
              <path
                class="infinity-ribbon"
                pathLength="244"
                d="M60 35 C42 8 12 8 12 35 S42 62 60 35 108 8 108 35 78 62 60 35Z"
              />
            </svg>
          }
          @case ('morphing-blocks') {
            <div class="morphing-blocks" aria-hidden="true">
              @for (i of nineItems; track i) {
                <span [style.--i]="i"></span>
              }
            </div>
          }
          @case ('soft-pulse') {
            <div class="soft-pulse" aria-hidden="true">
              @for (i of fiveItems; track i) {
                <span [style.--i]="i"></span>
              }
            </div>
          }
          @case ('linear-flow') {
            <div class="linear-flow" [class.is-determinate]="progress() != null" aria-hidden="true">
              <span [style.width.%]="clampedProgress()"></span>
            </div>
          }
          @default {
            <span class="minimal-orbit" aria-hidden="true"></span>
          }
        }

        @if (resolvedScope() !== 'inline' && resolvedShowMessage() && resolvedMessage()) {
          <p class="app-loading-message">{{ resolvedMessage() }}</p>
        } @else if (resolvedScope() !== 'inline') {
          <span class="visually-hidden">{{ text() || 'Loading' }}</span>
        }
      </div>
    </div>
  `,
  styles: [`
    :host {
      --loader-primary: var(--color-primary, #7C0E44);
      --loader-secondary: var(--color-secondary, #AA5E7A);
      --loader-muted: var(--color-muted-rose, #D49A9A);
      --loader-peach: var(--color-light-peach, #F2DACE);
      --loader-track: var(--color-surface-rose, #F6E7EA);
      --loader-overlay: rgba(255, 255, 255, 0.88);
      display: contents;
    }

    :host(.loader-inverse) {
      --loader-primary: #FFFFFF;
      --loader-secondary: #F2DACE;
      --loader-muted: #F6E7EA;
      --loader-track: rgba(255, 255, 255, 0.25);
    }

    /* Full-screen blocking overlay (no blur, no dark grey) */
    .app-loading-overlay {
      position: fixed;
      inset: 0;
      display: grid;
      place-items: center;
      width: 100%;
      min-height: 100%;
      box-sizing: border-box;
      background: var(--loader-overlay);
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      z-index: var(--z-index-loader, 10000);
    }

    .app-loading-overlay--solid {
      background: #FFFFFF;
    }

    .app-loading-content {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      max-width: min(420px, 90vw);
      padding: 20px;
      text-align: center;
      box-sizing: border-box;
    }

    .app-loading-message {
      margin: 16px 0 0;
      color: var(--loader-primary);
      font-family: inherit;
      font-size: 15px;
      font-weight: 600;
      line-height: 1.5;
      letter-spacing: 0.1px;
      text-align: center;
      overflow-wrap: anywhere;
      text-shadow: none;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }

    .app-loader {
      display: grid;
      place-items: center;
      box-sizing: border-box;
      min-width: 0;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }

    .app-loader--soft {
      background: var(--loader-overlay);
    }

    .app-loader--page {
      width: 100%;
      min-height: 180px;
    }

    .app-loader--section {
      width: 100%;
      min-height: 80px;
    }

    .app-loader--table {
      width: 100%;
      min-height: 64px;
    }

    .app-loader--modal {
      width: 100%;
      min-height: 70px;
    }

    .app-loader--inline {
      display: inline-grid;
      width: auto;
      min-height: 0;
      vertical-align: middle;
    }

    /* Variant 1 — Signature Flow */
    .signature-flow {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 65px;
      gap: 5px;
      flex-shrink: 0;
    }

    .signature-flow span {
      display: block;
      width: 5px;
      height: 34px;
      background: var(--loader-primary);
      border-radius: 10px;
      transform-origin: center;
      animation: ismsSignatureFlow 1.6s cubic-bezier(0.45, 0, 0.55, 1) infinite;
      animation-delay: calc(var(--i) * -0.14s);
    }

    .signature-flow span:nth-child(1),
    .signature-flow span:nth-child(8) {
      background: var(--loader-muted);
    }

    .signature-flow span:nth-child(2),
    .signature-flow span:nth-child(7) {
      background: var(--loader-secondary);
    }

    .signature-flow span:nth-child(9) {
      background: var(--loader-peach);
    }

    @keyframes ismsSignatureFlow {
      0%, 100% { transform: scaleY(0.28); }
      45% { transform: scaleY(1.55); }
    }

    /* Variant 2 — Infinity Flow */
    .infinity-flow {
      width: 100px;
      height: 55px;
    }

    .infinity-track {
      stroke: var(--loader-track);
      stroke-width: 5.5;
    }

    .infinity-ribbon {
      stroke: var(--loader-primary);
      stroke-width: 5.5;
      stroke-linecap: round;
      stroke-dasharray: 64 180;
      animation: infinityFlow 1.9s linear infinite;
    }

    @keyframes infinityFlow {
      to { stroke-dashoffset: -244; }
    }

    /* Variant 3 — Morphing Blocks */
    .morphing-blocks {
      display: grid;
      grid-template-columns: repeat(3, 12px);
      gap: 5px;
    }

    .morphing-blocks span {
      width: 12px;
      height: 12px;
      border-radius: 4px;
      background: var(--loader-primary);
      animation: morphingBlocks 1.6s ease-in-out infinite;
      animation-delay: calc(var(--i) * -0.12s);
    }

    .morphing-blocks span:nth-child(3n + 1) {
      background: var(--loader-muted);
    }

    .morphing-blocks span:nth-child(3n + 2) {
      background: var(--loader-secondary);
    }

    @keyframes morphingBlocks {
      0%, 100% {
        transform: scale(0.65);
        opacity: 0.35;
      }
      50% {
        transform: scale(1);
        opacity: 1;
      }
    }

    /* Variant 4 — Soft Pulse */
    .soft-pulse {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .soft-pulse span {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--loader-primary);
      animation: softPulse 1.4s ease-in-out infinite;
      animation-delay: calc(var(--i) * -0.15s);
    }

    .soft-pulse span:nth-child(2),
    .soft-pulse span:nth-child(4) {
      background: var(--loader-secondary);
    }

    .soft-pulse span:nth-child(3) {
      background: var(--loader-muted);
    }

    @keyframes softPulse {
      0%, 100% {
        transform: scale(0.7);
        opacity: 0.4;
      }
      50% {
        transform: scale(1.3);
        opacity: 1;
      }
    }

    /* Variant 5 — Linear Flow */
    .linear-flow {
      width: min(150px, 100%);
      height: 3px;
      overflow: hidden;
      border-radius: 8px;
      background: var(--loader-track);
    }

    .linear-flow span {
      display: block;
      width: 40%;
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(
        90deg,
        var(--loader-peach),
        var(--loader-secondary),
        var(--loader-primary)
      );
      animation: linearFlow 1.5s ease-in-out infinite;
    }

    @keyframes linearFlow {
      0% { transform: translateX(-110%); }
      100% { transform: translateX(260%); }
    }

    .linear-flow.is-determinate span {
      animation: none;
      transform: none;
      transition: width 150ms linear;
    }

    /* Variant 6 — Minimal Orbit */
    .minimal-orbit {
      width: 18px;
      height: 18px;
      box-sizing: border-box;
      border: 2px solid var(--loader-track);
      border-top-color: var(--loader-primary);
      border-right-color: var(--loader-secondary);
      border-radius: 50%;
      animation: minimalOrbit 1.2s linear infinite;
    }

    .app-loader--modal .minimal-orbit {
      width: 30px;
      height: 30px;
      border-width: 3px;
    }

    @keyframes minimalOrbit {
      to { transform: rotate(360deg); }
    }

    @media (max-width: 480px) {
      .signature-flow {
        gap: 4px;
        height: 55px;
      }

      .signature-flow span {
        width: 4px;
        height: 28px;
      }

      .app-loading-message {
        font-size: 13px;
        margin-top: 12px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .app-loading-overlay *,
      .app-loader * {
        animation: none !important;
        transition: none !important;
      }

      .signature-flow span {
        transform: scaleY(0.75);
      }
    }
  `]
})
export class LoaderComponent {
  readonly activity = input<LoadingActivity | null>(null);
  readonly variant = input<LoaderVariant | LegacyLoaderVariant | null>(null);
  readonly scope = input<LoaderScope | null>(null);
  readonly backdrop = input<LoaderBackdrop | null>(null);
  readonly showMessage = input<boolean | null>(null);
  readonly message = input<string | null>(null);
  readonly progress = input<number | null>(null);
  readonly inverse = input<boolean>(false);

  // Backwards-compatible inputs
  readonly text = input<string>('');
  readonly textClass = input<string>('');
  readonly subtext = input<string>('');
  readonly url = input<string>('');
  readonly size = input<'sm' | 'md' | 'lg' | 'xl'>('md');
  readonly color = input<string>('#7C0E44');
  readonly centered = input<boolean>(true);

  protected readonly nineItems = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly fiveItems = [0, 1, 2, 3, 4];

  protected readonly isInverse = computed(
    () => this.inverse() || this.color() === '#FFFFFF' || this.color().toLowerCase() === 'white'
  );

  protected readonly resolvedVariant = computed<LoaderVariant>(() => {
    const v = this.variant();
    if (v) {
      if (v === 'fullscreen') return 'signature-flow';
      if (v === 'content') return 'morphing-blocks';
      if (v === 'compact') return 'soft-pulse';
      if (v === 'inline') return 'minimal-orbit';
      return v;
    }
    const act = this.activity();
    if (act) return LOADER_CONFIG[act]?.variant ?? 'minimal-orbit';
    return 'morphing-blocks';
  });

  protected readonly resolvedScope = computed<LoaderScope>(() => {
    const s = this.scope();
    if (s) return s;
    const v = this.variant();
    if (v === 'fullscreen') return 'fullscreen';
    if (v === 'content') return 'page';
    if (v === 'compact') return 'table';
    if (v === 'inline') return 'inline';
    const act = this.activity();
    if (act) return LOADER_CONFIG[act]?.scope ?? 'section';
    return this.centered() ? 'page' : 'section';
  });

  protected readonly resolvedBackdrop = computed<LoaderBackdrop>(() => {
    const b = this.backdrop();
    if (b) return b;
    const act = this.activity();
    if (act) return LOADER_CONFIG[act]?.backdrop ?? 'transparent';
    return this.resolvedScope() === 'fullscreen' ? 'solid' : 'transparent';
  });

  protected readonly resolvedShowMessage = computed<boolean>(() => {
    const sm = this.showMessage();
    if (sm != null) return sm;
    const act = this.activity();
    if (act) return LOADER_CONFIG[act]?.showMessage ?? false;
    return false;
  });

  protected readonly resolvedMessage = computed<string>(() => {
    const m = this.message();
    if (m) return m;
    const act = this.activity();
    return (act ? LOADER_CONFIG[act]?.message : undefined) ?? this.text() ?? '';
  });

  protected readonly clampedProgress = computed(() => {
    const p = this.progress();
    if (p == null) return undefined;
    return Math.max(0, Math.min(100, p));
  });
}
