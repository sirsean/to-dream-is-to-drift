import * as THREE from 'three';

// Dimensions and carrying frames reviewed against the original Drifter artwork.
// Lengths describe the named local axis, in metres, after uniform fitting. They
// preserve the size differences between pistols, shoulder tools and heavy kit.
// The rendered weapon geometry and source attachment records remain unchanged.
const shoulder=(length,axis='-x',slope=30,yaw=50)=>({style:'shoulder',length,axis,up:axis==='y'?'x':'y',slope,yaw,hand:[.40,1.46,-.05]});
const upright=(length,axis='-x',lean=12)=>({style:'upright',length,axis,up:axis==='y'?'-x':'y',lean,hand:[.36,1.44,.05]});
const cradle=(length,slope=22)=>({style:'two-handed',length,axis:'x',up:'y',slope,hand:[-.14,1.16,.27]});
const preserve=kind=>({style:'authored',kind});

export const weaponFits={
 'ball-claw':shoulder(0.95),
 'bolt-harp':shoulder(0.96),
 'candlestick':upright(0.39,'-x',12),
 'chainflicker':shoulder(1.02),
 'cove-carver':upright(0.4,'-x',16),
 'crab':shoulder(0.9),
 'cream-steamer':shoulder(0.99),
 'death-beam':shoulder(1.0),
 'everdull-snippies':shoulder(0.83),
 'faulks-icepick':shoulder(1.15),
 'flocker':shoulder(0.99),
 'heavy-spigot':shoulder(1.0),
 'hole-puncher':upright(0.36,'-x',-8),
 'hull-breacher-variant':shoulder(1.1),
 'hull-breacher':shoulder(1.12),
 'hull-hooker':upright(0.48,'-x',26),
 'kickback-bombshot':shoulder(0.95,'x',25),
 'prongseat':{...shoulder(0.95,'x',24),up:'-y'},
 'reef-sweeper':shoulder(0.78),
 'roulette':shoulder(1.04),
 'round-foot':shoulder(0.99),
 'seam-ripper':shoulder(0.98),
 'soaker':upright(0.4,'-x',3),
 'soapy':shoulder(1.15,'-x',38),
 'steady-hammer':shoulder(1.01),
 'straight-smile':shoulder(.95,'y',25),
 'the-fat-koltso':shoulder(1.08),
 'the-koltso':shoulder(1.08),
 'the-nozzle':upright(0.43,'-x',25),
 'the-shriek':shoulder(0.95),
 'the-slipper':shoulder(0.95),
 'the-spunker':shoulder(1.12),
 'thruster':shoulder(1.06),
 'trunker':shoulder(0.92),
 'wedge':shoulder(0.95,'-x',32),
 'nft-beastsbane':shoulder(1.12),
 'nft-bottle-juice':upright(0.3,'y',-28),
 'nft-cocoon':preserve('enclosed-body'),
 'nft-coil-gun':upright(0.64,'y',4),
 'nft-crystal-catcher':upright(0.48,'y',8),
 'nft-dead-beam':upright(0.64,'y',-15),
 'nft-detector':{...shoulder(0.68,'-x',2,15),style:'low',hand:[.26,1.23,.30]},
 'nft-freight-flinger':upright(0.48,'y',8),
 'nft-gilded-seam-ripper':shoulder(0.98),
 'nft-gold-plated-grappler':upright(0.48,'y',8),
 'nft-grand-entrance':upright(0.56,'y',0),
 'nft-hair-trigger':upright(0.28,'y',-8),
 'nft-mystery-bottle':upright(0.3,'y',-28),
 'nft-rapture':preserve('hand-gesture'),
 'nft-rigor-mortis':preserve('hand-gesture'),
 'nft-sash-strapper':upright(0.5,'y',24),
 'nft-scout':shoulder(.24,'-x',25),
 'nft-stampy':{style:'fist',length:.12,axis:'x',up:'y',slope:0,hand:[.34,1.43,.10]},
 'nft-the-amputator':upright(0.62,'y',-4),
 'nft-the-claimant':upright(0.42,'y',10),
 'nft-the-expat':upright(0.42,'y',10),
 'nft-the-holemaker':upright(0.62,'y',14),
 'nft-the-penetrator':upright(0.47,'y',22),
 'nft-the-purifier':shoulder(.34,'-x',30),
 'nft-the-surgeon':shoulder(0.98,'-x',38),
 'nft-tone-sceptre':cradle(0.9,30),
 'nft-ultrarange-sniper':cradle(1.2,20),
};

const axis=name=>new THREE.Vector3(name.endsWith('x')?1:0,name.endsWith('y')?1:0,name.endsWith('z')?1:0).multiplyScalar(name.startsWith('-')?-1:1);
export function weaponFit(id,bounds){
 const fit=weaponFits[id.replace(/^tools-weapons\//,'')];if(!fit||fit.style==='authored')return fit;
 const size=bounds.getSize(new THREE.Vector3()),dimension=size[fit.axis.slice(-1)];
 const source=axis(fit.axis),sourceUp=axis(fit.up),sourceNormal=source.clone().cross(sourceUp).normalize();
 sourceUp.copy(sourceNormal).cross(source).normalize();
 const right=new THREE.Vector3(Math.cos(THREE.MathUtils.degToRad(-25)),0,-Math.sin(THREE.MathUtils.degToRad(-25)));
 let direction,up;
 if(fit.style==='upright'){
  const lean=THREE.MathUtils.degToRad(fit.lean);direction=right.clone().multiplyScalar(Math.sin(lean)).add(new THREE.Vector3(0,Math.cos(lean),0));up=right.clone().negate();
 }else if(fit.style==='two-handed'||fit.style==='fist'){
  const slope=THREE.MathUtils.degToRad(fit.slope);direction=right.clone().multiplyScalar(Math.cos(slope)).add(new THREE.Vector3(0,Math.sin(slope),0));up=new THREE.Vector3(0,1,0);
 }else{
  const yaw=THREE.MathUtils.degToRad(fit.yaw),horizontal=new THREE.Vector3(-Math.cos(yaw),0,-Math.sin(yaw));
  const projected=Math.abs(horizontal.dot(right)),tilt=Math.atan(Math.tan(THREE.MathUtils.degToRad(fit.slope))*projected);
  direction=horizontal.multiplyScalar(Math.cos(tilt)).add(new THREE.Vector3(0,Math.sin(tilt),0));up=new THREE.Vector3(0,1,0);
 }
 const normal=direction.clone().cross(up).normalize();up.copy(normal).cross(direction).normalize();
 const sourceFrame=new THREE.Matrix4().makeBasis(source,sourceUp,sourceNormal),targetFrame=new THREE.Matrix4().makeBasis(direction,up,normal);
 const quaternion=new THREE.Quaternion().setFromRotationMatrix(targetFrame.multiply(sourceFrame.invert()));
 return {...fit,scale:fit.length/dimension,rotation:new THREE.Euler().setFromQuaternion(quaternion).toArray().slice(0,3).map(THREE.MathUtils.radToDeg)};
}
