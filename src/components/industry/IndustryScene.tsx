import * as THREE from 'three';
import {createDistrictScene} from '../properties/PropertyScene';
import {createDistrictEngine,type DistrictSceneProps} from '../properties/propertyEngine';
import {industryAppearanceKey,type IndustryLot} from '../../data/industryDistrict';
import {createIndustryModel} from './industryModel';
export function createIndustryEngine(renderer:THREE.WebGLRenderer,props:DistrictSceneProps<IndustryLot>,present?:()=>void){return createDistrictEngine(renderer,props,createIndustryModel,industryAppearanceKey,present);}
export const IndustryScene=createDistrictScene<IndustryLot>(createIndustryEngine);
