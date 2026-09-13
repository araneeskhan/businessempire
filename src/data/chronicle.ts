import type { NotifTab, NotifFocus } from './notifications';
import type { GlyphName } from '../components/ui3d';
import type { MaterialName } from '../theme/skin';

export interface ChronicleEvent {
  id: string;
  timestamp: number;
  message: string;
  glyph: GlyphName;
  material: MaterialName;
  tab?: NotifTab;
  focus?: NotifFocus;
}
