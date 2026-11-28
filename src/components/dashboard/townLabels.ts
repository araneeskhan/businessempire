import type { TownDestination } from '../../data/town';
import type { TownMarker } from '../town/townEngine';

/** Only place labels that fit in the visible scene; never pile them at its edges. */
export function visibleTownLabels(markers: readonly TownMarker[], width: number, height: number, top: number, bottom: number, priority?: TownDestination, labelWidths?: Partial<Record<TownDestination, number>>) {
  const placed: { destination: TownDestination; x: number; y: number; width: number; height: number }[] = [];
  const ordered = priority ? [...markers].sort((a,b)=>Number(b.destination===priority)-Number(a.destination===priority)) : markers;
  for (const marker of ordered) {
    const labelWidth = labelWidths?.[marker.destination] ?? 44;
    const isPriority = marker.destination === priority;
    const left = marker.x-labelWidth/2;
    const right = width-labelWidth-4;
    const nudge = !!labelWidths && left >= -4 && left <= right+8;
    const box = { destination: marker.destination,
      x: isPriority || nudge ? Math.max(4, Math.min(right,left)) : left,
      y: isPriority ? Math.max(top, Math.min(height-bottom-44, marker.y-22)) : marker.y-22, width: labelWidth, height: 44 };
    if (box.x < 4 || box.x + box.width > width-4 || box.y < top || box.y+box.height > height-bottom) continue;
    if (placed.some(other => box.x < other.x+other.width+4 && box.x+box.width+4 > other.x && box.y < other.y+other.height+4 && box.y+box.height+4 > other.y)) continue;
    placed.push(box);
  }
  return placed;
}
