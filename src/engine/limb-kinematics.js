import * as THREE from 'three';

// Reaching across the chest needs a forward elbow bend. A lateral-only pole
// folds the inner sleeve into the torso even when the hand is in clear space.
export function armBendPole(side,hand){
 const forward=THREE.MathUtils.smoothstep(hand.z,.12,.28);
 return new THREE.Vector3((side==='left'?1:-1)*.52,1.10,.025+.62*forward);
}

// A two-segment limb with a stable bend plane and fixed segment lengths.
export function solveLimb(origin,target,upperLength,lowerLength,pole){
 const axis=target.clone().sub(origin),requested=axis.length();
 if(requested<1e-8)axis.set(0,-1,0);else axis.divideScalar(requested);
 const distance=THREE.MathUtils.clamp(requested,Math.abs(upperLength-lowerLength)+1e-6,upperLength+lowerLength-1e-6);
 const along=(upperLength**2-lowerLength**2+distance**2)/(2*distance);
 const height=Math.sqrt(Math.max(0,upperLength**2-along**2));
 const bend=pole.clone().sub(origin);bend.addScaledVector(axis,-bend.dot(axis));
 if(bend.lengthSq()<1e-10){bend.set(0,0,1);bend.addScaledVector(axis,-bend.dot(axis));if(bend.lengthSq()<1e-10)bend.set(1,0,0);}
 bend.normalize();
 return {joint:origin.clone().addScaledVector(axis,along).addScaledVector(bend,height),
  end:origin.clone().addScaledVector(axis,distance)};
}

export function walkFoot(cycle,{stride=.19,lift=.135,pitchScale=1,natural=false}={}){
 const u=((cycle%1)+1)%1,stance=.6;
 const ease=t=>THREE.MathUtils.smootherstep(t,0,1);
 if(u<stance){const t=u/stance;return {z:THREE.MathUtils.lerp(stride,-stride,natural?t:ease(t)),lift:0,
  pitch:(-.10*(1-ease(t/.2))+.14*ease((t-.8)/.2))*pitchScale,stance:true};}
 const t=(u-stance)/(1-stance);
 // Match stance velocity at toe-off and landing. Lift the heel early, while
 // the foot is still behind the body, then extend the knee into heel strike.
 const swingVelocity=-2*stride*(1-stance)/stance;
 const z=natural?-stride+(2*stride-swingVelocity)*ease(t)+swingVelocity*t:THREE.MathUtils.lerp(-stride,stride,ease(t));
 const clearance=natural?(t/.25)**3*((1-t)/.75)**9:Math.sin(Math.PI*t)**1.4;
 const dip=Math.sin(Math.PI*t);
 return {z,lift:lift*clearance,
  pitch:(THREE.MathUtils.lerp(.14,-.10,ease(t))-.18*(natural?dip*dip:dip))*pitchScale,stance:false};
}
