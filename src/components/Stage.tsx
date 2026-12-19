import { useEffect, useRef, useState } from 'react';
import { DriftStage, type Motion } from '../engine/stage';
import type { Drifter } from '../types';
import { Icon } from './Icons';

export default function Stage({equipmentId,token}:{equipmentId?:string;token?:Drifter}) {
  const host=useRef<HTMLDivElement>(null),stage=useRef<DriftStage|null>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[mode,setMode]=useState<Motion>('still'),[playing,setPlaying]=useState(false);
  useEffect(()=>{
    setReady(false);setError('');setMode('still');setPlaying(false);
    try {
      const instance=new DriftStage(host.current!,token?{kind:'drifter',token}:{kind:'equipment',id:equipmentId!},{ready:()=>setReady(true),error:setError});stage.current=instance;
      if(import.meta.env.DEV)(window as any).__driftStage=Object.assign(()=>instance.getState(),{seek:(seconds:number)=>instance.setReviewTime(seconds)});
      return()=>{stage.current=null;instance.dispose();};
    } catch {setError('3D is unavailable in this browser. The original artwork is still here.');}
  },[equipmentId,token?.id,attempt]);
  function changeMotion(next:Motion){setMode(next);const play=next!=='still'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;setPlaying(play);stage.current?.setMotion(next,play);}
  return <section className="model-panel" aria-label="Interactive 3D model">
    <div className="panel-heading"><span><span className="signal-dot"/>3D view</span><span className="panel-corner">{ready?'MODEL ONLINE':'LINKING'}</span></div>
    <div className="model-host" ref={host} tabIndex={0} role="application" aria-label="3D model. Drag to orbit, scroll to zoom. Use arrow keys to rotate, plus and minus to zoom, R to reset." onKeyDown={e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','=','r','R'].includes(e.key))e.preventDefault();if(e.key==='ArrowLeft')stage.current?.rotate(-1);if(e.key==='ArrowRight')stage.current?.rotate(1);if(['ArrowUp','+','='].includes(e.key))stage.current?.zoom(1);if(['ArrowDown','-'].includes(e.key))stage.current?.zoom(-1);if(e.key.toLowerCase()==='r')stage.current?.reset();}}/>
    {!ready&&!error&&<div className="model-message" role="status"><span className="loader-ring"/><span>Assembling {token?'Drifter':'equipment'}…</span></div>}
    {error&&<div className="model-message model-error" role="alert"><Icon name="cube" size={32}/><p>{error}</p><button className="small-button" onClick={()=>setAttempt(n=>n+1)}>Reload model</button></div>}
    {ready&&<div className="stage-overlay"><span>DRAG TO ORBIT · SCROLL TO ZOOM</span><span>01 / LIVE</span></div>}
    <div className="stage-toolbar">
      {token?<div className="motion-picker" aria-label="Animation">{([['still','Standing'],['idle','Idle'],['walk','Walk']] as const).map(([value,label])=><button key={value} className={mode===value?'active':''} aria-pressed={mode===value} disabled={!ready} onClick={()=>changeMotion(value)}>{label}</button>)}</div>:<span className="eyebrow">FIELD INSPECTION</span>}
      <div className="stage-actions">{token&&mode!=='still'&&<button className="small-button" disabled={!ready} onClick={()=>{setPlaying(!playing);stage.current?.setPlaying(!playing);}}>{playing?'Pause':'Play'}</button>}<button className="icon-button" disabled={!ready} aria-label="Zoom in" onClick={()=>stage.current?.zoom(1)}>+</button><button className="icon-button" disabled={!ready} aria-label="Zoom out" onClick={()=>stage.current?.zoom(-1)}>−</button><button className="icon-button" disabled={!ready} aria-label="Reset view" title="Reset view" onClick={()=>stage.current?.reset()}><Icon name="reset"/></button></div>
    </div>
  </section>;
}
