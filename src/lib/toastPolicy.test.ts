import { admitToast, emptyToastHistory, DEDUPE_MS, QUIET_MS } from './toastPolicy';

describe('toast policy', () => {
  it('drops the same toast inside the dedupe window', () => {
    const h = emptyToastHistory();
    expect(admitToast({ variant: 'warning', title: 'Not enough cash' }, h, 0)).toBe(true);
    expect(admitToast({ variant: 'warning', title: 'Not enough cash' }, h, 1000)).toBe(false);
    expect(admitToast({ variant: 'warning', title: 'Not enough cash' }, h, DEDUPE_MS + 1)).toBe(true);
  });
  it('throttles routine confirmations but never warnings or payouts', () => {
    const h = emptyToastHistory();
    expect(admitToast({ variant: 'success', title: 'Saved' }, h, 0)).toBe(true);
    expect(admitToast({ variant: 'info', title: 'Message sent' }, h, 500)).toBe(false);
    expect(admitToast({ variant: 'error', title: 'Failed' }, h, 600)).toBe(true);
    expect(admitToast({ variant: 'success', title: 'Goal claimed', amount: 500 }, h, 700)).toBe(true);
    expect(admitToast({ variant: 'info', title: 'Message sent' }, h, QUIET_MS + 1)).toBe(true);
  });
});
