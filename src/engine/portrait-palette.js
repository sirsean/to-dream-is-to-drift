// Match source fill colours without bleaching the black drawing ink.
export function recolorPortraitPixels(pixels,kind,hairStyle,basePalette,targetPalette,hairFillMode){
 const scalp=kind==='hair'&&hairStyle==='buzz';
 const channels=scalp?['skin','hair']:[kind];
 for(let i=0;i<pixels.length;i+=4){
  const original=[pixels[i],pixels[i+1],pixels[i+2]];let occupied=0;
  for(const channel of channels){
   const base=basePalette?.[channel],target=targetPalette?.[scalp&&channel==='skin'&&hairFillMode==='solid-crop'?'hair':channel];if(!base||!target)continue;
   const hair=channel==='hair',darkFill=hair&&Math.max(...base)>1&&Math.max(...base)<16;
   if(hair&&!darkFill&&Math.max(...original)<Math.max(16,Math.max(...base)*.55))continue;
   const distance=Math.max(...base.map((v,j)=>Math.abs(original[j]-v)));
   const weight=(darkFill?(distance<=1?1:0):Math.max(0,Math.min(1,((hair?35:55)-distance)/(hair?20:30))))*(1-occupied);
   if(channel==='skin')occupied=weight;
   for(let j=0;j<3;j++)pixels[i+j]=Math.max(0,Math.min(255,pixels[i+j]+(target[j]-base[j])*weight));
  }
 }
 return pixels;
}
