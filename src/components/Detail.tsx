import { lazy, Suspense, useState } from 'react';
import type { Catalogue, Equipment, Drifter } from '../types';
import { groupName } from '../types';
import { Link, equipmentUrl, drifterUrl } from '../router';
import { Artwork } from './Artwork';
import { Icon } from './Icons';
import { Lightbox, type LightboxImage } from './Lightbox';
import { SchematicPlate } from './Schematic';
import './Detail.css';

const Stage=lazy(()=>import('./Stage'));
type Tab='3d'|'original'|'schematics';
function ModelLoading(){return <div className="model-placeholder" role="status"><span className="loader-ring"/>Opening 3D view…</div>;}
export function EquipmentDetail({item,data}:{item:Equipment;data:Catalogue}) {
  const [tab,setTab]=useState<Tab>('3d'),[view,setView]=useState(0),[lightbox,setLightbox]=useState<{images:LightboxImage[];index:number}|null>(null);
  const images=[{src:item.original,label:item.name,kind:'Original artwork'},...item.views.map(v=>({src:v.image,label:item.name+' / '+v.label,kind:v.kind==='generated-interpretation'?'Field study':'Model view'}))];
  const back=sessionStorage.getItem('drift:last:equipment')||'/';
  const related=item.tokenIds.slice(0,6).map(id=>data.tokens.find(t=>t.id===id)).filter(Boolean) as Drifter[];
  return <main id="main" className="detail-main">
    <div className="detail-breadcrumb"><Link href={back}><Icon name="back"/>Equipment</Link><span>/</span><Link href={'/?category='+item.group}>{groupName(item.group)}</Link><span className="detail-record">EQ / {item.plate}</span></div>
    <div className="detail-title"><div><span className="eyebrow">{groupName(item.group)} / FIELD EQUIPMENT</span><h1>{item.name}<span className="title-period">.</span></h1></div><div className="detail-actions">{item.printable&&<a className="small-button printable-download" href={item.printable.url} download={item.printable.filename}><Icon name="download"/>Download 3MF ZIP<span>{(item.printable.bytes/2**20).toFixed(1)} MB</span></a>}<Link href={'/drifters?equipment='+encodeURIComponent(item.id)} className="primary-button">Drifters carrying this<span>{item.tokenIds.length}</span><Icon name="arrow"/></Link></div></div>
    <div className="mobile-view-tabs" role="tablist" aria-label="Equipment views">{([['3d','3D view','cube'],['original','Original','image'],['schematics','Schematics','plate']] as const).map(([value,label,icon])=><button key={value} role="tab" aria-selected={tab===value} className={tab===value?'active':''} onClick={()=>setTab(value)}><Icon name={icon} size={16}/>{label}</button>)}</div>
    <div className={'detail-media-grid active-'+tab}>
      <div className="detail-model"><Suspense fallback={<ModelLoading/>}><Stage equipmentId={item.id}/></Suspense></div>
      <section className="original-panel"><div className="panel-heading"><span>Original artwork</span><span className="panel-corner">SOURCE / 01</span></div><Artwork src={item.original} alt={item.name+' original artwork'} loading="eager" onClick={()=>setLightbox({images,index:0})}/><div className="original-caption"><span>{item.sourceType==='nft'?'FRINGE DRIFTERS / SOURCE':'FRINGE COMPENDIUM'}</span><span aria-hidden="true">⊕</span></div></section>
      <section className="schematics-panel">
        <div className="section-rule"><div><span className="eyebrow">OBSERVATION PLATES</span><h2>Schematics<span className="small-count">{String(item.views.length).padStart(2,'0')}</span></h2></div><span className="eyebrow">EQ / {item.plate}</span></div>
        {item.views.length>0?<>
          <div className="schematic-main" onClick={()=>setLightbox({images:images.slice(1),index:view})} role="button" tabIndex={0} aria-label="Enlarge schematic source" onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setLightbox({images:images.slice(1),index:view});}}}><SchematicPlate view={item.views[view]} name={item.name} plate={item.plate}/><span className="schematic-expand"><Icon name="expand"/>View source</span></div>
          <div className="schematic-selector" aria-label="Schematic views">{item.views.map((entry,index)=><button key={entry.image} aria-pressed={view===index} className={view===index?'active':''} onClick={()=>setView(index)}><SchematicPlate view={entry} name={item.name} plate={item.plate} small/><span>{entry.kind==='generated-interpretation'?'Field study':entry.label}</span></button>)}</div>
          <div className="plate-source-note"><span className="signal-dot"/>{item.views[view].kind==='generated-interpretation'?'Interpreted field study. Original artwork is the source.':'View of the reconstructed model.'}</div>
        </>:<div className="no-plates">No observation plates filed.</div>}
      </section>
    </div>
    {item.description&&<div className="equipment-description"><span className="eyebrow">FIELD NOTE</span><p>{item.description}</p></div>}
    {related.length>0&&<section className="related-section"><div className="section-rule"><div><span className="eyebrow">COLLECTION CROSS-REFERENCE</span><h2>In the field<span className="small-count">{item.tokenIds.length}</span></h2></div><Link href={'/drifters?equipment='+encodeURIComponent(item.id)} className="text-link">View all<Icon name="arrow"/></Link></div><div className="related-grid">{related.map(token=><Link key={token.id} href={drifterUrl(token.id)}><Artwork src={token.thumb} alt={token.name}/><span>Drifter #{String(token.id).padStart(4,'0')}<Icon name="arrow" size={15}/></span></Link>)}</div></section>}
    <DetailFooter/>
    {lightbox&&<Lightbox {...lightbox} onIndex={index=>setLightbox({...lightbox,index})} onClose={()=>setLightbox(null)}/>}
  </main>;
}
export function DrifterDetail({token,data}:{token:Drifter;data:Catalogue}) {
  const [tab,setTab]=useState<Tab>('3d'),[lightbox,setLightbox]=useState(false);
  const equipment=token.equipmentIds.map(id=>data.items.find(i=>i.id===id)).filter(Boolean) as Equipment[];
  const back=sessionStorage.getItem('drift:last:drifters')||'/drifters';
  const previous=data.tokens.find(t=>t.id===token.id-1),next=data.tokens.find(t=>t.id===token.id+1);
  return <main id="main" className="detail-main drifter-detail">
    <div className="detail-breadcrumb"><Link href={back}><Icon name="back"/>Drifters</Link><span>/</span><span>#{String(token.id).padStart(4,'0')}</span><div className="token-neighbours">{previous?<Link href={drifterUrl(previous.id)} aria-label="Previous Drifter"><Icon name="back"/></Link>:<span/>}{next&&<Link href={drifterUrl(next.id)} aria-label="Next Drifter"><Icon name="arrow"/></Link>}</div></div>
    <div className="detail-title"><div><span className="eyebrow">{token.attributes.find(a=>a.trait_type==='Location')?.value||'FRINGE'} / DRIFTER REGISTER</span><h1>Drifter <span className="token-title">#{String(token.id).padStart(4,'0')}</span><span className="title-period">.</span></h1></div><span className="detail-tag">{token.attributes.find(a=>a.trait_type==='Class')?.value||'DRIFTER'}</span></div>
    <div className="mobile-view-tabs" role="tablist" aria-label="Drifter views">{([['3d','3D view','cube'],['original','Original','image']] as const).map(([value,label,icon])=><button key={value} role="tab" aria-selected={tab===value} className={tab===value?'active':''} onClick={()=>setTab(value)}><Icon name={icon} size={16}/>{label}</button>)}</div>
    <div className={'detail-media-grid active-'+tab}><div className="detail-model"><Suspense fallback={<ModelLoading/>}><Stage token={token}/></Suspense></div><section className="original-panel"><div className="panel-heading"><span>Original artwork</span><span className="panel-corner">DR / {String(token.id).padStart(4,'0')}</span></div><Artwork src={token.original} alt={token.name+' original artwork'} loading="eager" onClick={()=>setLightbox(true)}/><div className="original-caption"><span>FRINGE DRIFTERS</span><a href={`https://opensea.io/assets/ethereum/${data.provenance.contract}/${token.id}`} target="_blank" rel="noreferrer" aria-label="View original NFT on OpenSea">SOURCE ↗</a></div></section></div>
    <section className="related-section"><div className="section-rule"><div><span className="eyebrow">CARRIED EQUIPMENT</span><h2>Loadout<span className="small-count">{String(equipment.length).padStart(2,'0')}</span></h2></div><span className="eyebrow">DR / {String(token.id).padStart(4,'0')}</span></div><div className="loadout-grid">{equipment.map(item=><Link className="loadout-item" key={item.id} href={equipmentUrl(item.id)}><Artwork src={item.thumb} alt={item.name}/><div><span className="eyebrow">{groupName(item.group)}</span><h3>{item.name}</h3></div><Icon name="arrow"/></Link>)}</div></section>
    <section className="attributes-section"><div className="section-rule"><div><span className="eyebrow">REGISTERED DETAILS</span><h2>Attributes</h2></div></div><div className="attributes-grid">{token.attributes.map(attribute=><Link key={attribute.trait_type+attribute.value} href={'/drifters?'+new URLSearchParams({['trait.'+attribute.trait_type]:attribute.value})}><span className="eyebrow">{attribute.trait_type}</span><strong>{attribute.value}</strong><span className="attribute-count">{data.facets[attribute.trait_type]?.[attribute.value]||0} DRIFTERS <Icon name="arrow" size={15}/></span></Link>)}</div></section>
    <div className="model-source-note">3D reconstruction from the source artwork. Some details and unseen surfaces are interpreted.</div>
    <DetailFooter/>
    {lightbox&&<Lightbox images={[{src:token.original,label:token.name,kind:'Original artwork'}]} index={0} onIndex={()=>{}} onClose={()=>setLightbox(false)}/>}
  </main>;
}
function DetailFooter(){return <footer className="register-footer"><span>TO DREAM IS TO DRIFT</span><span>FRINGE DRIFTERS / FIELD REGISTER</span><span aria-hidden="true">⊕</span></footer>;}
