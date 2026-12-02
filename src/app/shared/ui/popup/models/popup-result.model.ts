export type PopupDismissReason =
  | 'primary'
  | 'secondary'
  | 'close'
  | 'backdrop'
  | 'escape'
  | 'custom';

export interface PopupResult<TResult = unknown> {
  action: PopupDismissReason;
  data?: TResult;
}

