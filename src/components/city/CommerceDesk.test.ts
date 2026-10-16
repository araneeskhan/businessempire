import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { CommerceDesk, type CommerceConfirmation } from './CommerceDesk';
import type { CommerceSnapshot } from '../../data/commerce';
const mockCommand = jest.fn(), mockNavigate = jest.fn(), mockRefresh = jest.fn();
let mockData: CommerceSnapshot | null, mockPending: unknown = null, mockBusy = false, mockError = '';
jest.mock('../../hooks/useCommerce', () => ({ useCommerce: () => ({ owner: 'alice', data: mockData, pending: mockPending, busy: mockBusy, error: mockError, loading: false, offset: 0, command: mockCommand, refresh: mockRefresh }) }));
jest.mock('../../context/ClockContext', () => ({ useScreenNow: () => 1000 }));
jest.mock('../../hooks/useArmyNavigation', () => ({ useArmyNavigation: () => mockNavigate }));
jest.mock('./LivingCityScene', () => ({ CityContactArt: () => null }));
jest.mock('lucide-react-native', () => Object.fromEntries(['ArrowLeftRight','Boxes','Building2','Check','ChevronDown','ChevronLeft','ChevronRight','Clock3','Factory','History','RefreshCw','ShieldCheck','Truck'].map(key => [key, () => null])));
jest.mock('../ui3d', () => {
  const React = require('react'), { View,Text,TextInput,Pressable } = require('react-native');
  const text = (p:any) => React.createElement(Text,p,p.children);
  const button = (p:any) => React.createElement(Pressable,{ ...p, accessibilityLabel: p.accessibilityLabel ?? p.label },React.createElement(Text,{},p.label));
  return { Caption:text,Label:text,ValueSm:text,Panel:(p:any)=>React.createElement(View,{},p.children),Well:(p:any)=>React.createElement(View,{},p.children),
    Btn3D:button,IconBtn3D:button,Bar3D:()=>null,Input3D:(p:any)=>React.createElement(TextInput,p),useInk:()=>({good:'#329C78',muted:'#88999C',warn:'#DDB751'}),
    Tabs3D:(p:any)=>React.createElement(View,{},p.tabs.map((t:any)=>React.createElement(Pressable,{key:t.key,accessibilityLabel:t.label,onPress:()=>p.onChange(t.key)},React.createElement(Text,{},t.label)))) };
});
let renderer:ReactTestRenderer, confirmation:CommerceConfirmation | undefined, quiet:jest.SpyInstance;
const button = (name:string) => renderer.root.findAll(n => n.props.accessibilityLabel===name && typeof n.props.onPress==='function')[0];
const press = async (name:string) => { await act(async()=>button(name).props.onPress()); };
const render = async (mode:'exchange'|'companies'='exchange') => { await act(async()=>{ renderer=TestRenderer.create(React.createElement(CommerceDesk,{mode,onConfirm:c=>{confirmation=c;}})); }); };
beforeEach(()=>{
  jest.clearAllMocks(); confirmation=undefined; mockPending=null; mockBusy=false; mockError=''; quiet=jest.spyOn(console,'error').mockImplementation(()=>{});
  mockData={server_now:'',account:{owner_id:'alice',world_id:1,credits:5000,supplies:300,stock:{steel:50,fuel:0,chips:0,pharma:0},reserved:{steel:0,fuel:0,chips:0,pharma:0},capacity:2000,eligible:true,eligible_at:'',trained_total:20,trade_left:200,batch_good:null,batch_qty:0,batch_due:null},
    goods:[{id:'steel',name:'Structural Steel',unit_cost:2,min_price:4,max_price:24,supply_value:2}],mine:[],total:1,
    offers:[{id:'offer',seller_id:'bob',seller_name:'Bob',seller_code:'BE-BOB',good:'steel',remaining:30,price:8,expires_at:'2026-10-13T12:00:00Z'}],
    ventures:[{id:'mercer',name:'Mercer Foundry',good:'steel',asking_price:2400,hourly_output:4,integration_minutes:30,background:'Family workshop',owner_id:null,owner_name:null,approach:null,output:null,integrates_at:null,ready:0}]};
});
afterEach(async()=>{if(renderer)await act(async()=>renderer.unmount());quiet.mockRestore();});
it('requires confirmation before transferring credits',async()=>{
  await render();await press('Max 30');expect(mockCommand).not.toHaveBeenCalled();expect(confirmation?.description).toContain('240 verified credits');
  confirmation!.confirm();expect(mockCommand).toHaveBeenCalledWith('buy',{id:'offer',quantity:30});
});
it('posts a validated escrow offer only after confirmation',async()=>{
  await render();await press('Sell');await press('Post offer');expect(mockCommand).not.toHaveBeenCalled();expect(confirmation?.description).toContain('enter escrow');
  confirmation!.confirm();expect(mockCommand).toHaveBeenCalledWith('post',{good:'steel',quantity:10,price:8});
});
it('blocks invalid price and quantity without sending',async()=>{
  await render();await press('Sell');await act(async()=>renderer.root.findAll(n=>n.props.accessibilityLabel==='Offer quantity'&&n.props.onChangeText)[0].props.onChangeText('-5'));
  expect(button('Post offer').props.disabled).toBe(true);expect(mockCommand).not.toHaveBeenCalled();
});
it('blocks all purchases while an ambiguous operation is pending',async()=>{
  mockPending={action:'buy'};await render();expect(button('Max 30').props.disabled).toBe(true);await press('Sell');expect(button('Post offer').props.disabled).toBe(true);
  await press('Confirm pending operation');expect(mockCommand).toHaveBeenCalledWith();
});
it('unavailable backend never renders fictional offers or buy buttons',async()=>{
  mockData=null;mockError='The world server has not been installed yet.';await render();expect(button('Post offer')).toBeUndefined();
  await press('Open shared world');expect(mockNavigate).toHaveBeenCalledWith('map');
});
it('preserve and modernize send distinct acquisition terms',async()=>{
  await render('companies');await press('Review Mercer Foundry');await press('Modernize');await press('Acquire Mercer Foundry');expect(mockCommand).not.toHaveBeenCalled();
  expect(confirmation?.description).toContain('3,300 verified credits');expect(confirmation?.description).toContain('60 minutes');
  confirmation!.confirm();expect(mockCommand).toHaveBeenCalledWith('acquire',{id:'mercer',approach:'modernize'});
});
it('production uses verified credits and server timing, never the local warehouse',async()=>{
  await render();await press('Produce');await press('Produce 10');expect(confirmation?.description).toContain('20 verified credits');confirmation!.confirm();
  expect(mockCommand).toHaveBeenCalledWith('produce',{good:'steel',quantity:10});
});
it('quartermaster delivery consumes verified goods',async()=>{
  await render();await press('Produce');await press('Deliver 5');expect(confirmation?.description).toContain('10 verified military supplies');confirmation!.confirm();
  expect(mockCommand).toHaveBeenCalledWith('fulfil',{good:'steel',quantity:5});
});
it('keeps unrelated forms out of the active workflow',async()=>{
  await render();expect(button('Post offer')).toBeUndefined();expect(button('Produce 10')).toBeUndefined();
  await press('Sell');expect(button('Max 30')).toBeUndefined();expect(button('Produce 10')).toBeUndefined();
  await press('Produce');expect(button('Post offer')).toBeUndefined();expect(button('Produce 10')).toBeDefined();
});
it('uses available verified stock for the maximum sell quantity and total',async()=>{
  await render();await press('Sell');await press('Use maximum sell quantity');await press('Post offer');
  expect(confirmation?.description).toContain('50 Structural Steel');expect(confirmation?.description).toContain('400 credits');
  confirmation!.confirm();expect(mockCommand).toHaveBeenCalledWith('post',{good:'steel',quantity:50,price:8});
});
it('routes an incomplete troop requirement directly to world training',async()=>{
  mockData!.account!.eligible=false;mockData!.account!.trained_total=3;await render();await press('Open world army');
  expect(mockNavigate).toHaveBeenCalledWith('forces','training');expect(button('Max 0').props.disabled).toBe(true);
  await press('Produce');expect(button('Produce 10').props.disabled).toBe(false);
});
it('shows receipts only when history is expanded',async()=>{
  mockData!.history=[{id:1,good:'steel',quantity:7,price:8,side:'sell',counterparty:'Trader',created_at:'2026-10-13T10:00:00Z'}];
  const soldRows=()=>renderer.root.findAll(n=>Array.isArray(n.props.children)&&n.props.children.includes('Sold'));
  await render();expect(soldRows()).toHaveLength(0);
  await press('Trade history');expect(soldRows().length).toBeGreaterThan(0);
  await press('Trade history');expect(soldRows()).toHaveLength(0);
});
it('does not allow stale purchases or production after a read error',async()=>{
  mockError='Refresh timed out';await render();expect(button('Max 30').props.disabled).toBe(true);
  await press('Produce');expect(button('Produce 10').props.disabled).toBe(true);
});
it('keeps acquisition choices independent between branches',async()=>{
  mockData!.ventures!.push({...mockData!.ventures![0],id:'second',name:'Second Foundry'});
  await render('companies');await press('Review Mercer Foundry');await press('Modernize');
  await press('Review Second Foundry');await press('Acquire Second Foundry');
  expect(confirmation?.description).toContain('2,400 verified credits');
  confirmation!.confirm();expect(mockCommand).toHaveBeenCalledWith('acquire',{id:'second',approach:'preserve'});
});
