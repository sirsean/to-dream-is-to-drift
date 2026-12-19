import { useEffect, useRef } from 'react';
import { Icon } from './Icons';

export type LightboxImage={src:string;label:string;kind?:string};
export function Lightbox({images,index,onIndex,onClose}:{images:LightboxImage[];index:number;onIndex:(n:number)=>void;onClose:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=dialog.current!;el.showModal();const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous;el.close();};},[]);
  const step=(n:number)=>onIndex((index+n+images.length)%images.length);
  return <dialog ref={dialog} className="lightbox" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}} onKeyDown={e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1);}} aria-label="Image viewer">
    <div className="lightbox-top"><div><span className="eyebrow">{images[index].kind||'Original artwork'}</span><h2>{images[index].label}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close image"><Icon name="close" size={24}/></button></div>
    <div className="lightbox-image"><img src={images[index].src} alt={images[index].label}/></div>
    <div className="lightbox-bottom"><button className="small-button" onClick={()=>step(-1)} disabled={images.length<2}><Icon name="back"/>Previous</button><span>{String(index+1).padStart(2,'0')} / {String(images.length).padStart(2,'0')}</span><button className="small-button" onClick={()=>step(1)} disabled={images.length<2}>Next<Icon name="arrow"/></button></div>
  </dialog>;
}
