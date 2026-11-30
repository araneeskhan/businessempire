import React from 'react';
import {useShallow} from 'zustand/react/shallow';
import {FacilityDistrict,type FacilityInfo} from './FacilityDistrict';
import {useGameStore} from '../../store/gameStore';
import {useAuthStore} from '../../store/authStore';
import {useWorldSession} from '../../hooks/useWorldSession';
import {useWorldInbox} from '../../store/worldStore';
import {armyRoster} from '../../data/armyRoster';
import {troopCapacity,hospitalCapacity,trainingSlots} from '../../data/worldMilitary';
import {COMBAT_CLASSES} from '../../data/troops';
import {armyReportGroup,reportIsUnread} from '../../data/armyReports';
import {fmt} from '../../theme/tokens';
import {t} from '../../i18n';

type Actions={onEnter:(id:string)=>void;onList:()=>void};
const earliest=(times:(number|undefined)[])=>{const valid=times.filter((time):time is number=>typeof time==='number'&&Number.isFinite(time)&&time>0);return valid.length?Math.min(...valid):undefined;};
const number=(value:number)=>Math.max(0,Math.round(value)).toLocaleString();
const ENTRY_ACTIONS:Record<string,string>={command:'Army Command',barracks:'Recruit troops',hospital:'Treat wounded',research:'Research',heroes:'Heroes',supplies:'Command details',walls:'War Room',gate:'World map',overview:'Overview',crew:'Crew',crimes:'Crimes',training:'Training',shop:'Equipment',loot:'Loot',operations:'Operations',casework:'Casework',politics:'Politics',offshore:'Offshore',fronts:'Fronts',vault:'Vault',alerts:'Alerts'};
const entries=(facilities:FacilityInfo[],overrides:Record<string,string>={})=>facilities.map(row=>({...row,action:overrides[row.id]??ENTRY_ACTIONS[row.id]}));
export function LocalArmyDistrict(props:Actions){
  const state=useGameStore(useShallow(s=>({troops:s.troops,training:s.trainingQueue,wounded:s.hospital,healing:s.activeHealing,
    barracksUpgrade:s.activeBarracksUpgrade,hospitalUpgrade:s.activeHospitalUpgrade,research:s.activeMilitaryResearch,march:s.activeMarch,marches:s.additionalMarches,
    supplies:s.supplies,power:s.armyPower(),beds:s.hospitalCapacity(),slots:s.queueSlots(),heroes:s.ownedHeroes,reports:s.battleReports})));
  const total=Object.values(state.troops).reduce((sum,count)=>sum+count,0),wounded=COMBAT_CLASSES.reduce((sum,id)=>sum+(state.wounded[id]??0),0),healing=state.healing.reduce((sum,row)=>sum+row.count,0);
  const facilities:FacilityInfo[]=[
    {id:'command',title:'Command HQ',description:'Army Command',value:number(state.power),label:'Power'},
    {id:'barracks',title:'Barracks',description:'Recruit troops',value:`${state.training.length}/${state.slots}`,label:'Queues',working:!!state.training.length,upgrading:!!state.barracksUpgrade,finishAt:state.barracksUpgrade?.completesAt??earliest(state.training.map(row=>row.completesAt)),activity:state.barracksUpgrade?'Under construction':'Training'},
    {id:'hospital',title:'Field Hospital',description:'Treat wounded',value:`${number(wounded+healing)}/${number(state.beds)}`,label:'Occupied beds',attention:wounded,working:!!healing,upgrading:!!state.hospitalUpgrade,finishAt:state.hospitalUpgrade?.completesAt??earliest(state.healing.map(row=>row.readyAt)),activity:state.hospitalUpgrade?'Under construction':'Healing'},
    {id:'research',title:'Military Research',description:'Facilities & Research',value:state.research?'In progress':'Idle',label:'Research',working:!!state.research,finishAt:state.research?.completesAt,activity:'Research'},
    {id:'heroes',title:'Officers’ Lodge',description:'Heroes',value:number(Object.keys(state.heroes).length),label:'Recruited'},
    {id:'supplies',title:'Supply Depot',description:'Supplies',value:number(state.supplies),label:'Supplies',attention:state.supplies<=0&&total>0?1:0},
    {id:'walls',title:'Defenses',description:'HOME DEFENSE',value:number(total),label:'Troops'},
    {id:'gate',title:'World Map',description:'World map',value:number((state.march?1:0)+state.marches.length),label:'Marching',working:!!state.march,finishAt:earliest([state.march?.returnsAt,...state.marches.map(row=>row.returnsAt)]),activity:'Returns in'},
    {id:'reports',title:'Battle Reports',description:'Battle Reports',value:number(state.reports.length),label:'Reports',attention:state.reports.filter(row=>!row.read).length},
  ];
  return <FacilityDistrict district="Army" facilities={entries(facilities,{supplies:'Supplies',walls:'Defenses'})} metrics={[{label:'Troops',value:number(total)},{label:'Power',value:number(state.power)},{label:'Wounded',value:number(wounded),warning:wounded>0}]} mode="Local campaigns" {...props}/>;
}
export function OnlineArmyDistrict(props:Actions){
  const session=useWorldSession(),account=session.snapshot?.account,jobs=session.snapshot?.jobs??[];
  const owner=useAuthStore(s=>s.user?.id),readThrough=useWorldInbox(s=>s.userId===owner?s.readThrough:''),activityReadThrough=useWorldInbox(s=>s.userId===owner?s.activityReadThrough:'');
  const battleReports=session.snapshot?.reports.filter(row=>armyReportGroup(row)==='battle'),activityReports=session.snapshot?.reports.filter(row=>armyReportGroup(row)==='activity');
  const roster=account?armyRoster(account,jobs):null,working=jobs.filter(job=>job.status==='outbound'||job.status==='returning');
  const trains=working.filter(job=>job.kind==='train'),heals=working.filter(job=>job.kind==='heal'),developments=working.filter(job=>job.kind==='upgrade');
  const project=(key:string)=>developments.find(job=>job.upgrade_key===key),at=(rows:typeof jobs)=>earliest(rows.map(job=>Date.parse(job.kind==='mine'&&job.returns_at?job.returns_at:job.due_at)));
  const facilities:FacilityInfo[]=[
    {id:'command',title:'Command HQ',description:'Army Command',value:account?number(account.power):'—',label:'Power'},
    {id:'barracks',title:'Barracks',description:'Recruit troops',value:account?`${trains.length}/${trainingSlots(account)}`:'—',label:'Queues',working:!!trains.length,upgrading:!!project('barracks'),finishAt:at(developments.filter(job=>job.upgrade_key==='barracks'))??at(trains),activity:project('barracks')?'Under construction':'Training'},
    {id:'hospital',title:'Field Hospital',description:'Treat wounded',value:account&&roster?`${number(roster.wounded+roster.healing)}/${number(hospitalCapacity(account))}`:'—',label:'Occupied beds',attention:roster?.wounded,working:!!heals.length,upgrading:!!project('hospital'),finishAt:at(developments.filter(job=>job.upgrade_key==='hospital'))??at(heals),activity:project('hospital')?'Under construction':'Healing'},
    {id:'research',title:'Military Research',description:'Facilities & Research',value:number(developments.length),label:'Active projects',working:!!developments.length,finishAt:at(developments),activity:'Research'},
    {id:'supplies',title:'Supply Depot',description:'Military Treasury',value:account?number(account.supplies):'—',label:'Supplies'},
    {id:'walls',title:'Fortifications',description:'Facilities & Research',value:account?number(account.fort_level):'—',label:'Level',upgrading:!!project('fort'),finishAt:at(developments.filter(job=>job.upgrade_key==='fort')),activity:'Under construction',attention:session.snapshot?.incoming.filter(job=>job.kind==='raid').length},
    {id:'gate',title:'World Map',description:'World map',value:roster?number(roster.marching):'—',label:'Marching',working:!!roster?.marching,finishAt:at(working.filter(job=>!['train','heal','upgrade'].includes(job.kind))),activity:'Returns in'},
    {id:'reports',title:'Battle Reports',description:'Raids, defenses & reconnaissance',value:battleReports?number(battleReports.length):'—',label:'Reports',attention:battleReports?.filter(row=>reportIsUnread(row,readThrough,activityReadThrough)).length},
    {id:'activity',title:'Army Activity',description:'Training, recovery & upgrades',value:activityReports?number(activityReports.length):'—',label:'Reports',attention:activityReports?.filter(row=>reportIsUnread(row,readThrough,activityReadThrough)).length},
    {id:'inventory',title:'Inventory',description:'Silver, peace treaties & speed-ups',value:number(session.snapshot?.army_inventory?.silver??0),label:'Silver'},
    {id:'mines',title:'Expeditions',description:'Explore. Recover supplies. Grow your command.',value:number(session.snapshot?.mining_missions?.length??0),label:'Marching'},
    {id:'generals',title:'Generals',description:'One commander. A clear advantage.',value:number(Object.keys(session.snapshot?.generals?.ranks??{}).length),label:'Recruited'},
  ];
  return <FacilityDistrict district="Army" facilities={entries(facilities,{supplies:'Military Treasury',walls:'Facilities & Research'})} metrics={[{label:'Troops',value:roster?`${number(roster.capacityUsed)}/${number(troopCapacity(account!))}`:'—'},{label:'Power',value:account?number(account.power):'—'},{label:'Wounded',value:roster?number(roster.wounded):'—',warning:!!roster?.wounded}]} mode="VERIFIED MULTIPLAYER" serverOffset={session.serverOffset}
    notice={session.error?'World connection unavailable':session.loading&&!account?'Loading':!account?'Establish your online command':undefined} {...props}/>;
}
export function CrimeDistrict(props:Actions){
  const state=useGameStore(useShallow(s=>({heat:s.heat,energy:s.crimeEnergy,maxEnergy:s.crimeMaxEnergy,dirty:s.dirtyMoney,crew:s.hiredCrew,assigned:s.assignedCrew,training:s.activeTraining,inventory:s.crimeInventory,witness:s.witnessCount,busted:s.bustUntil,operations:s.activeOperations})));
  const assigned=state.crew.filter(id=>!!state.assigned[id]).length;
  const facilities:FacilityInfo[]=[
    {id:'overview',title:'Underworld HQ',description:'Overview',value:`${number(state.heat)}/100`,label:'Heat',attention:state.witness+(state.busted>Date.now()?1:0),attentionText:state.busted>Date.now()?t('In Custody'):undefined,finishAt:state.busted>Date.now()?state.busted:undefined,activity:'In Custody'},
    {id:'crew',title:'Safehouse',description:'Crew',value:`${assigned}/${state.crew.length}`,label:'Assigned',working:assigned>0,attention:state.crew.length-assigned},
    {id:'crimes',title:'Operations Warehouse',description:'All jobs',value:`${number(state.energy)}/${number(state.maxEnergy)}`,label:'Energy'},
    {id:'training',title:'Underground Gym',description:'Training',value:state.training?'In progress':'Idle',label:'Training',working:!!state.training,finishAt:state.training?.completesAt,activity:'Training'},
    {id:'shop',title:'Equipment Workshop',description:'Equipment',value:undefined},
    {id:'loot',title:'Fence’s Shop',description:'Loot',value:number(state.inventory.reduce((sum,row)=>sum+row.qty,0)),label:'Items'},
    {id:'operations',title:'Planning Office',description:'Operations'},
  ];
  return <FacilityDistrict district="Crime" facilities={entries(facilities)} metrics={[{label:'Heat',value:`${number(state.heat)}/100`,warning:state.heat>=70,progress:state.heat/100},{label:'Energy',value:`${number(state.energy)}/${number(state.maxEnergy)}`},{label:'Dirty Money',value:fmt(state.dirty)}]} mode="Crime" notice={state.busted>Date.now()?'In Custody':undefined} {...props}/>;
}
export function LegalDistrict(props:Actions){
  const state=useGameStore(useShallow(s=>({trust:s.govTrust,debt:s.legalDebt,activeCase:s.activeLegalCase,audit:s.auditActive,auditAt:s.auditEndsAt,vault:s.legalVaultBalance,fronts:s.ownedFronts,alerts:s.legalNotifications,tax:s.taxBillAmount,taxDue:s.taxDueAt})));
  const unreadRows=state.alerts.filter(row=>!row.read),unread=unreadRows.length;
  // The shortcut names the newest unread alert instead of a bare "Needs attention".
  // Only warnings and dangers need the player; a 'Tax filing complete' must not turn the shortcut gold.
  const urgentRows=unreadRows.filter(row=>row.severity==='warning'||row.severity==='danger');
  const newest=urgentRows.reduce<typeof urgentRows[number]|undefined>((best,row)=>!best||row.t>best.t?row:best,undefined);
  const debtText=`${t('Legal debt')} ${fmt(state.debt)}`;
  const facilities:FacilityInfo[]=[
    {id:'overview',title:'Civic Office',description:'Overview',value:fmt(state.tax),label:'Tax due'},
    {id:'casework',title:'Courthouse',description:'Casework',value:fmt(state.debt),label:'Legal debt',attention:state.activeCase||state.debt>0?1:0,attentionText:state.activeCase?t('Active case'):state.debt>0?debtText:undefined},
    {id:'politics',title:'City Hall',description:'Politics',value:`${number(state.trust)}/100`,label:'Trust'},
    {id:'offshore',title:'Offshore Bank',description:'Offshore'},
    {id:'fronts',title:'Business Arcade',description:'Fronts',value:number(Object.keys(state.fronts).length),label:'Owned'},
    {id:'vault',title:'Vault',description:'Deposit',value:fmt(state.vault),label:'Protected',attention:state.audit?1:0,attentionText:state.audit?t('Active audit'):undefined,finishAt:state.audit?state.auditAt:undefined,activity:'Active audit'},
    {id:'alerts',title:'Alerts',description:'Alerts',value:number(unread),label:'Unread',attention:urgentRows.length,attentionText:newest?t(newest.title):undefined},
  ];
  return <FacilityDistrict district="Legal" facilities={entries(facilities)} metrics={[{label:'Trust',value:`${number(state.trust)}/100`,progress:state.trust/100},{label:'Vault',value:fmt(state.vault)},{label:'Alerts',value:number(unread),warning:urgentRows.length>0}]} mode="Legal Affairs" {...props}/>;
}
