// Source-qualified fitting moves hair inside the opening without moving anatomy.
export function fitTempleVertex(x,y,z,fit){
 const clamp=n=>Math.max(0,Math.min(1,n));
 const w=clamp((Math.abs(x)-.04)/.025)*clamp((y-.005)/.03)*clamp((.155-y)/.035)*clamp((z+.025)/.04);
 return [x-Math.sign(x)*(fit.inset||0)*w,y-(fit.lower||0)*w,z+(fit.forward||0)*w];
}
