import type { TownDestination } from './town';

export const DISTRICT_COLORS:Record<TownDestination,readonly [string,string]>={
  Empire:['#DFE9DE','#192D28'],Portfolio:['#DFEAE7','#172D30'],HQ:['#E6EADB','#243028'],
  Crime:['#E8E2E7','#2C252E'],Legal:['#E2E9DD','#1F2E2B'],Army:['#E3E7DD','#292F27'],Overview:['#E3EADD','#213229'],
  Industry:['#E4E7DA','#302D23'],Transport:['#DDEAE4','#1C302A'],Markets:['#E9E5D7','#302D22'],
};
