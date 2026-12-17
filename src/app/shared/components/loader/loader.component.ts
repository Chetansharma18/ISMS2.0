<<<<<<< HEAD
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
=======
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../icon/icon.component';
import { LanguageService } from '../../../core/services/language.service';
import { LoadingMessageKey } from '../../../core/translations/loading.translations';

export type LoaderMode = 'fullscreen' | 'page' | 'modal' | 'inline';

let nextGradId = 1;
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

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
<<<<<<< HEAD
    @if (fillerShape(); as shape) {
      <!-- Content loading: a filler in the shape of what is coming instead of a spinner -->
      <app-skeleton [shape]="shape" [items]="items()" [sections]="sections()" [label]="resolvedMessage() || text() || 'Loading'" />
    } @else {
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
=======
    <ng-template #signatureMotion>
      <!-- ui-guard-allow: raw-svg - Fluid Dual-Arc Ribbon signature motion loader -->
      <svg
        class="block shrink-0"
        [style.width.px]="svgSizePx()"
        [style.height.px]="svgSizePx()"
        viewBox="0 0 76 76"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient [attr.id]="outerGradId" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color: var(--color-primary);" />
            <stop offset="48%" style="stop-color: var(--color-secondary);" />
            <stop offset="80%" style="stop-color: var(--color-muted-rose);" />
            <stop offset="100%" style="stop-color: var(--color-light-peach);" />
          </linearGradient>
          @if (!isSimplified()) {
            <linearGradient [attr.id]="innerGradId" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" style="stop-color: var(--color-secondary);" />
              <stop offset="55%" style="stop-color: var(--color-muted-rose);" />
              <stop offset="100%" style="stop-color: var(--color-light-peach);" />
            </linearGradient>
          }
        </defs>

        <circle
          cx="38"
          cy="38"
          r="32"
          style="stroke: var(--color-surface-blush);"
          [attr.stroke-width]="isSimplified() ? 8 : 5"
        />
        <g class="isms-motion-outer-spin">
          <circle
            class="isms-motion-outer-arc"
            cx="38"
            cy="38"
            r="32"
            [attr.stroke]="'url(#' + outerGradId + ')'"
            [attr.stroke-width]="isSimplified() ? 8 : 5"
          />
        </g>

        @if (!isSimplified()) {
          <g class="isms-motion-inner-spin">
            <circle
              class="isms-motion-inner-arc"
              cx="38"
              cy="38"
              r="21"
              [attr.stroke]="'url(#' + innerGradId + ')'"
              stroke-width="2"
            />
          </g>
        }
      </svg>
    </ng-template>

    @if (mode() === 'fullscreen') {
      <div
        class="fixed inset-0 z-[120] flex items-center justify-center p-6 select-none font-sans isms-loader-fade"
        style="background-color: var(--color-background); color: var(--color-text-secondary);"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <div class="flex flex-col items-center text-center max-w-[360px] w-full">
          <ng-container *ngTemplateOutlet="signatureMotion" />

          <h1
            class="mt-[22px] mb-0 text-[30px] leading-[1.15] font-bold tracking-[-0.025em]"
            style="color: var(--color-primary);"
          >
            ISMS <span style="color: var(--color-secondary);">2.0</span>
          </h1>
          <p
            class="mt-1.5 mb-0 text-[12px] leading-[1.45] font-medium"
            style="color: var(--color-text-secondary);"
          >
            Integrated Scheme Management System
          </p>
          <p
            class="mt-[18px] mb-0 text-[12px] leading-[1.45] font-normal"
            style="color: var(--color-text-secondary);"
          >
            {{ resolvedText() }}
          </p>
        </div>
      </div>
    } @else if (mode() === 'inline') {
      <div
        class="inline-flex items-center gap-2 select-none font-sans"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <ng-container *ngTemplateOutlet="signatureMotion" />
        @if (resolvedText()) {
          <span class="text-[12px] font-medium" style="color: var(--color-text-secondary);">
            {{ resolvedText() }}
          </span>
        }
      </div>
    } @else {
      <div
        class="flex flex-col items-center justify-center gap-3 p-6 text-center font-sans select-none rounded-xl"
        [class.min-h-[180px]]="centered() && mode() === 'page'"
        [class.min-h-[120px]]="centered() && mode() === 'modal'"
        style="background-color: var(--color-background);"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <ng-container *ngTemplateOutlet="signatureMotion" />

        @if (resolvedText()) {
          <p class="text-[12px] leading-snug font-medium m-0" style="color: var(--color-text-secondary);">
            {{ resolvedText() }}
          </p>
        }

        @if (subtext()) {
          <p class="text-[12px] leading-relaxed m-0 max-w-xs" style="color: var(--color-text-muted);">
            {{ subtext() }}
          </p>
        }

        @if (url()) {
          <div
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11.5px] tabular-nums mt-0.5 max-w-full border"
            style="background-color: var(--color-surface-soft); border-color: var(--color-border); color: var(--color-text-primary);"
          >
            <app-icon name="lock" size="sm" [stroke]="2" class="text-navy" />
            <span class="font-medium break-all select-all">{{ url() }}</span>
          </div>
        }
      </div>
    }
  `
})
export class LoaderComponent {
  private readonly lang = inject(LanguageService);

  private readonly uid = nextGradId++;
  protected readonly outerGradId = `isms-outer-grad-${this.uid}`;
  protected readonly innerGradId = `isms-inner-grad-${this.uid}`;

  readonly mode = input<LoaderMode>('page');
  readonly text = input<string>('');
  readonly messageKey = input<LoadingMessageKey | null>(null);
  readonly subtext = input<string>('');
  readonly url = input<string>('');
  readonly size = input<'sm' | 'md' | 'lg' | 'xl'>('md');
  readonly centered = input<boolean>(true);

  protected readonly svgSizePx = computed(() => {
    switch (this.mode()) {
      case 'fullscreen':
        return 76;
      case 'modal':
        return 28;
      case 'inline':
        return 16;
      case 'page':
      default:
        return 36;
    }
  });

  /** Simplified single-arc clarity for 16px inline indicators. */
  protected readonly isSimplified = computed(() => this.mode() === 'inline');

  protected readonly resolvedText = computed(() => {
    const key = this.messageKey();
    if (key) return this.lang.getLoadingMessage(key);
    if (this.text()) return this.text();
    if (this.mode() === 'fullscreen') return this.lang.getLoadingMessage('loadingApplication');
    if (this.mode() === 'page' || this.mode() === 'modal') return this.lang.getLoadingMessage('loadingPage');
    return this.lang.getLoadingMessage('loadingRecords');
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  });
}
