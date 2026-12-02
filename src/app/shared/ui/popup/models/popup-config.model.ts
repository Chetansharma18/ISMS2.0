import type { TemplateRef, Type } from '@angular/core';

export type PopupSize = 'sm' | 'md' | 'lg' | 'xl' | 'expanded';

export type PopupMode =
  | 'create'
  | 'edit'
  | 'view'
  | 'confirm'
  | 'delete'
  | 'approve'
  | 'reject'
  | 'warning'
  | 'info'
  | 'success'
  | 'error'
  | 'upload'
  | 'verify'
  | 'assign'
  | 'document-preview'
  | 'custom';

export type PopupActionVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface PopupActionConfig {
  label: string;
  variant?: PopupActionVariant;
  disabled?: boolean;
  loading?: boolean;
  hidden?: boolean;
  handler?: () => void | boolean | Promise<void | boolean>;
}

export interface PopupConfig<TData = unknown> {
  id?: string;
  title: string;
  description?: string;
  badge?: string;
  mode?: PopupMode;
  size?: PopupSize;
  component?: Type<unknown>;
  template?: TemplateRef<unknown>;
  message?: string;
  data?: TData;
  primaryAction?: PopupActionConfig | null;
  secondaryAction?: PopupActionConfig | null;
  extraActions?: PopupActionConfig[];
  showClose?: boolean;
  closeOnEscape?: boolean;
  closeOnBackdrop?: boolean;
  protectUnsavedChanges?: boolean;
  isDirty?: () => boolean;
  initialFocusSelector?: string;
  ariaLabel?: string;
}

export interface PopupModeDefaults {
  secondaryLabel: string | null;
  primaryLabel: string;
  primaryVariant: PopupActionVariant;
  closeOnBackdrop: boolean;
}

export const POPUP_MODE_DEFAULTS: Record<PopupMode, PopupModeDefaults> = {
  create: { secondaryLabel: 'Cancel', primaryLabel: 'Save', primaryVariant: 'primary', closeOnBackdrop: false },
  edit: { secondaryLabel: 'Cancel', primaryLabel: 'Update', primaryVariant: 'primary', closeOnBackdrop: false },
  view: { secondaryLabel: null, primaryLabel: 'Close', primaryVariant: 'primary', closeOnBackdrop: true },
  confirm: { secondaryLabel: 'Cancel', primaryLabel: 'Confirm', primaryVariant: 'primary', closeOnBackdrop: false },
  delete: { secondaryLabel: 'Cancel', primaryLabel: 'Delete', primaryVariant: 'danger', closeOnBackdrop: false },
  approve: { secondaryLabel: 'Cancel', primaryLabel: 'Approve', primaryVariant: 'primary', closeOnBackdrop: false },
  reject: { secondaryLabel: 'Cancel', primaryLabel: 'Reject', primaryVariant: 'danger', closeOnBackdrop: false },
  warning: { secondaryLabel: 'Cancel', primaryLabel: 'Continue', primaryVariant: 'primary', closeOnBackdrop: false },
  info: { secondaryLabel: null, primaryLabel: 'OK', primaryVariant: 'primary', closeOnBackdrop: true },
  success: { secondaryLabel: null, primaryLabel: 'OK', primaryVariant: 'primary', closeOnBackdrop: true },
  error: { secondaryLabel: null, primaryLabel: 'Close', primaryVariant: 'primary', closeOnBackdrop: true },
  upload: { secondaryLabel: 'Cancel', primaryLabel: 'Upload', primaryVariant: 'primary', closeOnBackdrop: false },
  verify: { secondaryLabel: 'Cancel', primaryLabel: 'Verify', primaryVariant: 'primary', closeOnBackdrop: false },
  assign: { secondaryLabel: 'Cancel', primaryLabel: 'Assign', primaryVariant: 'primary', closeOnBackdrop: false },
  'document-preview': { secondaryLabel: null, primaryLabel: 'Close', primaryVariant: 'primary', closeOnBackdrop: true },
  custom: { secondaryLabel: 'Cancel', primaryLabel: 'Save', primaryVariant: 'primary', closeOnBackdrop: true }
};

export const POPUP_SIZE_CLASS: Record<PopupSize, string> = {
  sm: 'app-popup--sm',
  md: 'app-popup--md',
  lg: 'app-popup--lg',
  xl: 'app-popup--xl',
  expanded: 'app-popup--expanded'
};

export function normalizePopupSize(size?: string): PopupSize {
  switch (size) {
    case 'xs':
    case 'sm':
      return 'sm';
    case 'md':
      return 'md';
    case 'lg':
      return 'lg';
    case 'xl':
      return 'xl';
    case '2xl':
    case 'full':
    case 'expanded':
      return 'expanded';
    default:
      return 'md';
  }
}

