import * as THREE from 'three';
import { createDistrictScene } from '../properties/PropertyScene';
import { createDistrictEngine, type DistrictSceneProps } from '../properties/propertyEngine';
import { createTransportModel } from './transportModel';
import { transportAppearanceKey, type TransportLot } from '../../data/transportDistrict';

export function createTransportEngine(renderer: THREE.WebGLRenderer, props: DistrictSceneProps<TransportLot>, present?: () => void) {
  return createDistrictEngine(renderer, props, createTransportModel, transportAppearanceKey, present);
}
export const TransportScene = createDistrictScene<TransportLot>(createTransportEngine);
