import {estateMapName,estateMapPresentation,sampleMapDrag} from './worldMapPresentation';
import type {WorldEstate} from './world';
const estate=(code:string,x:number,y:number,mine=false)=>({player_code:code,x,y,mine,empire_name:code,username:code} as WorldEstate);
it('keeps isolated player empires prominent at minimum zoom instead of miniature scenery size',()=>{
 for(const zoom of [.65,.8,1,1.7]){const layout=estateMapPresentation([estate('a',20,20)],zoom,null).get('a')!;expect(layout.scale).toBeGreaterThanOrEqual(.9);expect(layout.width).toBeGreaterThanOrEqual(44);expect(layout.label).toBe(true);}
});
it('bounds adjacent landmarks and gives home and selected names priority',()=>{
 const rows=[estate('a',20,20),estate('home',21,20,true),estate('b',20,21),estate('picked',21,21)];
 const layout=estateMapPresentation(rows,.8,'picked');expect(layout.get('home')!.label).toBe(true);expect(layout.get('picked')!.label).toBe(true);
 expect([...layout.values()].filter(row=>row.label).length).toBeLessThan(rows.length);
 for(const row of layout.values()){expect(row.scale).toBeGreaterThanOrEqual(.68);expect(row.width).toBeGreaterThanOrEqual(44);expect(row.width).toBeLessThan(58);}
 expect(estateMapPresentation([...rows].reverse(),.8,'picked')).toEqual(layout);
});
it('preserves public names and truncates complete Unicode codepoints',()=>{
 expect(estateMapName({username:'Alex',empire_name:'My Empire'})).toBe('My Empire');expect(estateMapName({username:'Alex',empire_name:'  '})).toBe('Alex');
 expect(Array.from(estateMapName({username:'Test',empire_name:'城'.repeat(30)},15))).toHaveLength(15);
});
it('smooths drag velocity and discards stale or invalid time samples',()=>{
 const start={x:0,y:0,time:1000,vx:0,vy:0},a=sampleMapDrag(start,{x:16,y:0},1016),b=sampleMapDrag(a,{x:32,y:0},1032);
 expect(a.vx).toBeGreaterThan(0);expect(a.vx).toBeLessThan(1);expect(b.vx).toBeGreaterThan(a.vx);expect(b.vy).toBe(0);
 expect(sampleMapDrag(b,{x:32,y:0},1500).vx).toBe(0);expect(sampleMapDrag(b,{x:32,y:0},1032).vx).toBe(0);
});
