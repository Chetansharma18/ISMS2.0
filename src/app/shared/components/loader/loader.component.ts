import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpContextToken } from '@angular/common/http';
import { SkeletonComponent, SkeletonShape } from '../skeleton/skeleton.component';

/**
 * Activities that load content into a page or a section: they show a filler shaped like that content (a table's rows,
 * a record's label / value pairs, cards) instead of a spinner. Work in progress (submit, sign, upload, sign-in) keeps
 * its animated loader, because there is no content to imitate.
 */
const FILLER_BY_ACTIVITY: Partial<Record<LoadingActivity, SkeletonShape>> = {
  navigation: 'detail',
  dashboard: 'cards',
  'detail-page': 'detail',
  report: 'table',
  'fetch-records': 'table',
  search: 'table',
  filter: 'table',
  pagination: 'table',
  sorting: 'table',
  dropdown: 'list'
};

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
  imports: [CommonModule, SkeletonComponent],
  host: {
    '[class.loader-inverse]': 'isInverse()'
  },
  template: `
    @if (fillerShape(); as shape) {
      <!-- Content loading: a filler in the shape of what is coming instead of a spinner -->
      <app-skeleton [shape]="shape" [items]="items()" [sections]="sections()" [label]="resolvedMessage() || text() || 'Loading'" />
    } @else {
    <div
      [ngClass]="[
        resolvedScope() === 'fullscreen' ? 'app-loading-overlay' : 'app-loader',
        resolvedScope() === 'fullscreen' && resolvedBackdrop() === 'solid' ? 'app-loading-overlay--solid' : '',
        resolvedScope() === 'fullscreen' && resolvedBackdrop() === 'soft' ? 'app-loading-overlay--soft' : '',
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
    }
  `,
  styles: [':host { display: contents; }']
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
  /**
   * The filler's shape. By default it follows the activity (`detail-page` -> label / value pairs, `fetch-records` ->
   * table rows, ...) for page, section and table loaders; `false` keeps the animated loader.
   */
  readonly skeleton = input<SkeletonShape | false | null>(null);
  /** Filler rows / fields / cards (the shape's default when not set). */
  readonly items = input<number | null>(null);
  /** Detail filler: its section cards. */
  readonly sections = input(1);

  /** The filler to show, or null for the animated loader (sign-in, submit, upload, inline, modal ...). */
  protected readonly fillerShape = computed<SkeletonShape | null>(() => {
    const explicit = this.skeleton();
    if (explicit === false) return null;
    if (explicit) return explicit;
    const scope = this.resolvedScope();
    if (scope !== 'page' && scope !== 'section' && scope !== 'table') return null;
    const act = this.activity();
    if (act) return FILLER_BY_ACTIVITY[act] ?? null;
    // Legacy `variant="content"` (a page or record loading): label / value pairs.
    return this.variant() === 'content' ? 'detail' : null;
  });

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
