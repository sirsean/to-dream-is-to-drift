import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react';

const eventName='drift:navigate';
export function navigate(to: string, replace=false, preserveScroll=false) {
  sessionStorage.setItem('scroll:'+location.pathname+location.search,String(scrollY));
  history[replace?'replaceState':'pushState']({preserveScroll},'',to);
  window.dispatchEvent(new Event(eventName));
  if(!preserveScroll)window.scrollTo({top:0,behavior:'instant'});
}
export function useRoute() {
  const [route,setRoute]=useState(()=>({pathname:location.pathname,params:new URLSearchParams(location.search)}));
  useEffect(()=>{
    history.scrollRestoration='manual';
    const update=()=>setRoute({pathname:location.pathname,params:new URLSearchParams(location.search)});
    const pop=()=>{update();const top=Number(sessionStorage.getItem('scroll:'+location.pathname+location.search)||0);setTimeout(()=>window.scrollTo({top,behavior:'instant'}),100);};
    window.addEventListener(eventName,update);window.addEventListener('popstate',pop);
    return()=>{window.removeEventListener(eventName,update);window.removeEventListener('popstate',pop);};
  },[]);
  return route;
}
export function Link({href='',onClick,children,...props}:AnchorHTMLAttributes<HTMLAnchorElement>) {
  const click=(event:MouseEvent<HTMLAnchorElement>)=>{onClick?.(event);if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||props.target)return; if(href.startsWith('/')){event.preventDefault();navigate(href);}};
  return <a href={href} onClick={click} {...props}>{children}</a>;
}
export function setParam(params: URLSearchParams,key:string,value:string,base=location.pathname) {
  const next=new URLSearchParams(params); if(value)next.set(key,value);else next.delete(key);next.delete('page');navigate(base+(next.size?'?'+next.toString():''),true,true);
}
export const equipmentUrl=(id:string)=>'/equipment/'+id.split('/').map(encodeURIComponent).join('/');
export const drifterUrl=(id:number)=>'/drifters/'+id;
