import {enrollWorldEstate,readAtlasPlayers,readAtlasRegion,searchAtlas} from './world';
const mockRpc=jest.fn();
jest.mock('./supabase',()=>({supabase:{rpc:(...args:any[])=>({abortSignal:()=>mockRpc(...args)})}}));
beforeEach(()=>mockRpc.mockReset().mockResolvedValue({data:{},error:null}));
it('uses global keyset cursors rather than sending an unbounded player list request',async()=>{
  const cursor={world_id:2,x:7,y:8};await readAtlasPlayers(cursor);
  expect(mockRpc).toHaveBeenCalledWith('world_atlas_players',{after_world:2,after_x:7,after_y:8});
});
it('falls back honestly to the existing world-scoped directory when the new migration is absent',async()=>{
  mockRpc.mockResolvedValueOnce({data:null,error:{code:'PGRST202'}}).mockResolvedValueOnce({data:{estates:[],has_more:false},error:null});
  expect(await readAtlasPlayers(null,24)).toEqual({estates:[],has_more:false,scope:'world',next_cursor:null});
  expect(mockRpc).toHaveBeenLastCalledWith('world_players',{page_offset:24,page_size:24});
});
it('does not disguise permission or validation failures as an old-server fallback',async()=>{
  mockRpc.mockResolvedValue({data:null,error:{code:'42501',message:'Denied'}});
  await expect(readAtlasPlayers(null)).rejects.toThrow('Denied');expect(mockRpc).toHaveBeenCalledTimes(1);
});
it('supports protected sign-in enrollment, cross-world regions and global name searches',async()=>{
  await enrollWorldEstate();expect(mockRpc).toHaveBeenLastCalledWith('world_enroll_self',{});
  const bounds={min_x:1,min_y:2,max_x:10,max_y:11};await readAtlasRegion(2,bounds);
  expect(mockRpc).toHaveBeenLastCalledWith('world_atlas_region',{target_world:2,...bounds});
  await searchAtlas(' Alice ');expect(mockRpc).toHaveBeenLastCalledWith('world_atlas_search',{query_text:'Alice'});
});
