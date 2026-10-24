export function dialogBodyLimit(windowHeight:number,requested:number,footerHeight:number,insetTop=0,insetBottom=0,headerHeight=64){
  // Reserve the title/close row, frame extrusion and outside breathing room.
  return Math.max(48,Math.min(requested,windowHeight-insetTop-insetBottom-40-headerHeight-24-footerHeight));
}
