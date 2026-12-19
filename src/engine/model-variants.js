const key=(type,value)=>String(type).normalize('NFKC').trim().toLowerCase().replace(/\s/g,'')+'::'+String(value).normalize('NFKC').trim().toLowerCase();
export function withModelVariant(item,attributes=[]){
 const variant=item.modelVariants?.find(v=>attributes.some(a=>key(a.trait_type,a.value)===key(v.condition.trait_type,v.condition.value)));
 return variant?{...item,models:variant.models,triangles:variant.triangles||item.triangles}:item;
}
