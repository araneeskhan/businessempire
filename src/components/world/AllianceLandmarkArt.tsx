import React, { memo } from 'react';
import { G, Path, Rect } from 'react-native-svg';

export const ALLIANCE_LANDMARK_NAMES = ['Founders Plaza', 'Unity Pavilion', 'Council Tower', 'Alliance Observatory'];
export const AllianceLandmarkArt = memo(function AllianceLandmarkArt({ level }: { level: number }) {
  return <G><Path d="M-45,15 L0,38 L45,15 L0,-8 Z" fill="#5E986E" stroke="#336551" strokeWidth={2} />
    <Path d="M-26,9 L0,23 L27,9 L0,-5 Z" fill="#CDD9DF" />
    <Path d="M-16,4 L-16,-29 L0,-38 L16,-29 L16,4 L0,13 Z" fill="#E1ECF0" stroke="#466A79" strokeWidth={2} />
    <Path d="M0,-38 L16,-29 L16,4 L0,13 Z" fill="#779FAB" />
    <Rect x={-11} y={-21} width={6} height={9} fill="#4194A9" /><Rect x={-11} y={-6} width={6} height={9} fill="#4194A9" />
    {level >= 2 && <Path d="M-20,-29 L0,-45 L20,-29 L0,-18 Z" fill="#D3AF4A" stroke="#8B7234" strokeWidth={2} />}
    {level >= 3 && <Path d="M-13,-39 Q0,-63 13,-39 L0,-31 Z" fill="#5BB4C2" stroke="#326572" strokeWidth={2} />}
    <Path d="M28,4 L28,-31 L44,-25 L28,-18" fill="#CB6676" stroke="#6D3C50" strokeWidth={2} />
  </G>;
});
