import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import { ArmyInventory, ExpeditionRecall, MineDispatch } from './ArmyExpeditions';
import { miningJob } from '../../data/armyExpedition';
import type { WorldSnapshot } from '../../data/world';
jest.mock('../../context/ClockContext',()=>({useScreenNow:()=>Date.UTC(2026,9,27)}));
jest.mock('../ui3d',()=>{
 const React=require('react'),{View,Text,Pressable,TextInput}=require('react-native');
 const copy=({children}:any)=>React.createElement(Text,{},children);
 return {Caption:copy,T3D:copy,Value:copy,ValueSm:copy,Label:copy,HeroPortrait:()=>null,useInk:()=>({muted:'#666',soft:'#444'}),Tabs3D:(props:any)=>React.createElement(View,{testID:'inventory-tabs',...props}),Well:({children}:any)=>React.createElement(View,{},children),Input3D:(props:any)=>React.createElement(TextInput,props),
 Btn3D:(props:any)=>React.createElement(Pressable,{...props,icon:undefined,accessibilityLabel:props.label},React.createElement(Text,{},props.label)),
 Slot3D:({onPress,label,testID}:any)=>React.createElement(Pressable,{onPress,testID,accessibilityLabel:label}),
 Modal3D:({visible,children,footer}:any)=>visible?React.createElement(View,{},children,footer):null};
});
jest.mock('../world/WorldUnitPortrait',()=>({WorldUnitPortrait:()=>null}));
jest.mock('../world/SilverMineArt',()=>({SilverMineArt:()=>null}));
const snapshot={server_now:new Date(Date.UTC(2026,9,27)).toISOString(),account:{world_id:1,x:0,y:0,logistics_level:0,supplies:500,
 troops:{infantry:100,armor:0,artillery:0,spy:0}},jobs:[{id:'train',kind:'train',status:'outbound',unit:'infantry',due_at:'2026-10-27T01:00:00Z'},
 {id:'raid',kind:'raid',status:'outbound',due_at:'2026-10-27T01:00:00Z'}],army_inventory:{silver:1000,items:{peace_24h:1,speed_5m:2},peace_until:null}} as unknown as WorldSnapshot;
let renderer:ReactTestRenderer;const buttons=(label:string)=>renderer.root.findAll(n=>n.props.accessibilityLabel===label&&typeof n.props.onPress==='function');
afterEach(async()=>{if(renderer)await act(async()=>renderer.unmount());});
it('explains the separate shared-world inventory and guides players when it is empty',async()=>{
 const empty={...snapshot,army_inventory:{silver:0,items:{},peace_until:null}};
 await act(async()=>{renderer=Renderer.create(React.createElement(ArmyInventory,{snapshot:empty,busy:false,offset:0,onAction:jest.fn()}));});
 const displayed=JSON.stringify(renderer.toJSON());
 expect(displayed).toContain('These items are for your shared-world army');
 expect(displayed).toContain('Complete expeditions or trade silver in Exchange.');
});
it('requires an explicit use action for a peace treaty and never consumes on opening inventory',async()=>{
 const onAction=jest.fn().mockResolvedValue(true);
 await act(async()=>{renderer=Renderer.create(React.createElement(ArmyInventory,{snapshot:{...snapshot,jobs:snapshot.jobs.filter(job=>job.kind!=='raid')},busy:false,offset:0,onAction}));});
 expect(onAction).not.toHaveBeenCalled();
 await act(async()=>renderer.root.findAll(n=>n.props.testID==='inventory-slot-peace_24h'&&typeof n.props.onPress==='function')[0].props.onPress());
 expect(onAction).not.toHaveBeenCalled();
 await act(async()=>renderer.root.findAll(n=>n.props.testID==='inventory-use-peace_24h'&&typeof n.props.onPress==='function')[0].props.onPress());
 expect(onAction).not.toHaveBeenCalled();
 await act(async()=>buttons('Use').at(-1)!.props.onPress());
 expect(onAction).toHaveBeenCalledWith('use_item',{item_id:'peace_24h'},'Item used');
});
it('shows why a peace treaty cannot be used while raiding', async () => {
  const onAction = jest.fn();
  await act(async () => { renderer = Renderer.create(React.createElement(ArmyInventory, { snapshot, busy: false, offset: 0, onAction })); });
  await act(async () => renderer.root.findAll(n => n.props.testID === 'inventory-slot-peace_24h' && typeof n.props.onPress === 'function')[0].props.onPress());
  const treaty = renderer.root.findAll(n => n.props.testID === 'inventory-use-peace_24h' && typeof n.props.onPress === 'function')[0];
  expect(treaty.props.disabled).toBe(true);
  expect(JSON.stringify(renderer.toJSON())).toContain('Your raiding troops must return before using a peace treaty');
  expect(onAction).not.toHaveBeenCalled();
});
it('offers speed-ups only for active eligible work, never an attack march',async()=>{
 const onAction=jest.fn().mockResolvedValue(true);
 await act(async()=>{renderer=Renderer.create(React.createElement(ArmyInventory,{snapshot,busy:false,offset:0,onAction}));});
 await act(async()=>buttons('Use')[0].props.onPress());
 expect(buttons('Training')).toHaveLength(1);expect(buttons('Raid')).toHaveLength(0);
 await act(async()=>buttons('Training')[0].props.onPress());
 expect(onAction).toHaveBeenCalledWith('use_item',{item_id:'speed_5m',job_id:'train'},'Item used');
});
it('offers owned speed-ups for an active expedition on an updated server',async()=>{
 const onAction=jest.fn().mockResolvedValue(true);
 const mission={id:'mine-job',mine_id:'mine',level:1,army:{infantry:20,armor:0,artillery:0,spy:0},from_x:0,from_y:0,to_x:1,to_y:1,
   started_at:'2026-10-26T23:59:00Z',arrives_at:'2026-10-27T00:01:00Z',gathers_at:'2026-10-27T00:02:00Z',returns_at:'2026-10-27T00:03:00Z'};
 const updated={...snapshot,account:{...snapshot.account!,army_expansion_version:6},mining_missions:[mission]};
 await act(async()=>{renderer=Renderer.create(React.createElement(ArmyInventory,{snapshot:updated,busy:false,offset:0,onAction}));});
 await act(async()=>buttons('Use')[0].props.onPress());
 expect(buttons('Expedition')).toHaveLength(1);
 await act(async()=>buttons('Expedition')[0].props.onPress());
 expect(onAction).toHaveBeenCalledWith('use_item',{item_id:'speed_5m',job_id:'mine-job'},'Item used');
});
it('sends the recommended formation only when the player dispatches it',async()=>{
 const onAction=jest.fn().mockResolvedValue(true),onClose=jest.fn(),mine={id:'mine',world_id:1,x:6.5,y:6.5,level:1,busy_until:null};
 await act(async()=>{renderer=Renderer.create(React.createElement(MineDispatch,{mine,snapshot,busy:false,offset:0,onAction,onClose,onTrain:jest.fn()}));});
 expect(onAction).not.toHaveBeenCalled();expect(buttons('Send troops')[0].props.disabled).toBe(false);
 await act(async()=>buttons('Send troops')[0].props.onPress());
 expect(onAction).toHaveBeenCalledWith('mine',{mine_id:'mine',army:{infantry:20,armor:0,artillery:0,spy:0}},'Expedition dispatched');
 expect(onClose).toHaveBeenCalledTimes(1);
});
it('retains edited formation counts across live account refreshes',async()=>{
 const onAction=jest.fn().mockResolvedValue(true),mine={id:'mine',world_id:1,x:6.5,y:6.5,level:1,busy_until:null};
 const properties={mine,snapshot,busy:false,offset:0,onAction,onClose:jest.fn(),onTrain:jest.fn()};
 await act(async()=>{renderer=Renderer.create(React.createElement(MineDispatch,properties));});
 const input=()=>renderer.root.findAll(n=>n.props.accessibilityLabel==='Enforcers quantity'&&typeof n.props.onChangeText==='function')[0];
 await act(async()=>input().props.onChangeText('35'));
 await act(async()=>renderer.update(React.createElement(MineDispatch,{...properties,snapshot:{...snapshot,account:{...snapshot.account!,credits:3000}}})));
 expect(input().props.value).toBe('35');
});
it('routes a supply shortage to inventory without dispatching or consuming an item', async () => {
  const mine = { id: 'mine', world_id: 1, x: 6.5, y: 6.5, level: 1, busy_until: null };
  const onAction = jest.fn(), onClose = jest.fn(), onInventory = jest.fn();
  const lowSupplies = { ...snapshot, account: { ...snapshot.account!, supplies: 3 } };
  await act(async () => { renderer = Renderer.create(React.createElement(MineDispatch, {
    mine, snapshot: lowSupplies, busy: false, offset: 0, onAction, onClose, onInventory, onTrain: jest.fn(),
  })); });
  expect(buttons('Send troops')[0].props.disabled).toBe(true);
  expect(JSON.stringify(renderer.toJSON())).toContain('You need 7 more supplies');
  await act(async () => buttons('Open inventory')[0].props.onPress());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onInventory).toHaveBeenCalledTimes(1);
  expect(onAction).not.toHaveBeenCalled();
});

it('sends the selected commander and only the available cargo units', async () => {
  const mine = { id: 'mine', world_id: 1, x: 6.5, y: 6.5, level: 1, busy_until: null };
  const onAction = jest.fn().mockResolvedValue(true), onClose = jest.fn();
  const campaign: WorldSnapshot = {
    ...snapshot, account: { ...snapshot.account!, campaign_version: 2, army_expansion_version: 7, logistics_roster: { cargo_carrier: 1 } },
    generals: { ranks: { quartermaster: 1, pathfinder: 2 }, xp: {}, active: 'quartermaster', change_at: null },
  };
  await act(async () => { renderer = Renderer.create(React.createElement(MineDispatch, {
    mine, snapshot: campaign, busy: false, offset: 0, onAction, onClose, onTrain: jest.fn(),
  })); });
  const input = () => renderer.root.findAll(node => node.props.accessibilityLabel === 'Armored Carrier quantity'
    && typeof node.props.onChangeText === 'function')[0];
  await act(async () => input().props.onChangeText('25'));
  expect(input().props.value).toBe('1');
  await act(async () => buttons('Iron Marta Kessler · Rank 2')[0].props.onPress());
  expect(onAction).not.toHaveBeenCalled();
  await act(async () => buttons('Send troops')[0].props.onPress());
  expect(onAction).toHaveBeenCalledWith('mine', expect.objectContaining({
    mine_id: 'mine', general_id: 'pathfinder', support_escort: { cargo_carrier: 1 },
  }), 'Expedition dispatched');
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('requires confirmation to recall a marching expedition and closes the option at arrival', async () => {
  const now = Date.now(), stamp = (seconds: number) => new Date(now + seconds * 1000).toISOString();
  const onAction = jest.fn().mockResolvedValue(true);
  const mission = { id:'mine-job',mine_id:'mine',level:1,army:{infantry:2,armor:0,artillery:0,spy:0},from_x:0,from_y:0,to_x:1,to_y:1,
    started_at:stamp(-10),arrives_at:stamp(20),gathers_at:stamp(30),returns_at:stamp(60) };
  const props = { job: miningJob(mission, now), busy: false, now, offset: 0, onAction };
  await act(async () => { renderer = Renderer.create(React.createElement(ExpeditionRecall, props)); });
  await act(async () => buttons('Recall expedition')[0].props.onPress());
  expect(onAction).not.toHaveBeenCalled();
  await act(async () => buttons('Confirm expedition recall')[0].props.onPress());
  expect(onAction).toHaveBeenCalledWith('recall_expedition', { job_id: 'mine-job' }, 'Expedition returning');
  await act(async () => renderer.update(React.createElement(ExpeditionRecall, { ...props, now: now + 20_000 })));
  expect(buttons('Recall expedition')).toHaveLength(0);
});

it('reopens the same expedition with its formation after a supply detour', async () => {
  const mine = { id: 'mine', world_id: 1, x: 6.5, y: 6.5, level: 1, busy_until: null };
  const onSaveDraft = jest.fn(), onAction = jest.fn(), onInventory = jest.fn();
  const lowSupplies = { ...snapshot, account: { ...snapshot.account!, supplies: 0 } };
  const props = { mine, snapshot: lowSupplies, busy: false, offset: 0, onAction, onClose: jest.fn(), onTrain: jest.fn(), onInventory, onSaveDraft };
  await act(async () => { renderer = Renderer.create(React.createElement(MineDispatch, props)); });
  const input = () => renderer.root.findAll(n => n.props.accessibilityLabel === 'Enforcers quantity' && typeof n.props.onChangeText === 'function')[0];
  await act(async () => input().props.onChangeText('41'));
  await act(async () => buttons('Open inventory')[0].props.onPress());
  expect(onInventory).toHaveBeenCalledTimes(1);
  const [draft] = onSaveDraft.mock.calls[0];
  await act(async () => { renderer.unmount(); renderer = Renderer.create(React.createElement(MineDispatch, { ...props, draft, snapshot })); });
  expect(input().props.value).toBe('41');
  expect(buttons('Send troops')[0].props.disabled).toBe(false);
  expect(onAction).not.toHaveBeenCalled();
});

it('offers field resupply when the server supports it and upkeep consumes all supplies', async () => {
  const mine = { id: 'mine', world_id: 1, x: 6.5, y: 6.5, level: 1, busy_until: null };
  const onAction = jest.fn().mockResolvedValue(true);
  const stalled = { ...snapshot, field_resupply: true,
    account: { ...snapshot.account!, campaign_version: 2, supplies: 0, credits: 1000, upkeep_per_hour: 150 } };
  const props = { mine, snapshot: stalled, busy: false, offset: 0, onAction, onClose: jest.fn(), onTrain: jest.fn() };
  await act(async () => { renderer = Renderer.create(React.createElement(MineDispatch, props)); });
  expect(onAction).not.toHaveBeenCalled();
  expect(buttons('Send troops')[0].props.disabled).toBe(true);
  await act(async () => buttons('Pay 1,000 war credits')[0].props.onPress());
  expect(onAction).toHaveBeenCalledWith('field_resupply', {}, 'Supplies delivered');
  expect(props.onClose).not.toHaveBeenCalled();
  await act(async () => renderer.update(React.createElement(MineDispatch, {
    ...props, snapshot: { ...stalled, account: { ...stalled.account, supplies: 50 } },
  })));
  expect(buttons('Pay 1,000 war credits')).toHaveLength(0);
  expect(buttons('Send troops')[0].props.disabled).toBe(false);
});

it('takes a player from an item to matching map sites and shows delivered loot separately', async () => {
  const onExplore = jest.fn(), onAction = jest.fn();
  const rewardSnapshot: WorldSnapshot = {
    ...snapshot,
    field_loot: [{ source:'camp', item:'speed_5m', chance:25, per_level:5, quantity:1, per_tier:0 }],
    mining_receipts: [{ id:'receipt', created_at:'2026-10-26T14:00:00Z', site_type:'camp', level:2, silver:4000, items:{speed_5m:1} }],
  };
  await act(async () => { renderer = Renderer.create(React.createElement(ArmyInventory, { snapshot:rewardSnapshot, busy:false, offset:0, onAction, onExplore })); });
  expect(JSON.stringify(renderer.toJSON())).toContain('Found at Raider camp');
  await act(async () => buttons('Find sites')[0].props.onPress());
  expect(onExplore).toHaveBeenCalledWith('speed_5m');
  expect(onAction).not.toHaveBeenCalled();
  const tabs = renderer.root.findAll(node => node.props.testID === 'inventory-tabs' && node.props.onChange);
  await act(async () => tabs[0].props.onChange('recovered'));
  const archive = JSON.stringify(renderer.toJSON());
  expect(archive).toContain('Raider camp');
  expect(archive).toContain('5-minute speed-up');
  expect(archive).toContain('4,000');
});

it('shows the server odds and quantity in the expedition planner before dispatch', async () => {
  const mine = { id:'camp', world_id:1, x:6.5, y:6.5, site_type:'camp' as const, level:2, busy_until:null };
  const onAction = jest.fn();
  const rewardSnapshot: WorldSnapshot = {
    ...snapshot,
    field_loot: [
      { source:'camp', item:'speed_1m', chance:100, per_level:0, quantity:1, per_tier:1 },
      { source:'camp', item:'speed_5m', chance:25, per_level:5, quantity:1, per_tier:0 },
    ],
  };
  await act(async () => { renderer = Renderer.create(React.createElement(MineDispatch, { mine, snapshot:rewardSnapshot, busy:false, offset:0, onAction, onClose:jest.fn(), onTrain:jest.fn() })); });
  const content = JSON.stringify(renderer.toJSON());
  expect(content).toContain('Loot on victory');
  expect(content).toContain('×3 · 100%');
  expect(content).toContain('35%');
  expect(onAction).not.toHaveBeenCalled();
});

it('dispatches an advanced expedition with zero supplies on the free-dispatch server', async () => {
  const mine = { id:'camp', world_id:1, x:6.5, y:6.5, site_type:'camp' as const, level:2, busy_until:null };
  const onAction = jest.fn().mockResolvedValue(true);
  const free: WorldSnapshot = {
    ...snapshot, free_field_dispatch:true,
    account:{ ...snapshot.account!, supplies:0, troops:{ infantry:200, armor:0, artillery:0, spy:0 } },
  };
  await act(async () => { renderer = Renderer.create(React.createElement(MineDispatch, {
    mine, snapshot:free, busy:false, offset:0, onAction, onClose:jest.fn(), onTrain:jest.fn(),
  })); });
  expect(JSON.stringify(renderer.toJSON())).toContain('No deployment cost');
  expect(buttons('Send troops')[0].props.disabled).toBe(false);
  await act(async () => buttons('Send troops')[0].props.onPress());
  expect(onAction).toHaveBeenCalledWith('mine', { mine_id:'camp', army:{ infantry:120, armor:0, artillery:0, spy:0 } }, 'Expedition dispatched');
});
