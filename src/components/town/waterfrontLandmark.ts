import type { TownDestination } from '../../data/town';
import type { Mesh } from 'three';

type Block = (color: string, x: number, y: number, z: number, w: number, h: number, d: number) => Mesh;
type Drum = (color: string, x: number, y: number, z: number, r: number, h: number, segments?: number) => Mesh;

/** Facades face +Z. Everything shares the town's material cache and static mesh batches. */
export function buildWaterfrontLandmark(id: TownDestination, block: Block, drum: Drum, dark: boolean, dashboard = false) {
  const ivory = '#F5E4C5', brass = '#C79952', copper = '#BD694F', slate = '#354F58';
  const teal = '#397C79', glass = dark ? '#FFD38D' : '#79ADAF', brick = '#A35949';
  const stone = '#BEAE92', ink = '#2D4246';
  function pavilion(x: number, z: number, w: number, d: number, h: number, body: string, trim: string, base = .18) {
    block(body,x,base+h/2,z,w,h,d);
    block(trim,x,base+h,z,w+.16,.15,d+.16);
    block(glass,x,base+h*.55,z+d/2+.025,w*.82,h*.4,.05);
    block(glass,x-w/2-.025,base+h*.55,z,.05,h*.4,d*.78);
    for (const f of [-.3,0,.3]) block(body,x+w*f,base+h*.55,z+d/2+.065,.08,h*.44,.08);
  }
  function gable(x: number, y: number, z: number, w: number, d: number, rise: number, color: string) {
    const roof = drum(color,x,y+rise/3,z,1,d,3);
    roof.rotation.x = -Math.PI/2;
    roof.scale.set(w / Math.sqrt(3), 1, rise / 1.5);
    for (const face of [-1,1]) block(ivory,x,y-.016,z+face*d*.5,w,.09,.055);
  }
  function planter(x: number, y: number, z: number, w: number) {
    block('#B37F66',x,y,z,w,.15,.19);
    block('#82A369',x,y+.12,z,w*.9,.11,.16);
    for (const offset of [-.24,0,.24]) drum('#EAAC99',x+w*offset,y+.2,z,.055,.08,6);
  }
  function clock(x:number,y:number,z:number,r:number) {
    drum(brass,x,y,z,r,.1,20).rotation.x=Math.PI/2;
    drum(ivory,x,y,z+.07,r*.82,.06,20).rotation.x=Math.PI/2;
    block(ink,x,y+r*.2,z+.12,.045,r*.43,.03);
    block(ink,x+r*.14,y,z+.12,r*.3,.055,.03);
  }
  function sash(x: number, y: number, z: number, width: number, height: number) {
    block(stone,x,y,z,width+.12,height+.10,.09);
    block(glass,x,y+.012,z+.06,width,height,.065);
    block(ivory,x,y,z+.10,.04,height,.04);
    block(ivory,x,y-height/2,z+.1,width+.07,.045,.15);
  }
  function stairs(width:number,z:number) {
    for(let i=0;i<3;i++) block(stone,0,.13+i*.065,z-i*.2,width-i*.12,.16+i*.12,.33);
  }
  block('#A9A895',0,.035,0,4.35,.14,3.65);
  block('#DED4B9',0,.135,0,4.22,.1,3.52);
  switch(id) {
    case 'HQ':
      pavilion(0,0,3.4,2.2,1.35,ivory,teal);
      pavilion(0,-.22,1.8,1.6,1.9,ivory,brass,1.55);
      pavilion(0,-.22,1.2,1.14,1.02,teal,ivory,3.48);
      clock(0,4.03,.4,.39);
      for(const x of [-.79,.79]) block(brass,x,2.52,.61,.15,2.38,.18);
      drum(brass,0,4.98,-.22,.06,.95,8);
      stairs(1.6,1.63);
      if (dashboard) {
        gable(0,1.53,0,3.61,2.39,.53,teal);
        for (const x of [-1.53,1.53]) planter(x,.39,1.44,.58);
        for (const x of [-1.1,1.1]) {
          drum(stone,x,.82,1.28,.095,1.32,8);
          sash(x,1.02,1.14,.45,.53);
        }
        block(slate,0,.72,1.15,.68,1.02,.07);
        block(brass,0,5.31,-.22,.06,.86,.06);
        block(copper,.29,5.63,-.22,.55,.26,.055);
      }
      break;
    case 'Empire':
      // Two inhabited apartment wings share a street-level arcade.
      pavilion(-.68,-.13,1.78,2.12,3.25,copper,ivory);
      pavilion(.92,.19,1.33,1.86,2.27,ivory,teal);
      for(const y of [.96,1.79,2.62]) {
        block(glass,-.68,y,.95,1.45,.47,.08);
        block(ivory,-.68,y-.26,1.12,1.85,.11,.49);
        block(teal,-.68,y-.09,1.34,1.72,.18,.07);
      }
      block(teal,.92,1.18,1.42,1.55,.14,.74);
      if (dashboard) {
        gable(-.68,3.47,-.13,2.04,2.36,.57,copper);
        gable(.92,2.48,.19,1.58,2.12,.42,teal);
        block(stone,-1.18,4.13,-.59,.27,.73,.31);
        block(ivory,-1.18,4.53,-.59,.34,.11,.37);
        for (const y of [1.25,2.08,2.91]) {
          for (const x of [-1.13,-.26]) {
            sash(x,y,.988,.47,.54);
            block(copper,x-.30,y,.996,.12,.54,.063);
            block(copper,x+.30,y,.996,.12,.54,.063);
          }
        }
        for (const y of [.82,1.53,2.14]) sash(.92,y,1.155,.62,.36);
        block(teal,-.71,.56,1.29,.55,.79,.12);
        stairs(.62,1.75);
        for (const y of [.91,1.74,2.57]) planter(-.68,y,1.37,1.28);
        for (let i=0;i<5;i++) block(i%2?ivory:teal,.32+i*.29,1.2,1.41,.285,.07,.68).rotation.x=.18;
      } else drum('#849663',.96,2.65,.15,.38,.42,9);
      break;
    case 'Portfolio':
      // A circular savings bank, ringed with glazed clerestories.
      drum(stone,0,.35,0,1.63,.35,24);
      drum(teal,0,1.17,0,1.44,1.45,24);
      for(let i=0;i<12;i++) {
        const a=i*Math.PI/6;
        drum(ivory,Math.sin(a)*1.43,1.24,Math.cos(a)*1.43,.095,1.56,8);
      }
      drum(ivory,0,2.05,0,1.63,.24,24);
      drum(copper,0,2.28,0,1.24,.25,24);
      drum(brass,0,2.55,0,.78,.29,20);
      stairs(1.3,1.72);
      if (dashboard) {
        for (let i=0;i<6;i++) drum('#CB915B',0,2.48+i*.127,0,Math.sqrt(1-(i/6)**2)*1.20,.15,24);
        drum(brass,0,3.35,0,.13,.36,10);
        block(slate,0,.86,1.475,.68,1.04,.072);
        for (const x of [-1.44,1.44]) planter(x,.3,1.39,.45);
      }
      break;
    case 'Overview':
      // Open market hall with stalls either side of a public fountain.
      for(const x of [-1.3,1.3]) {
        block(stone,x,.62,-.22,.98,.83,2.15);
        for(const z of [-1.17,.73]) for(const dx of [-.48,.48]) block(ink,x+dx,1.17,z,.07,1.85,.07);
        for(let i=0;i<7;i++) block(i%2?ivory:x<0?copper:teal,x,2,-1.22+i*.33,1.29,.13,.34).rotation.z=x*.12;
        for(const z of [-.7,0,.5]) drum(z===0?'#D69048':'#749657',x,1.17,z,.23,.23,8);
      }
      drum(ivory,0,.44,.62,.61,.41,16);
      drum('#57ADB0',0,.66,.62,.5,.06,16);
      drum(brass,0,.99,.62,.12,.7,8);
      drum(ivory,0,1.26,.62,.31,.12,16);
      if (dashboard) {
        for (const x of [-1.42,1.42]) {
          for (let i=0;i<3;i++) {
            block(copper,x+.30,.31,-1.06+i*.17,.32,.24,.15);
            drum(i%2?brass:'#78925F',x+.30,.48,-1.06+i*.17,.085,.1,8);
          }
          block('#AF8663',x,.4,1.31,.86,.1,.29);
          block('#9A775A',x,.58,1.19,.86,.27,.063);
          for (const offset of [-.28,.28]) block(slate,x+offset,.27,1.31,.08,.26,.26);
        }
      }
      break;
    case 'Crime':
      pavilion(-.12,0,3.12,2.25,2.22,'#624E60',slate);
      for(const x of [-.42,0,.42]) block(copper,x,2.12,.89,.26,2.28-Math.abs(x),.66);
      block(ivory,-.12,1.47,1.34,2.7,.5,.55);
      for(const y of [1.24,1.71]) block(brass,-.12,y,1.37,2.84,.09,.65);
      for(const x of [-1.17,-.92,-.67,-.42,-.17,.08,.33,.58,.83,1.08]) drum('#FFCF89',x,1.49,1.63,.045,.06,6).rotation.x=Math.PI/2;
      block(ink,-.12,.74,1.19,1.22,.96,.1);
      if (dashboard) {
        block('#724B54',-.12,2.38,-.27,3.22,.23,1.93);
        block('#966273',-.12,2.56,-.27,2.13,.13,1.53);
        for (const x of [-1.1,1.08]) sash(x,1.94,1.14,.43,.40);
        for (const x of [-.84,-.64,.56,.76]) block('#B48556',x,.82,1.44,.06,1.20,.06);
        block('#E9AB6D',1.29,2.63,.7,.44,.28,.11);
      }
      break;
    case 'Legal':
      pavilion(0,-.35,3.35,1.74,2.04,ivory,brass);
      stairs(3.45,1.64);
      for(const x of [-1.27,-.43,.43,1.27]) {
        drum(stone,x,1.27,1,.16,1.84,10);
        drum(ivory,x,2.1,1,.23,.19,10);
      }
      block(teal,0,2.28,.78,3.58,.24,1.06);
      block(ivory,0,2.58,.65,2.47,.42,.82);
      clock(0,2.61,1.1,.24);
      if (dashboard) {
        gable(0,2.4,-.15,3.68,2.37,.64,teal);
        block(brass,0,2.69,1.04,.70,.52,.13);
        clock(0,2.71,1.13,.18);
        block(ink,0,.92,.56,.81,1.15,.052);
      }
      break;
    case 'Army':
      pavilion(-.55,.05,2.55,2.16,1.22,'#79856E',slate);
      block(teal,-.55,1.53,0,2.76,.18,2.25);
      for(const x of [.85,1.51]) for(const z of [-.8,-.1]) block(slate,x,1.37,z,.15,2.35,.15);
      pavilion(1.18,-.45,1.17,1.07,.67,slate,ivory,2.36);
      drum(brass,1.18,3.43,-.45,.05,.82,8);
      block(copper,1.44,3.67,-.45,.53,.26,.06);
      for(const x of [-1.25,-.56,.13]) block(stone,x,.4,1.34,.46,.43,.47);
      if (dashboard) {
        gable(-.55,1.53,.015,2.86,2.37,.52,'#697F6B');
        for (const x of [-1.82,1.97]) {
          for (let i=0;i<6;i++) block('#778477',x,.53,-1.43+i*.49,.105,.96,.075);
          for (const y of [.36,.73]) block('#778477',x,y,-.20,.1,.054,2.61);
        }
        for (const x of [-1.09,-.06]) sash(x,1.04,1.17,.46,.47);
        block(copper,-.53,1.29,1.22,.29,.24,.06);
      }
      break;
    case 'Industry':
      pavilion(-.52,.13,2.53,2.16,1.46,brick,slate);
      for(const x of [-1.35,-.52,.31]) {
        block(glass,x-.27,1.85,.13,.13,.48,2.12);
        block(teal,x,1.91,.13,.91,.14,2.25).rotation.z=-.4;
      }
      for(const z of [-.83,.13]) {
        drum(ivory,1.22,1.29,z,.47,2.17,14);
        for(const y of [.53,1.6,2.36]) drum(slate,1.22,y,z,.49,.09,14);
      }
      drum(copper,-1.46,2.1,-.94,.22,3.82,12);
      drum(ivory,-1.46,3.7,-.94,.23,.21,12);
      if (dashboard) {
        block(copper,-.53,.71,1.23,.95,1.06,.075);
        block(ink,-.53,.65,1.28,.73,.9,.045);
        for (const z of [-1.03,-.19,.65]) {
          block(slate,1.21,2.43,z,1.02,.09,.072);
          block(stone,1.71,1.13,z,.11,2.1,.091);
        }
        for (const x of [-1.56,1.36]) {
          block(brass,x,.42,1.38,.5,.42,.44);
          block(stone,x,.65,1.38,.53,.06,.47);
        }
      }
      break;
    case 'Transport':
      if (dashboard) {
        pavilion(-1.12,-.27,1.12,2.18,1.47,ivory,slate);
        const blue = '#5890A0', pale = '#9BC1C5';
        gable(-1.12,1.69,-.27,1.42,2.46,.46,blue);
        for (const x of [-.42,1.49]) for (const z of [-1.38,.65]) block(stone,x,1.01,z,.13,1.61,.13);
        for (let i=0;i<9;i++) {
          const a = (i-4)*Math.PI/15;
          block(i%2?blue:pale,.54+Math.sin(a)*1.0,1.3+Math.cos(a)*1.01,-.35,.23,.1,2.56).rotation.z=-a;
        }
        for (let i=0;i<11;i++) block('#A38E71',.52,.18,-1.66+i*.35,1.24,.08,.11);
        for (const x of [.21,.82]) block(slate,x,.226,.12,.044,.056,3.59);
        block(ink,.52,.38,.58,.83,.31,1.47);
        block(teal,.52,.85,.19,.78,.82,.65);
        block(pale,.52,1.29,.19,.89,.12,.77);
        block(glass,.52,.99,.54,.49,.25,.034);
        drum(teal,.52,.68,.76,.29,.57,11).rotation.x=Math.PI/2;
        drum(brass,.52,.74,1.07,.096,.065,8).rotation.x=Math.PI/2;
        for (const x of [.1,.93]) for (const z of [.15,.86]) drum(slate,x,.36,z,.16,.1,9).rotation.z=Math.PI/2;
        block(brass,-1.22,.62,1.29,.24,.89,.22);
        block(ink,-1.22,.81,1.41,.13,.13,.036);
        clock(-1.12,1.84,.92,.23);
        for (const x of [-1.52,-.78]) sash(x,1.05,.86,.32,.42);
        for (const [x,z,c] of [[-1.46,1.25,'#B56E51'],[1.54,1.3,'#A99754']] as const) {
          block(c,x,.35,z,.51,.38,.65);
          for (const dx of [-.18,.18]) block(ivory,x+dx,.35,z+.34,.036,.36,.026);
        }
        break;
      }
      pavilion(-1.17,-.15,1.2,2.25,1.55,copper,ivory);
      for(const z of [-1.18,1.17]) block(slate,.53,1.12,z,.12,1.86,.12);
      block(teal,.52,2.05,0,1.68,.18,3.15).rotation.z=-.13;
      for(const x of [.32,.88]) block(slate,x,.23,0,.07,.09,3.45);
      for(const z of [-.84,.47]) {
        block('#C99849',.6,.58,z,.86,.67,1.23);
        block(glass,.6,.72,z+.62,.65,.26,.05);
        block(ivory,.6,.94,z,.86,.13,1.19);
      }
      clock(-1.17,1.91,1.08,.31);
      break;
    case 'Markets':
      pavilion(0,.12,3.27,1.98,1.28,ivory,copper);
      for(const [x,h] of [[-.97,1.37],[0,2.14],[.97,2.94]]) {
        pavilion(x,-.2,.84,1.29,h,teal,brass,1.51);
        block(glass,x,1.51+h*.51,.49,.48,h*.82,.05);
      }
      block(slate,0,1.12,1.19,2.96,.37,.18);
      for(let i=0;i<6;i++) block(i<3?brass:'#9BB899',-1.12+i*.45,1.09+(i%3)*.043,1.3,.29,.075,.04);
      if (dashboard) {
        for(const [x,h] of [[-.97,1.37],[0,2.14],[.97,2.94]]) {
          for(let y=1.76;y<1.51+h;y+=.34) block(ivory,x,y,.565,.75,.055,.087);
          block(slate,x,1.53+h,-.2,.75,.18,1.14);
        }
        block(brass,.97,4.76,-.2,.065,.54,.064);
      }
      break;
  }
}
