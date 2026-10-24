import * as THREE from 'three';
import {createDistrictScene} from '../properties/PropertyScene';
import {createDistrictEngine,type DistrictSceneProps} from '../properties/propertyEngine';
import {facilityAppearanceKey,type FacilityLot} from '../../data/operationalDistricts';
import {createFacilityModel} from './facilityModel';
export function createFacilityEngine(renderer:THREE.WebGLRenderer,props:DistrictSceneProps<FacilityLot>,present?:()=>void){
  return createDistrictEngine(renderer,props,createFacilityModel,facilityAppearanceKey,present);
}
export const FacilityScene=createDistrictScene<FacilityLot>(createFacilityEngine);
