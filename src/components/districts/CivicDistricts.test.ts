import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {LivingCityDistrict,TownSquareDistrict} from './CivicDistricts';
import type {GameState} from '../../store/types';
import {newDistrictState} from '../../data/livingDistricts';
let mockState:GameState,tree:ReactTestRenderer|undefined;
jest.mock('../../store/gameStore',()=>({useGameStore:(select:any)=>select(mockState)}));
jest.mock('./FacilityDistrict',()=>{const React=require('react'),{View}=require('react-native');return{FacilityDistrict:(props:any)=>React.createElement(View,{...props,testID:'civic-hub'})};});
const hub=()=>tree!.root.findAll(node=>node.props.testID==='civic-hub')[0].props;
beforeEach(()=>{mockState=jest.requireActual('../../store/gameStore').useGameStore.getInitialState();});
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=undefined;});
it('represents unowned neighbourhoods as plots and owned ones with real counts and work timestamps',async()=>{
  mockState={...mockState,ownedProperties:{apartment:{id:'apartment',count:3,upgradeLevel:0,hasManager:false,nextCost:100,upgradeCost:100}},cityLife:{...mockState.cityLife,districts:{civic_quarter:{name:'My district',style:'garden',level:0,plan:null,recovery:null,nextRecoveryAt:0,planning:{plan:'community',level:1,startedAt:1000,dueAt:181000,cost:250}}}}};
  const enter=jest.fn();await act(async()=>{tree=Renderer.create(React.createElement(LivingCityDistrict,{onEnter:enter,onList:jest.fn()}));});
  expect(hub().facilities).toHaveLength(7);
  expect(hub().facilities.find((row:any)=>row.id==='civic_quarter')).toMatchObject({title:'My district',value:'3',vacant:false,upgrading:true,finishAt:181000});
  expect(hub().facilities.find((row:any)=>row.id==='financial_hub')).toMatchObject({value:'0',vacant:true,action:'Browse properties'});
  expect(hub().metrics[0].value).toBe('3');expect(enter).not.toHaveBeenCalled();
});
it('connects every town square building without starting activities or claiming rewards',async()=>{
  const onVenue=jest.fn(),onOverview=jest.fn(),onChronicle=jest.fn(),onRewards=jest.fn();
  await act(async()=>{tree=Renderer.create(React.createElement(TownSquareDistrict,{onVenue,onOverview,onChronicle,onRewards}));});
  for(const id of ['stadium','exchange','harbor','laboratory']){hub().onEnter(id);expect(onVenue).toHaveBeenLastCalledWith(id,'manage');}
  hub().onEnter('noticeboard');hub().onEnter('chronicle');hub().onEnter('rewards');
  expect(onOverview).toHaveBeenCalledTimes(1);expect(onChronicle).toHaveBeenCalledTimes(1);expect(onRewards).toHaveBeenCalledTimes(1);
  expect(mockState.engagementCareer.satisfiedEvents).toBe(0);
});
it('resumes the paid stadium match and exposes the actual development finish time',async()=>{
  mockState={...mockState,stadiumMatch:{id:1,startedAt:1000,shotAt:1000,expiresAt:61000,ticket:150,scores:[]},worldVenues:{...mockState.worldVenues,stadium:{level:0,invested:2500,completedAt:0,project:{level:1,cost:2500,startedAt:1000,completesAt:61000}}}};
  const onVenue=jest.fn();await act(async()=>{tree=Renderer.create(React.createElement(TownSquareDistrict,{onVenue,onOverview:jest.fn(),onChronicle:jest.fn(),onRewards:jest.fn()}));});
  expect(hub().facilities.find((row:any)=>row.id==='stadium')).toMatchObject({action:'Resume',working:true,upgrading:true,finishAt:61000});
  hub().onEnter('stadium');expect(onVenue).toHaveBeenCalledWith('stadium','play');
});
it('shows an intervention timer without inventing building construction',async()=>{
  mockState={...mockState,livingDistricts:{...mockState.livingDistricts,civic_quarter:{...newDistrictState(),activeProject:{id:'leasing_drive',startedAt:1000,completesAt:121000}}}};
  await act(async()=>{tree=Renderer.create(React.createElement(LivingCityDistrict,{onEnter:jest.fn(),onList:jest.fn()}));});
  expect(hub().facilities.find((row:any)=>row.id==='civic_quarter')).toMatchObject({working:true,upgrading:false,finishAt:121000,activity:'In progress'});
});
