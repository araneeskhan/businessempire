import React from 'react';
import {useShallow} from 'zustand/react/shallow';
import {FacilityDistrict,type FacilityInfo} from './FacilityDistrict';
import {useGameStore} from '../../store/gameStore';
import {CITY_CAMPAIGN,cityDistrictName} from '../../data/cityLife';
import {LIVING_DISTRICTS,districtOwnedCount} from '../../data/livingDistricts';
import {WORLD_VENUES,type VenueId,type VenueSection} from '../../data/worldVenues';

export function LivingCityDistrict({onEnter,onList}:{onEnter:(id:string)=>void;onList:()=>void}){
  const state=useGameStore(useShallow(s=>({life:s.cityLife,owned:s.ownedProperties,local:s.livingDistricts})));
  const plans=Object.values(state.life.districts).filter(row=>row?.plan).length;
  const facilities:FacilityInfo[]=LIVING_DISTRICTS.map(rule=>{
    const identity=state.life.districts[rule.id],count=districtOwnedCount(state.owned,rule.id),work=identity?.planning??identity?.recovery,intervention=state.local[rule.id]?.activeProject;
    return{id:rule.id,title:cityDistrictName(state.life,rule.id),description:rule.subtitle,action:count?'Manage district':'Browse properties',
      value:String(count),label:'Properties',vacant:count===0,working:!!work||!!intervention,upgrading:!!work,finishAt:work?.dueAt??intervention?.completesAt,activity:work?'Under construction':'In progress',
      attention:state.local[rule.id]?.incident?1:0};
  });
  facilities.push(
    {id:'people',title:'People',description:'Follow your city story.',action:'People',value:`${state.life.campaign.chapter}/${CITY_CAMPAIGN.length}`,label:'Chronicle'},
    {id:'supply',title:'Supply',description:'Shape districts, meet contacts and connect your supply.',action:'Supply'},
    {id:'legacy',title:'Legacy',description:'The city journal',action:'Legacy',value:String(state.life.legacy.length),label:'Landmarks'},
  );
  return <FacilityDistrict district="City" facilities={facilities} onEnter={onEnter} onList={onList} mode="Districts"
    metrics={[{label:'Properties',value:String(LIVING_DISTRICTS.reduce((sum,row)=>sum+districtOwnedCount(state.owned,row.id),0))},
      {label:'Masterplans',value:`${plans}/${LIVING_DISTRICTS.length}`},{label:'Chronicle',value:`${state.life.campaign.chapter}/${CITY_CAMPAIGN.length}`}]} />;
}

export function TownSquareDistrict({onVenue,onChronicle,onOverview,onRewards}:{onVenue:(id:VenueId,section?:VenueSection)=>void;onChronicle:()=>void;onOverview:()=>void;onRewards:()=>void}){
  const state=useGameStore(useShallow(s=>({venues:s.worldVenues,bookings:s.venueBookings,match:s.stadiumMatch,career:s.engagementCareer,life:s.cityLife})));
  const facilities:FacilityInfo[]=WORLD_VENUES.map(rule=>{
    const development=state.venues[rule.id]?.project,booking=state.bookings.find(row=>row.venue===rule.id),match=rule.id==='stadium'&&!!state.match;
    return{id:rule.id,title:rule.name,description:rule.detail,action:match?'Resume':booking?'View':'Visit',value:String(state.venues[rule.id]?.level??0),label:'Level',
      working:!!booking||match,upgrading:!!development,finishAt:development?.completesAt??booking?.dueAt,activity:development?'Under construction':'In progress'};
  });
  facilities.push(
    {id:'chronicle',title:'Chronicle',description:'Follow your city story.',action:'People',value:`${state.life.campaign.chapter}/${CITY_CAMPAIGN.length}`,label:'Chapter'},
    {id:'noticeboard',title:'Operations',description:'Handle decisions and urgent business.',action:'Overview'},
    {id:'rewards',title:'Daily Spin',description:'Growth & rewards',action:'Open'},
  );
  const enter=(id:string)=>{const venue=WORLD_VENUES.find(row=>row.id===id);if(venue)onVenue(venue.id,venue.id==='stadium'&&state.match?'play':'manage');else if(id==='chronicle')onChronicle();else if(id==='rewards')onRewards();else if(id==='noticeboard')onOverview();};
  return <FacilityDistrict district="Square" facilities={facilities} onEnter={enter} onList={onOverview} mode="Command & community"
    metrics={[{label:'Community Host',value:`${Math.min(5,state.career.satisfiedEvents)}/5`,progress:state.career.satisfiedEvents/5},
      {label:'In progress',value:`${state.bookings.length}/2`},{label:'Venues',value:String(WORLD_VENUES.length)}]} />;
}
