import { visibleTownLabels } from './townLabels';

it('avoids overlap and discards offscreen labels rather than piling them at the edge', () => {
  const labels = visibleTownLabels([
    { destination:'HQ',x:100,y:150 }, { destination:'Empire',x:110,y:155 },
    { destination:'Army',x:200,y:300 }, { destination:'Legal',x:-200,y:180 },
  ], 320, 600, 100, 80);
  expect(labels.map(label=>label.destination)).toEqual(['HQ','Army']);
  expect(visibleTownLabels([{destination:'HQ',x:100,y:150},{destination:'Empire',x:110,y:155}],320,600,100,80,'Empire').map(label=>label.destination)).toEqual(['Empire']);
});
