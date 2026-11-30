import { INDUSTRY_FACILITIES } from './industry';
import { nextIndustryStep,industryFactoryLot,industryBatchProgress,industryAppearanceKey,industryPosition,industryRotation,type IndustryLot } from './industryDistrict';

const foundry=INDUSTRY_FACILITIES[0];
const make=(status:IndustryLot['status']='running'):IndustryLot=>({id:foundry.id,name:foundry.name,kind:'factory',status,level:1,progressMs:3000,cycleMs:10000,snapshotAt:100000});
it('derives unlock, operating and supply states from the existing production rules',()=>{
  const facility={level:1,active:true,route:'domestic' as const};
  expect(industryFactoryLot(foundry,undefined,{},150,0,1,100000).status).toBe('locked');
  expect(industryFactoryLot(foundry,undefined,{},150,0,20,100000).status).toBe('unbuilt');
  expect(industryFactoryLot(foundry,{...facility,active:false},{iron_ore:2},150,2,1,100000).status).toBe('paused');
  expect(industryFactoryLot(foundry,facility,{},150,0,20,100000).status).toBe('inputs');
  expect(industryFactoryLot(foundry,facility,{iron_ore:2},150,151,20,100000).status).toBe('storage');
  expect(industryFactoryLot(foundry,facility,{iron_ore:2},150,2,1,100000).status).toBe('running');
});
it('interpolates only running batches, bounds stale snapshots and never completes production',()=>{
  expect(industryBatchProgress(make(),101000)).toEqual({progress:.4,seconds:6,time:'0:06'});
  expect(industryBatchProgress(make(),999999)).toEqual({progress:.5,seconds:5,time:'0:05'});
  for(const status of ['paused','inputs','storage','locked','unbuilt'] as const)expect(industryBatchProgress(make(status),999999).progress).toBe(.3);
  expect(industryBatchProgress({...make(),progressMs:12000},101000)).toEqual({progress:1,seconds:0,time:'0:00'});
  expect(industryBatchProgress(make(),90000).progress).toBe(.3);
});
it('keeps sites stable and avoids rebuilding geometry for every production tick',()=>{
  const a=make(),key=industryAppearanceKey([a]);
  expect(industryAppearanceKey([{...a,progressMs:9000,snapshotAt:110000}])).toBe(key);
  expect(industryAppearanceKey([{...a,status:'paused'}])).not.toBe(key);
  expect(industryAppearanceKey([{...a,level:2}])).not.toBe(key);
  const warehouse:IndustryLot={...a,id:'warehouse',kind:'warehouse',status:'warehouse',occupied:0,capacity:100};
  expect(industryAppearanceKey([{...warehouse,occupied:30}])).not.toBe(industryAppearanceKey([warehouse]));
  const ids=[...INDUSTRY_FACILITIES.map(site=>site.id),'warehouse','projects'];
  expect(new Set(ids.map(id=>JSON.stringify(industryPosition(id)))).size).toBe(11);
  expect(new Set(ids.map(industryRotation)).size).toBeGreaterThan(7);
  const point=industryPosition('foundry');point[0]=999;expect(industryPosition('foundry')[0]).not.toBe(999);
});

describe('nextIndustryStep', () => {
  const f = (id: string, status: IndustryLot['status'], kind: IndustryLot['kind'] = 'factory'): IndustryLot =>
    ({ id, name: id, kind, status, level: 0, progressMs: 0, cycleMs: 1, snapshotAt: 0 });
  it('puts a blocked line first, then a paused one, then the first factory to build', () => {
    expect(nextIndustryStep([f('a', 'unbuilt'), f('b', 'paused'), f('c', 'storage')])).toEqual({ lot: expect.objectContaining({ id: 'c' }), kind: 'blocked' });
    expect(nextIndustryStep([f('a', 'unbuilt'), f('b', 'paused')])).toEqual({ lot: expect.objectContaining({ id: 'b' }), kind: 'paused' });
    expect(nextIndustryStep([f('a', 'locked'), f('b', 'unbuilt'), f('c', 'running')])).toEqual({ lot: expect.objectContaining({ id: 'b' }), kind: 'build' });
  });
  it('never suggests locked factories, the warehouse or projects', () => {
    expect(nextIndustryStep([f('a', 'locked'), f('w', 'warehouse', 'warehouse'), f('p', 'projects', 'projects'), f('r', 'running')])).toBeNull();
  });
});
