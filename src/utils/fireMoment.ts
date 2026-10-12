import { haptics } from '../theme/haptics';
import { showToastImperative, type ToastPayload } from '../lib/toastDispatch';
export function fireMoment(payload: ToastPayload) {
  haptics.heavy();
  showToastImperative(payload);
}
