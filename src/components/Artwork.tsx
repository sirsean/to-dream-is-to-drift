import { useState } from 'react';
import { Icon } from './Icons';

export function Artwork({src,alt,className='',onClick,loading='lazy'}:{src:string;alt:string;className?:string;onClick?:()=>void;loading?:'lazy'|'eager'}) {
  const [failed,setFailed]=useState(false);
  return <div className={'artwork '+className+(onClick?' interactive':'')}>
    {failed?<div className="image-unavailable"><Icon name="image" size={30}/><span>Image unavailable</span><button className="text-button" onClick={e=>{e.preventDefault();setFailed(false);}}>Retry</button></div>:<img src={src} alt={alt} loading={loading} decoding="async" onError={()=>setFailed(true)} onClick={onClick}/>}
    {onClick&&!failed&&<button className="expand-image" onClick={onClick} aria-label={'Enlarge '+alt}><Icon name="expand" size={16}/></button>}
  </div>;
}
