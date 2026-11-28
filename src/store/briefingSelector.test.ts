import {selectBriefingItems} from './briefingSelector';
import type {GameState} from './types';

let mockGoals:any[]=[],mockFeatured:any[]=[];
jest.mock('./notificationSelector',()=>({selectNotifications:()=>[]}));
jest.mock('../data/notifications',()=>({visibleNotifications:()=>[]}));
jest.mock('../data/goals',()=>({getClaimableGoals:()=>mockGoals}));
jest.mock('./goalSelector',()=>({goalProgressState:()=>({})}));
jest.mock('./analystSelector',()=>({selectAnalystBoard:()=>({featured:mockFeatured})}));

afterEach(()=>{mockGoals=[];mockFeatured=[];});
it('routes contract warnings to the business contracts screen',()=>{
  const state={contractBoard:[{id:'one',poachedAt:200,poachedByRivalId:'rival'}]} as unknown as GameState;
  expect(selectBriefingItems(state,100)[0]).toMatchObject({tab:'Empire',focus:'contracts'});
});
it('routes completed goals to the goals screen',()=>{
  mockGoals=[{id:'one',title:'A goal'}];
  expect(selectBriefingItems({} as GameState,100)[0]).toMatchObject({tab:'Portfolio',focus:'goals'});
});
it('routes advisor recommendations to HQ advisors',()=>{
  mockFeatured=[{category:'advisor',label:'Advisor'}];
  expect(selectBriefingItems({} as GameState,100)[0]).toMatchObject({tab:'HQ',focus:'advisors'});
});
