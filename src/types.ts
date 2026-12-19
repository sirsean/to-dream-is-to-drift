export type Attribute = { trait_type: string; value: string };
export type View = { label: string; image: string; kind: string; schematicImage?: string };
export type Equipment = {
  id: string; name: string; category: string; group: string; description: string;
  original: string; thumb: string; source: string; views: View[]; traits: Attribute[];
  tokenIds: number[]; plate: string; sourceType?: string; variantParent?: string | null;
  printable?: { url: string; filename: string; bytes: number; revision: string };
};
export type Drifter = { id: number; name: string; original: string; thumb: string; attributes: Attribute[]; equipmentIds: string[] };
export type Catalogue = { items: Equipment[]; tokens: Drifter[]; facets: Record<string,Record<string,number>>; provenance: {contract:string;metadataBlock:number;retrievedAt:string} };
export type Ownership = { address: string; ensName: string | null; tokenIds: number[]; source: string; indexedAt: string; blockNumber: string | null; complete: boolean; stale: boolean };
export const groups = [
  ['all','All equipment','✳'], ['headgear','Headgear','◉'], ['weapons-tools','Weapons & tools','↗'],
  ['suits','Suits','⊞'], ['backpacks','Backpacks','▣'], ['mouth-machines','Mouth machines','≋'],
  ['accessories','Accessories','⌁'], ['totems','Totems','◇'], ['creatures','Creatures','❋'], ['mechs','Mechs','⌘'], ['features','Features','◌']
] as const;
export const groupName = (group: string) => groups.find(g=>g[0]===group)?.[1] || group;
export const categoryName = (category: string) => ({'nft-headgear-accessories':'Head accessories','nft-suit-accessories':'Suit accessories','character-parts':'Character features','nft-death-features':'Anatomy & effects'}[category] || category);
