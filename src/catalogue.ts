import type { Catalogue, Drifter, Equipment } from './types';

let promise: Promise<Catalogue> | undefined;
export function loadCatalogue() {
  return promise ||= fetch('/data/catalogue.json').then(r=>{if(!r.ok)throw Error('The register is unavailable. Try again.');return r.json() as Promise<Catalogue>;}).catch(e=>{promise=undefined;throw e;});
}
export function equipmentResults(items: Equipment[], params: URLSearchParams) {
  const category=params.get('category')||'all', query=(params.get('q')||'').trim().toLowerCase(), sub=params.get('sub');
  const result=items.filter(item=>(category==='all'||item.group===category)&&(!sub||item.category===sub)&&(!item.variantParent)&&(!query||`${item.name} ${item.description} ${item.traits.map(t=>t.value).join(' ')}`.toLowerCase().includes(query)));
  return params.get('sort')==='name'?result.sort((a,b)=>a.name.localeCompare(b.name)):result;
}
export function drifterResults(tokens: Drifter[], params: URLSearchParams, owned?: Set<number>) {
  const query=(params.get('q')||'').trim().replace(/^#/,''), item=params.get('equipment');
  const filters: Record<string,string[]>={};
  for(const [key,value] of params) if(key.startsWith('trait.'))(filters[key.slice(6)]||=[]).push(value);
  const result=tokens.filter(token=>(!query||/^\d+$/.test(query)&&token.id===Number(query)||!/^\d+$/.test(query)&&token.name.toLowerCase().includes(query.toLowerCase()))&&(!item||token.equipmentIds.includes(item))&&(!owned||owned.has(token.id))&&Object.entries(filters).every(([type,values])=>token.attributes.some(a=>a.trait_type===type&&values.includes(a.value))));
  return params.get('sort')==='name'?result.sort((a,b)=>a.name.localeCompare(b.name)):result;
}
export function describeError(error: unknown) { return error instanceof Error ? error.message : 'The request failed. Try again.'; }
