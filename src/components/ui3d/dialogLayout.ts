export function dialogBodyLimit(windowHeight:number,requested:number,footerHeight:number,insetTop=0,insetBottom=0,headerHeight=64,outsidePadding=40){
  // Reserve the title/close row, frame extrusion and outside breathing room.
  return Math.max(48,Math.min(requested,windowHeight-insetTop-insetBottom-outsidePadding-headerHeight-24-footerHeight));
}
