import type { View } from '../types';

// A code-native plate preserves every source pixel and changes its presentation
// only at display time. Source types remain visible beside the rendered plate.
export function SchematicFilters() {
  return <svg className="svg-definitions" aria-hidden="true"><defs><filter id="schematic-ink" colorInterpolationFilters="sRGB"><feColorMatrix type="saturate" values="0"/><feConvolveMatrix order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true"/><feComponentTransfer><feFuncR type="linear" slope="1.4" intercept="0"/><feFuncG type="linear" slope="1.4" intercept="0"/><feFuncB type="linear" slope="1.4" intercept="0"/></feComponentTransfer><feColorMatrix type="matrix" values="0.63 0 0 0 0.15 0.56 0 0 0 0.13 0.40 0 0 0 0.09 0 0 0 1 0"/></filter></defs></svg>;
}
export function SchematicPlate({view,name,plate,small=false,onClick}:{view:View;name:string;plate:string;small?:boolean;onClick?:()=>void}) {
  return <div className={'schematic-plate '+(small?'small':'')}>
    <div className="plate-registration top-left"/><div className="plate-registration top-right"/><div className="plate-registration bottom-left"/><div className="plate-registration bottom-right"/>
    {!small&&<div className="plate-top"><span>FRINGE / FIELD RECORD</span><span>EQ — {plate}</span></div>}
    <img src={view.schematicImage||view.image} alt={`${name} — ${view.label}`} className={view.schematicImage?'schematic-generated':'schematic-source'} loading="lazy" onClick={onClick}/>
    {!small&&<div className="plate-bottom"><div><strong>{name}</strong><span>{view.label==='Generated alternate-angle interpretation'?'Alternate views':view.label}</span></div><span>{view.kind==='generated-interpretation'?'FIELD STUDY':'MODEL VIEW'}<br/>PLATE / {plate}</span></div>}
  </div>;
}
