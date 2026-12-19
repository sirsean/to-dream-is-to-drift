import { useEffect, useState } from 'react';
import { loadCatalogue, describeError } from './catalogue';
import type { Catalogue } from './types';
import { Link, useRoute } from './router';
import { Browser } from './components/Catalogue';
import { EquipmentDetail, DrifterDetail } from './components/Detail';
import { SchematicFilters } from './components/Schematic';
import { Icon } from './components/Icons';

export default function App() {
  const {pathname,params}=useRoute();const [data,setData]=useState<Catalogue|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=>{loadCatalogue().then(setData).catch(e=>setError(describeError(e)));},[attempt]);
  const drifters=pathname.startsWith('/drifters'),equipmentId=pathname.startsWith('/equipment/')?decodeURIComponent(pathname.slice(11)):null;
  const tokenId=pathname.match(/^\/drifters\/(\d+)\/?$/)?.[1];
  const item=data?.items.find(i=>i.id===equipmentId),token=data?.tokens.find(t=>t.id===Number(tokenId));
  const unknown=!!data&&(equipmentId&&!item||pathname.startsWith('/drifters/')&&!token||!['/','/equipment','/drifters','/drifters/'].includes(pathname)&&!equipmentId&&!tokenId);
  useEffect(()=>{document.title=`${item?.name||token?.name||'To Dream Is To Drift'}${item||token?' — To Dream Is To Drift':''}`;},[item,token]);
  return <><a href="#main" className="skip-link">Skip to register</a><SchematicFilters/><header className="masthead"><Link href="/" className="brand" aria-label="To Dream Is To Drift home"><span className="brand-symbol" aria-hidden="true"><span>F</span><i/></span><span className="brand-type"><span className="brand-kicker">FRINGE DRIFTERS / FIELD REGISTER</span><span className="brand-title">TO DREAM IS TO DRIFT</span></span></Link><nav className="primary-navigation" aria-label="Main navigation"><Link href="/" className={!drifters?'active':''} aria-current={!drifters?'page':undefined}><span>01</span>Equipment</Link><Link href="/drifters" className={drifters?'active':''} aria-current={drifters?'page':undefined}><span>02</span>Drifters</Link></nav><span className="masthead-status"><span className="signal-dot"/>REGISTER ONLINE</span></header>
    {!data&&!error&&<main id="main" className="app-loading" role="status"><span className="loader-ring"/><span>Opening register…</span></main>}
    {error&&<main id="main" className="app-loading" role="alert"><h1>Register unavailable.</h1><p>{error}</p><button className="primary-button" onClick={()=>{setError('');setAttempt(n=>n+1);}}>Try again<Icon name="arrow"/></button></main>}
    {unknown&&<main id="main" className="app-loading"><span className="eyebrow">UNFILED / 404</span><h1>No entry here.</h1><Link href="/" className="primary-button">Return to equipment<Icon name="arrow"/></Link></main>}
    {data&&!unknown&&(item?<EquipmentDetail key={item.id} item={item} data={data}/>:token?<DrifterDetail key={token.id} token={token} data={data}/>:<Browser data={data} kind={drifters?'drifters':'equipment'} params={params}/>)}
  </>;
}
