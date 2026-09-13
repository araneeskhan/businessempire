import { haptics } from '../theme/haptics';
import { showToastImperative, type ToastPayload } from '../components/ui/Toast';
export function fireMoment(payload: ToastPayload) {
  haptics.heavy();
  showToastImperative(payload);
}
