import React from 'react';
import {useShallow} from 'zustand/react/shallow';
import {FacilityDistrict,type FacilityInfo} from './FacilityDistrict';
import {useGameStore} from '../../store/gameStore';
import {fmt,fmtIPS} from '../../theme/tokens';
import {HQLevelStrip} from '../EmpireHQCard';
import {t} from '../../i18n';
import { toNumberSafe } from '../../lib/num';

type Actions={onEnter:(id:string)=>void;onList:()=>void};
export function PortfolioDistrict({badges,...actions}:Actions&{badges:Partial<Record<string,number>>}){
  const state=useGameStore(useShallow(s=>({worth:s.netWorth(),income:toNumberSafe(s.incomePerSecond()),goals:s.claimedGoalIds.length,
    trophies:s.unlockedAchievements.length,challenges:s.completedChallengeIds.length})));
  const facilities:FacilityInfo[]=[
    {id:'goals',title:'Goals',action:'Choose a goal',description:'Choose your next milestone.',value:String(state.goals),label:'Goals',attention:badges.goals,
      attentionText:badges.goals?t(badges.goals===1?'1 goal ready to claim':'{{v1}} goals ready to claim',{v1:badges.goals}):undefined},
    {id:'challenges',title:'Daily',action:'Daily challenges',description:'Complete challenges and collect rewards.',value:String(state.challenges),label:'Completed',attention:badges.challenges,
      attentionText:badges.challenges?t(badges.challenges===1?'1 challenge ready to claim':'{{v1}} challenges ready to claim',{v1:badges.challenges}):undefined},
    {id:'stats',title:'Stats',action:'View stats',description:'Review your empire at a glance.',value:fmt(state.worth),label:'Net Worth'},
    {id:'ledger',title:'Ledger',action:'Balance sheet',description:'What you own, what drains you and what you owe.',value:fmt(state.income),label:'Income / second'},
    {id:'strategy',title:'Strategy',action:'Plan investments',description:'Plan your next investment'},
    {id:'rivals',title:'Rivals',action:'Leaderboard',description:'Compare your progress.'},
    {id:'chronicle',title:'Chronicle',action:'City story',description:'Follow your city story.'},
    {id:'achievements',title:'Trophies',action:'Achievements',description:'Celebrate your milestones.',value:String(state.trophies),label:'Unlocked'},
  ];
  return <FacilityDistrict district="Portfolio" facilities={facilities} mode="Overview"
    metrics={[{label:'Net Worth',value:fmt(state.worth)},{label:'Per Sec',value:fmtIPS(state.income)},{label:'Trophies',value:String(state.trophies)}]} {...actions}/>;
}
export function HeadquartersDistrict(actions:Actions){
  const state=useGameStore(useShallow(s=>({income:toNumberSafe(s.incomePerSecond()),reputation:s.reputation,research:s.activeResearch,
    completed:s.completedResearch.length,advisors:s.hiredAdvisors.length,upgrades:s.purchasedUpgrades.length,
    tokens:s.prestigeTokens,prestige:s.prestigeCount,audit:s.auditActive,case:!!s.activeLegalCase,debt:s.legalDebt})));
  const facilities:FacilityInfo[]=[
    {id:'command',title:'Command',action:'Handle decisions',description:'Handle decisions and urgent business.',attention:Number(state.audit)+Number(state.case||state.debt>0),
      attentionText:state.audit?t('Active audit'):state.case?t('Active case'):state.debt>0?`${t('Legal debt')} ${fmt(state.debt)}`:undefined},
    {id:'economy',title:'Economy',action:'Economy',description:'Reputation, income and the business cycle.',value:fmtIPS(state.income),label:'Income / second'},
    {id:'advisors',title:'Advisors',action:'Hire advisors',description:'Build your C-Suite',value:String(state.advisors),label:'Advisors'},
    {id:'research',title:'Research',action:'Research & upgrades',description:'Develop permanent improvements.',value:String(state.completed),label:'Completed',
      working:!!state.research,finishAt:state.research?.completesAt,activity:'Research'},
    {id:'upgrades',title:'Upgrades',action:'Upgrades',description:'Buy permanent income upgrades.',value:String(state.upgrades),label:'Owned'},
    {id:'legacy',title:'Legacy',action:'Prestige',description:'Build a stronger next empire.',value:String(state.prestige),label:'Prestige'},
  ];
  // The district is called Empire HQ, so it leads with the HQ LEVEL — the one
  // spine every gate reads. It used to lead with income and never showed it.
  return <FacilityDistrict district="HQ" facilities={facilities} mode="Headquarters" banner={<HQLevelStrip/>}
    metrics={[{label:'Per Sec',value:fmtIPS(state.income)},{label:'Reputation',value:String(Math.round(state.reputation))},{label:'Tokens',value:String(state.tokens)}]} {...actions}/>;
}
