import React, { memo } from 'react';
import { TroopPortrait } from '../ui3d';
import { type WorldUnit } from '../../data/world';
import { homeClassForWorld } from '../../data/rosterIdentity';
import { TROOP_BY_ID } from '../../data/troops';

/**
 * A World unit wears its home class's portrait and colour (data/rosterIdentity.ts),
 * so the World map and the Barracks show one cast. Before this, Armor and
 * Artillery had their own hand-drawn art, and Wardens passed the World id
 * 'warden' to a portrait that only knows 'guard' — every World Warden drew the
 * anonymous fallback bust.
 */
export const WorldUnitPortrait = memo(function WorldUnitPortrait({ unit, size = 48 }: { unit: WorldUnit; size?: number }) {
  const home = homeClassForWorld(unit);
  return <TroopPortrait troop={home} size={size} material={TROOP_BY_ID[home].material} />;
});
