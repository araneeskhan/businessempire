export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastPayload {
  variant: ToastVariant;
  title: string;
  subtitle?: string;
  amount?: number;
  /** Milliseconds before dismiss; 0 keeps the toast visible. */
  dismissAfter?: number;
}

let handler: ((payload: ToastPayload) => void) | null = null;

export function registerToastHandler(next: (payload: ToastPayload) => void) {
  handler = next;
  return () => {
    if (handler === next) handler = null;
  };
}

export function showToastImperative(payload: ToastPayload) {
  handler?.(payload);
}
