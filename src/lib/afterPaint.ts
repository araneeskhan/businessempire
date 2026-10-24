/** Give the loading shell a paint before mounting expensive content. No fixed delay. */
export function afterPaint(callback:()=>void):()=>void{
  let cancelled=false,first:number|undefined,second:number|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  if(typeof requestAnimationFrame==='function')first=requestAnimationFrame(()=>{if(!cancelled)second=requestAnimationFrame(()=>{if(!cancelled)callback();});});
  else timer=setTimeout(()=>{if(!cancelled)callback();},0);
  return()=>{cancelled=true;if(first!==undefined)cancelAnimationFrame(first);if(second!==undefined)cancelAnimationFrame(second);if(timer!==undefined)clearTimeout(timer);};
}
