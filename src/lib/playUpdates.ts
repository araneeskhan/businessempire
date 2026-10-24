import type { PlayUpdateAdapter } from './playUpdateTypes';

// Web previews do not pretend that a Play-distributed update is available.
export const playUpdates: PlayUpdateAdapter | null = null;
