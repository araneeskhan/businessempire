import React from 'react';
import Renderer,{act,type ReactTestRenderer} from 'react-test-renderer';
import {View,ScrollView} from 'react-native';
import {BoardroomModal} from './BoardroomModal';
import {RewardsModal} from './ui/RewardsModal';
import {ConfirmDialog} from './ui/ConfirmDialog';
import {EventModal} from './ui/EventModal';
import {ReportModal} from './ui/ReportModal';
import {fmt} from '../theme/tokens';
import {setLanguage,t} from '../i18n';

const mockTakeover=jest.fn(),mockClaim=jest.fn();
jest.mock('../store/gameStore',()=>({useGameStore:(read:any)=>read({stockPrices:{},stockHoldings:{},boardrooms:{},getBoardroomTakeoverRequirement:()=>51000,takeoverBoardroom:mockTakeover,setDividendPolicy:jest.fn(),claimBoardroomDividends:mockClaim})}));
jest.mock('./ui',()=>({useToast:()=>({show:jest.fn()})}));
jest.mock('./GameModal',()=>({...jest.requireActual('./GameModal'),GameModal:(props:any)=>require('react').createElement(require('react-native').View,{...props,testID:'dialog-window'})}));
jest.mock('./ui/Toast',()=>({ToastPortal:()=>null}));
jest.mock('../hooks/useReducedMotion',()=>({useReducedMotion:()=>true}));
jest.mock('../hooks/useBannerPlacement',()=>({useBannerBlocker:jest.fn()}));
jest.mock('../theme/haptics',()=>({haptics:{warning:jest.fn(),tap:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:24,bottom:12,left:0,right:0})}));
let tree:ReactTestRenderer|undefined;
beforeEach(async()=>{await setLanguage('en');mockTakeover.mockClear();mockClaim.mockClear();jest.spyOn(console,'error').mockImplementation(()=>{});});
afterEach(async()=>{if(tree)await act(async()=>tree!.unmount());tree=undefined;await setLanguage('en');jest.restoreAllMocks();});
it('keeps boardrooms in the shared scrollable dialog without making a purchase on open',async()=>{
  const close=jest.fn();await act(async()=>{tree=Renderer.create(React.createElement(BoardroomModal,{stockId:'BIZX',onClose:close}));});
  expect(tree!.root.findAll(n=>n.props.testID==='dialog-window').length).toBeGreaterThan(0);
  expect(tree!.root.findAll(n=>n.type===ScrollView).length).toBeGreaterThan(0);
  expect(mockTakeover).not.toHaveBeenCalled();expect(mockClaim).not.toHaveBeenCalled();
  const button=tree!.root.findAll(n=>n.props.accessibilityLabel==='Close'&&typeof n.props.onPress==='function').at(-1)!;
  await act(async()=>button.props.onPress());expect(close).toHaveBeenCalledTimes(1);
});
it('translates boardroom headings using the existing catalog template',async()=>{
  await setLanguage('fr');await act(async()=>{tree=Renderer.create(React.createElement(BoardroomModal,{stockId:'BIZX',onClose:jest.fn()}));});
  const title=t('{{v1}} Corporate Boardroom',{v1:'BIZX'});
  expect(title).not.toContain('Corporate Boardroom');expect(JSON.stringify(tree!.toJSON())).toContain(title);
});
it('keeps rewards explicit and claims only when the player presses a claim/close control',async()=>{
  const claim=jest.fn();await act(async()=>{tree=Renderer.create(React.createElement(RewardsModal,{visible:true,rewards:[{id:'fuel',quantity:10,icon:null}],onClaim:claim}));});
  expect(claim).not.toHaveBeenCalled();
  const button=tree!.root.findAll(n=>n.props.accessibilityLabel==='Claim'&&typeof n.props.onPress==='function').at(-1)!;
  await act(async()=>button.props.onPress());expect(claim).toHaveBeenCalledTimes(1);
});
it('lets long confirmations scroll and cancels without invoking the destructive action',async()=>{
  const confirm=jest.fn(),cancel=jest.fn();await act(async()=>{tree=Renderer.create(React.createElement(ConfirmDialog,{visible:true,title:'Restart?',description:'Long confirmation. '.repeat(40),onConfirm:confirm,onCancel:cancel}));});
  expect(tree!.root.findAll(n=>n.type===ScrollView).length).toBeGreaterThan(0);
  const overlay=tree!.root.findAll(n=>n.type===View&&n.props.accessibilityViewIsModal)[0];
  await act(async()=>overlay.props.onAccessibilityEscape());expect(cancel).toHaveBeenCalledTimes(1);expect(confirm).not.toHaveBeenCalled();
});
it('does not dismiss or choose an event action automatically',async()=>{
  const choice=jest.fn();await act(async()=>{tree=Renderer.create(React.createElement(EventModal,{visible:true,title:'A decision',description:'Details',actions:[{label:'Accept',onPress:choice}]}));});
  const dialog=tree!.root.findAll(n=>n.type===View&&n.props.testID==='dialog-window')[0];
  await act(async()=>dialog.props.onRequestClose());expect(choice).not.toHaveBeenCalled();
  const action=tree!.root.findAll(n=>n.props.accessibilityLabel==='Accept'&&typeof n.props.onPress==='function').at(-1)!;
  await act(async()=>action.props.onPress());expect(choice).toHaveBeenCalledTimes(1);
});
it('preserves item deductions and total values in the shared report frame',async()=>{
  const close=jest.fn(),action=jest.fn();await act(async()=>{tree=Renderer.create(React.createElement(ReportModal,{visible:true,onClose:close,title:'Report',sections:[{title:'Income',items:[{label:'Repair',value:10,isDeduction:true}],total:90}],grandTotal:90,action:{label:'Continue',onPress:action}}));});
  expect(JSON.stringify(tree!.toJSON())).toContain(fmt(-10));expect(JSON.stringify(tree!.toJSON())).toContain(fmt(90));
  expect(close).not.toHaveBeenCalled();expect(action).not.toHaveBeenCalled();
  const button=tree!.root.findAll(n=>n.props.accessibilityLabel==='Continue'&&typeof n.props.onPress==='function').at(-1)!;
  await act(async()=>button.props.onPress());expect(action).toHaveBeenCalledTimes(1);expect(close).toHaveBeenCalledTimes(1);
});
