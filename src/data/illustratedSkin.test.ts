import { EMBLEM_IDS, emblemCell, GLYPH_EMBLEMS, screenEmblem } from './illustratedSkin';
import { materials, themes, inkFor } from '../theme/skin';

function luminance(hex: string): number {
  const rgb = hex.match(/[a-f0-9]{2}/gi)!.map(value => parseInt(value, 16) / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}
function contrast(a: string, b: string): number {
  const values = [luminance(a), luminance(b)].sort((a,b) => b-a);
  return (values[0] + .05) / (values[1] + .05);
}

it.each(['blue','green','red','purple','slate','teal','gold','orange','indigo']as const)('keeps %s button labels readable at both gradient stops',name=>{
  const material=materials[name];
  for(const background of material.face){
    const lit=material.tone==='dark'?'#'+background.slice(1).match(/../g)!.map(value=>Math.round(parseInt(value,16)*.88+255*.12).toString(16).padStart(2,'0')).join(''):background;
    expect(contrast(material.ink,lit)).toBeGreaterThanOrEqual(4.5);
  }
});

it('keeps every painted emblem in a unique bounded atlas cell', () => {
  const cells = EMBLEM_IDS.map(name => emblemCell(name));
  expect(cells).toHaveLength(16);
  expect(new Set(cells.map(cell => `${cell.column},${cell.row}`)).size).toBe(16);
  for (const cell of cells) { expect(cell.column).toBeGreaterThanOrEqual(0); expect(cell.column).toBeLessThan(4); expect(cell.row).toBeLessThan(4); }
  for (const name of Object.values(GLYPH_EMBLEMS)) expect(EMBLEM_IDS).toContain(name);
});

it.each(['Your Empire','Portfolio','Empire HQ','Crime','Army Command','Legal Affairs','Settings','Language','World','Notifications'])(
  'gives %s a consistent illustrated identity', title => { expect(screenEmblem(title)).toBeDefined(); });

it.each(['light','dark'] as const)('preserves readable ledger text in the %s skin', name => {
  const theme = themes[name], panel = materials[theme.panel];
  for (const background of panel.face) {
    expect(contrast(panel.ink, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(inkFor(panel.tone).muted, background)).toBeGreaterThanOrEqual(4.5);
  }
  expect(panel.finish).toBe(name === 'light' ? 'vellum' : 'carved');
});
