import * as THREE from 'three';
import {createDistrictScene} from '../properties/PropertyScene';
import {createDistrictEngine,type DistrictSceneProps} from '../properties/propertyEngine';
import {capitalAppearanceKey,type CapitalLot} from '../../data/empireCapital';
import {createCapitalModel} from './capitalModel';
export function createCapitalEngine(renderer:THREE.WebGLRenderer,props:DistrictSceneProps<CapitalLot>,present?:()=>void){return createDistrictEngine(renderer,props,createCapitalModel,capitalAppearanceKey,present);}
export const CapitalScene=createDistrictScene<CapitalLot>(createCapitalEngine);
