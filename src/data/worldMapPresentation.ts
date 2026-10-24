import {WORLD_TILE,type WorldEstate} from './world';
import {clamp,type MapPoint} from './worldCamera';

export interface EstateMapPresentation {scale:number;label:boolean;left:number;top:number;width:number;height:number;}
/** Player landmarks stay larger than ambient houses; nearby players share limited label space. */
export function estateMapPresentation(estates:readonly WorldEstate[],zoom:number,selected:string|null){
  const grid=new Map<string,WorldEstate[]>(),result=new Map<string,EstateMapPresentation>();
  for(const estate of estates){const key=`${Math.floor(estate.x)}:${Math.floor(estate.y)}`,bucket=grid.get(key)??[];bucket.push(estate);grid.set(key,bucket);}
  const names:MapPoint[]=[],cell=WORLD_TILE*zoom;
  const ordered=[...estates].sort((a,b)=>Number(b.player_code===selected)-Number(a.player_code===selected)||Number(b.mine)-Number(a.mine)||a.y-b.y||a.player_code.localeCompare(b.player_code));
  for(const estate of ordered){
    let nearest=Infinity;
    for(let y=Math.floor(estate.y)-2;y<=Math.floor(estate.y)+2;y++)for(let x=Math.floor(estate.x)-2;x<=Math.floor(estate.x)+2;x++){
      for(const other of grid.get(`${x}:${y}`)??[])if(other.player_code!==estate.player_code)nearest=Math.min(nearest,Math.hypot(other.x-estate.x,other.y-estate.y));
    }
    const natural=clamp(zoom*1.4,.9,1.5),scale=Math.min(natural,Math.max(.68,nearest*cell/91));
    const point={x:estate.x*cell,y:estate.y*cell+42*scale};
    const label=estate.mine||estate.player_code===selected||!names.some(other=>Math.abs(other.x-point.x)<118&&Math.abs(other.y-point.y)<28);
    if(label)names.push(point);
    const width=Math.max(44,Math.min(104*scale,nearest*cell*.94)),top=-67*scale,height=117*scale+(label?20:0);
    result.set(estate.player_code,{scale,label,left:-width/2,top,width,height});
  }
  return result;
}
export function estateMapName(estate:Pick<WorldEstate,'empire_name'|'username'>,limit=20){
  const letters=Array.from(estate.empire_name?.trim()||estate.username);
  return letters.length>limit?`${letters.slice(0,Math.max(1,limit-3)).join('')}...`:letters.join('');
}

export interface DragSample extends MapPoint {time:number;vx:number;vy:number;}
export function sampleMapDrag(previous:DragSample,point:MapPoint,time:number):DragSample{
  const dt=time-previous.time;
  if(dt<=0||dt>120)return {...point,time,vx:0,vy:0};
  const weight=1-Math.exp(-dt/32);
  return {...point,time,vx:previous.vx+(clamp((point.x-previous.x)/dt,-3,3)-previous.vx)*weight,
    vy:previous.vy+(clamp((point.y-previous.y)/dt,-3,3)-previous.vy)*weight};
}
