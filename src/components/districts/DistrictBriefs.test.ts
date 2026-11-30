import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {LocalArmyDistrict,OnlineArmyDistrict,CrimeDistrict,LegalDistrict} from './DistrictBriefs';
import {PortfolioDistrict,HeadquartersDistrict} from './ExecutiveDistricts';
import type {GameState} from '../../store/types';
import {emptyWorldArmy} from '../../data/world';
let mockState:GameState,mockSession:any;
jest.mock('../../store/gameStore',()=>({useGameStore:(selector:any)=>selector(mockState)}));
jest.mock('../../store/authStore',()=>({useAuthStore:(selector:any)=>selector({user:{id:'owner'}})}));
jest.mock('../../store/worldStore',()=>({useWorldInbox:(selector:any)=>selector({userId:'owner',readThrough:'',activityReadThrough:''})}));
jest.mock('../../hooks/useWorldSession',()=>({useWorldSession:()=>mockSession}));
jest.mock('./FacilityDistrict',()=>{const React=require('react'),{View}=require('react-native');return{FacilityDistrict:(props:any)=>React.createElement(View,{testID:'brief',...props})};});
let tree:ReactTestRenderer|undefined;
const props=()=>tree!.root.findAll(node=>node.props.testID==='brief')[0].props;
const facility=(id:string)=>props().facilities.find((row:any)=>row.id===id);
async function render(Component:React.ComponentType<any>){await act(async()=>{tree=Renderer.create(React.createElement(Component,{onEnter:jest.fn(),onList:jest.fn(),badges:{goals:2}}));});}
beforeEach(()=>{mockState=jest.requireActual('../../store/gameStore').useGameStore.getInitialState();mockState={...mockState,armyPower:()=>555,hospitalCapacity:()=>100,queueSlots:()=>2};mockSession={snapshot:null,serverOffset:0,loading:false,error:''};});
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=undefined;});
it('shows actual local training, recovery and upgrade timestamps without changing them',async()=>{
 mockState={...mockState,trainingQueue:[{classId:'infantry',count:5,completesAt:5000}],activeBarracksUpgrade:{toLevel:2,completesAt:12000},activeHealing:[{classId:'infantry',count:3,readyAt:8000}],hospital:{...mockState.hospital,infantry:4}};
 await render(LocalArmyDistrict);expect(facility('barracks')).toMatchObject({finishAt:12000,upgrading:true,working:true});expect(facility('hospital')).toMatchObject({finishAt:8000,value:'7/100',attention:4});expect(mockState.trainingQueue[0].count).toBe(5);
});
it('keeps verified troop, patient and supply counts separate from the local save',async()=>{
 const account={troops:{...emptyWorldArmy(),infantry:10},wounded:{...emptyWorldArmy(),infantry:2},power:40,fort_level:2,barracks_level:1,hospital_level:1,supplies:123};
 mockSession={...mockSession,snapshot:{account,jobs:[{id:'healing',kind:'heal',status:'outbound',army:{...emptyWorldArmy(),infantry:3},due_at:'2026-10-20T12:01:00Z'}],reports:[],incoming:[]}};
 await render(OnlineArmyDistrict);expect(facility('supplies').value).toBe('123');expect(facility('hospital').value.split('/')[0]).toBe('5');expect(facility('hospital').attention).toBe(2);expect(facility('command').value).toBe('40');expect(facility('heroes')).toBeUndefined();
});
it('does not invent zero balances when the verified account has not loaded',async()=>{
 await render(OnlineArmyDistrict);expect(facility('supplies').value).toBe('—');expect(facility('command').value).toBe('—');expect(props().notice).toBe('Establish your online command');
});
it('places actual unread reports on their own shortcut without marking them read',async()=>{
 mockState={...mockState,battleReports:[{read:false},{read:true}] as any};
 await render(LocalArmyDistrict);
 expect(facility('reports')).toMatchObject({title:'Battle Reports',value:'2',attention:1});
 expect(facility('command').attention).toBeUndefined();
 expect(mockState.battleReports[0].read).toBe(false);
});
it('separates verified battles from training, recovery and upgrade activity',async()=>{
 const kinds=['train','raid','heal','spy','upgrade','duel','objective'];
 mockSession={...mockSession,snapshot:{account:null,jobs:[],incoming:[],reports:kinds.map((kind,id)=>({id:String(id),kind,created_at:'2026-10-25T12:00:00Z'}))}};
 await render(OnlineArmyDistrict);
 expect(facility('reports')).toMatchObject({title:'Battle Reports',value:'4',attention:4});
 expect(facility('activity')).toMatchObject({title:'Army Activity',value:'3',attention:3});
 expect(mockSession.snapshot.reports.map((row:any)=>row.kind)).toEqual(kinds);
});
it('uses actual portfolio progress and keeps every record accessible without claiming rewards',async()=>{
 mockState={...mockState,netWorth:()=>25000,claimedGoalIds:['a','b'],unlockedAchievements:['a'],completedChallengeIds:['c']};
 await render(PortfolioDistrict);expect(props().district).toBe('Portfolio');expect(props().facilities).toHaveLength(8);
 expect(facility('goals')).toMatchObject({value:'2',attention:2});expect(facility('achievements').value).toBe('1');
 expect(mockState.claimedGoalIds).toEqual(['a','b']);
});
it('shows HQ research progress from its real timestamp, not a new simulated timer',async()=>{
 mockState={...mockState,activeResearch:{id:'test',completesAt:12000},completedResearch:['one'],hiredAdvisors:['advisor'],purchasedUpgrades:['a','b'],prestigeCount:3};
 await render(HeadquartersDistrict);expect(props().district).toBe('HQ');expect(props().facilities).toHaveLength(6);
 expect(facility('research')).toMatchObject({finishAt:12000,working:true,value:'1'});expect(facility('upgrades').value).toBe('2');expect(facility('legacy').value).toBe('3');
});
it('surfaces crew inactivity, training, legal cases and audits from existing state',async()=>{
 mockState={...mockState,hiredCrew:['a','b'],assignedCrew:{a:'job'},activeTraining:{courseId:'gym',completesAt:12345,injuryRisk:false},auditActive:true,auditEndsAt:23456,legalDebt:100};
 await render(CrimeDistrict);expect(facility('crew')).toMatchObject({value:'1/2',attention:1,working:true});expect(facility('training').finishAt).toBe(12345);
 await act(async()=>tree!.unmount());tree=undefined;await render(LegalDistrict);expect(facility('casework').attention).toBe(1);expect(facility('vault')).toMatchObject({finishAt:23456,attention:1});
});
it('feeds the heat and trust readouts actual normalized values',async()=>{
 mockState={...mockState,heat:73,govTrust:46};await render(CrimeDistrict);
 expect(props().metrics[0]).toMatchObject({value:'73/100',progress:.73,warning:true});
 await act(async()=>tree!.unmount());tree=undefined;await render(LegalDistrict);
 expect(props().metrics[0]).toMatchObject({value:'46/100',progress:.46});
});
it('flags only unread warnings as legal alerts, and names the newest one on the shortcut',async()=>{
 const note=(id:string,severity:any,t:number,title:string)=>({id,type:'x',title,body:'',t,read:false,severity});
 mockState={...mockState,legalNotifications:[note('a','success',3,'Tax filing complete'),note('b','info',4,'Market note')]};
 await render(LegalDistrict);
 expect(facility('alerts')).toMatchObject({value:'2',attention:0,attentionText:undefined});
 expect(props().metrics.find((m:any)=>m.label==='Alerts').warning).toBe(false);
 await act(async()=>tree!.unmount());tree=undefined;
 mockState={...mockState,legalNotifications:[note('a','warning',1,'Audit risk rising'),note('b','danger',5,'Subpoena served'),note('c','info',9,'Market note')]};
 await render(LegalDistrict);
 expect(facility('alerts')).toMatchObject({value:'3',attention:2,attentionText:'Subpoena served'});
});
