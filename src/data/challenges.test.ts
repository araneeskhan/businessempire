import {activeChallengeFor} from './challenges';

it('finds the correct saved baseline even when daily records are reordered',()=>{
  const rows=[{defId:'second',startValue:200,claimed:false},{defId:'first',startValue:10,claimed:false}];
  expect(activeChallengeFor('first',rows)?.startValue).toBe(10);
  expect(activeChallengeFor('second',rows)?.startValue).toBe(200);
  expect(activeChallengeFor('missing',rows)).toBeUndefined();
});
