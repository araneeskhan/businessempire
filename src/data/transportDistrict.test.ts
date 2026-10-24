import {transportPosition,transportAppearanceKey,type TransportLot} from './transportDistrict';
const lot:TransportLot={id:'taxi',name:'Taxi Cab',category:'road',count:1,level:0,locked:false,seized:false,working:false};
it('keeps each fleet in its own stable facility',()=>{
 expect(transportPosition('taxi')[0]).toBeLessThan(0);expect(transportPosition('taxi')[1]).toBeGreaterThan(0);
 expect(transportPosition('commuter_rail')[1]).toBeLessThan(0);expect(transportPosition('airline')[0]).toBeGreaterThan(0);
 expect(transportPosition('cargo_ship')[1]).toBeGreaterThan(0);
 expect(transportPosition('taxi')).not.toBe(transportPosition('taxi'));
});
it('caps visible vehicle copies and ignores countdown ticks when rendering models',()=>{
 expect(transportAppearanceKey([{...lot,count:3}])).toBe(transportAppearanceKey([{...lot,count:50000}]));
 expect(transportAppearanceKey([{...lot,completesAt:100}])).toBe(transportAppearanceKey([{...lot,completesAt:200}]));
 for(const change of [{level:1},{locked:true},{seized:true},{working:true}])expect(transportAppearanceKey([{...lot,...change}])).not.toBe(transportAppearanceKey([lot]));
});
