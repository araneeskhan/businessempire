/**
 * SurfaceContext — every 3D surface publishes the material it painted, so its
 * descendants know what they are sitting on.
 *
 * This is what makes contrast structural instead of a review checklist. A
 * <Body> inside a `paper` Panel resolves to dark navy; the same <Body> inside a
 * `steel` Panel resolves to white. A `role="good"` value picks the bright green
 * on dark surfaces and the deep green on light ones. No screen has to think
 * about it, and no screen can get it wrong.
 *
 * Panels/Wells/Buttons wrap their children in a Provider. <T3D> is the consumer.
 */

import React, { createContext, useContext, useMemo } from 'react';
import { View } from 'react-native';
import {
  materials, resolveMaterial, inkFor,
  type Material, type MaterialName, type Tone,
} from '../../theme/skin';

/** Defaults to `steel` — i.e. the dark canvas, where most content lives. */
const SurfaceCtx = createContext<Material>(materials.steel);

export function useSurface(): Material {
  return useContext(SurfaceCtx);
}

/** The tone of the current surface. */
export function useTone(): Tone {
  return useContext(SurfaceCtx).tone;
}

/** The semantic ink palette that reads on the current surface. */
export function useInk() {
  return inkFor(useContext(SurfaceCtx).tone);
}

/** A quiet separator that follows the surface it sits on. */
export function Divider3D({ height = 26, horizontal = false }: { height?: number; horizontal?: boolean }) {
  const tone = useTone();
  return <View pointerEvents="none" style={{
    width: horizontal ? '100%' : 1.5,
    height: horizontal ? 1.5 : height,
    backgroundColor: tone === 'light' ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.14)',
  }} />;
}

export function SurfaceProvider({
  material,
  children,
}: {
  material: MaterialName | Material;
  children: React.ReactNode;
}) {
  const value = useMemo(() => resolveMaterial(material), [material]);
  return <SurfaceCtx.Provider value={value}>{children}</SurfaceCtx.Provider>;
}

export default SurfaceProvider;
