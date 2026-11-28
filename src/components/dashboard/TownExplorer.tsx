import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useGraphicsQuality } from '../../hooks/useGraphicsQuality';
import { directionProps } from '../../i18n/layoutDirection';
import { useSkinThemeName } from '../../theme/skinTheme';
import type { TownDestination } from '../../data/town';
import { TownScene } from '../town/TownScene';
import type { TownSceneHandle } from '../town/townEngine';
import { SceneCameraTools } from '../districts/SceneCameraTools';
import { Btn3D, Modal3D, T3D } from '../ui3d';

const ignoreMarkers = () => {};

export function TownExplorer({ onClose, onOpen }: {
  onClose: () => void; onOpen: (id: TownDestination) => void;
}) {
  const scene = useRef<TownSceneHandle>(null);
  const reduced = useReducedMotion(), graphics = useGraphicsQuality(), dark = useSkinThemeName() === 'dark';
  const {height} = useWindowDimensions();
  const [size, setSize] = useState({width:0,height:0});
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);
  return <Modal3D visible title="Explore town" onClose={onClose} maxWidth={700} bodyStyle={s.body}>
    <View {...directionProps('ltr',[s.stage,{height:Math.min(520,height * .55)}])} testID="town-scene"
      onLayout={({nativeEvent:{layout}}) => {
        const width = Math.round(layout.width), nextHeight = Math.round(layout.height);
        setSize(previous => previous.width === width && previous.height === nextHeight ? previous : {width,height:nextHeight});
      }}>
      {failed ? <View style={s.fallback}>
        <T3D localize variant="heading" stroke={0} color="#233F34">3D view unavailable</T3D>
        <Btn3D label="Retry" material="teal" onPress={() => setFailed(false)}/>
      </View> : <>
        {size.width > 0 && size.height > 0 && <TownScene ref={scene} {...size} dark={dark} reduced={reduced} graphics={graphics}
          onSelect={onOpen} onMarkers={ignoreMarkers} onFailure={fail}/>}
        <View style={s.camera} pointerEvents="box-none">
          <SceneCameraTools size={36} onReset={() => scene.current?.reset()} onZoom={n => scene.current?.zoom(n)}/>
        </View>
      </>}
    </View>
    {!failed && <T3D localize variant="caption" align="center" stroke={0} style={s.hint}>Tap a building to enter its district.</T3D>}
  </Modal3D>;
}

const s = StyleSheet.create({
  body:{padding:0},stage:{width:'100%',overflow:'hidden',backgroundColor:'#B6CFBE'},
  hint:{paddingVertical:7,paddingHorizontal:12},camera:{position:'absolute',right:8,top:8},fallback:{flex:1,alignItems:'center',justifyContent:'center',gap:12},
});
