import { Group, Mesh } from 'three';
import { biomeAt } from './biomes';
import { terrainHeight, noise, type Tile } from './terrain';
import { APPROACH_DISTANCE, LIFT_DURATION, liftAt } from './lift';
import type { WorldTiles } from './tiles';
const nether=['zombified-piglin','blaze','magma-cube','ghast','strider'] as const;
const end=['enderman','shulker','endermite','dragon'] as const;
type Kind=typeof nether[number]|typeof end[number];
function model(tiles:WorldTiles,kind:Kind){
  const root=new Group(),body=new Group(),limbs:Group[]=[],rods:Mesh[]=[];root.add(body);
  function box(tile:Tile,x:number,y:number,z:number,w:number,h:number,d:number,parent:Group=body){
    const m=new Mesh(tiles.block(tile),tiles.material);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
  }
  function leg(tile:Tile,x:number,y:number,z:number,h:number,w=.16){
    const g=new Group();g.position.set(x,y,z);body.add(g);box(tile,0,-h/2,0,w,h,w,g);limbs.push(g);return g;
  }
  let shell:Mesh|undefined;
  if(kind==='enderman'){
    box('obsidian',0,2.55,0,.42,.72,.52);box('obsidian',0,3.15,0,.58,.58,.58);
    for(const z of [-.18,.18]){box('purpur',.298,3.17,z,.025,.105,.17);leg('obsidian',0,2.18,z,2.12);leg('obsidian',0,2.86,z*2.25,1.75);}
  }else if(kind==='zombified-piglin'){
    box('pig',0,1.44,0,.42,.65,.62);box('pigFace',0,2.02,0,.61,.55,.6);box('pig',.34,1.95,0,.23,.19,.32);
    box('zombie',-.03,1.43,.315,.34,.55,.035);
    for(const z of [-.19,.19])leg('pig',0,1.07,z,1,.22);
    for(const z of [-.43,.43])leg('zombie',0,1.69,z,.72,.21);
    box('yellow',.25,-.49,0,.11,.65,.15,limbs[3]);
  }else if(kind==='blaze'){
    box('glowstone',0,1.45,0,.6,.6,.6);box('hoof',.305,1.45,-.14,.03,.09,.12);box('hoof',.305,1.45,.14,.03,.09,.12);
    for(let i=0;i<12;i++)rods.push(box('glowstone',0,0,0,.16,.68,.16));
  }else if(kind==='magma-cube'){
    for(let i=0;i<4;i++)rods.push(box(i%2?'basalt':'netherrack',0,.14+i*.26,0,1.12,.25,1.12));
    for(const z of [-.26,.26])box('glowstone',.57,.63,z,.035,.15,.25);
  }else if(kind==='ghast'){
    box('white',0,1.5,0,2.2,2.2,2.2);
    for(const z of [-.46,.46])box('hoof',1.11,1.6,z,.04,.19,.34);
    box('hoof',1.11,1.07,0,.04,.26,.35);
    for(const x of [-.65,0,.65])for(const z of [-.65,0,.65])leg('white',x,.43,z,.9,.19);
  }else if(kind==='strider'){
    box('netherrack',0,1.35,0,.83,.85,.72);box('hoof',.43,1.49,0,.07,.1,.5);
    for(const z of [-.23,.23])leg('basalt',0,.94,z,.94,.16);
    for(const z of [-.43,.43])for(let i=0;i<3;i++)box('crimson',-.2+i*.22,1.6-i*.2,z,.13,.29,.22);
  }else if(kind==='shulker'){
    box('purpur',0,.25,0,.98,.48,.98);box('endStone',0,.53,0,.58,.35,.58);
    shell=box('chorus',0,.77,0,.98,.48,.98);
    for(const z of [-.15,.15])box('hoof',.3,.56,z,.035,.07,.1);
  }else if(kind==='endermite'){
    for(let i=0;i<4;i++)rods.push(box('chorus',-.45+i*.24,.19,0,.24,.29,.42));
    box('purpur',.43,.21,0,.15,.15,.24);
  }else{
    box('obsidian',0,.6,0,2.7,.65,.65);box('obsidian',1.55,.65,0,.85,.55,.68);
    for(const z of [-.25,.25])box('purpur',1.99,.73,z,.03,.12,.15);
    for(let i=0;i<5;i++)box('obsidian',-1.4-i*.43,.58,0,.45,.35,.35);
    for(const side of [-1,1]){
      const wing=new Group();wing.position.set(0,.8,side*.3);body.add(wing);limbs.push(wing);
      box('obsidian',-.35,0,side*1.3,1.8,.10,2.6,wing);
      box('basalt',-.9,0,side*2.7,.75,.09,1.3,wing);
    }
  }
  return {root,pose(t:number){
    if(kind==='blaze'){body.position.y=Math.sin(t*2)*.25;rods.forEach((r,i)=>{const a=t*2+i*Math.PI/2;r.position.set(Math.cos(a)*(.7+(i%3)*.12),.65+Math.floor(i/4)*.52,Math.sin(a)*(.7+(i%3)*.12));});}
    else if(kind==='magma-cube'){const jump=Math.max(0,Math.sin(t*3));body.position.y=jump*.8;body.scale.y=.82+jump*.24;rods.forEach((r,i)=>r.position.y=.14+i*(.26+jump*.08));}
    else if(kind==='shulker'&&shell)shell.position.y=.77+Math.max(0,Math.sin(t*1.8))*.65;
    else if(kind==='endermite')rods.forEach((r,i)=>r.position.z=Math.sin(t*7+i)*.09);
    else if(kind==='dragon')limbs.forEach((g,i)=>g.rotation.x=(i===0?-1:1)*Math.sin(t*3)*.48);
    else limbs.forEach((g,i)=>g.rotation.z=Math.sin(t*(kind==='ghast'?2:5)+i*Math.PI)*.32);
  }};
}
export function dimensionField(group:Group,tiles:WorldTiles,host:HTMLElement){
  const models=new Map<string,ReturnType<typeof model>>();
  return function update(position:number,t:number,reduced:boolean){
    const present=new Set<string>(),visible=new Set<string>();
    const first=Math.max(0,Math.floor((position-22)/18)),last=Math.floor((position+32)/18);
    for(let cell=first;cell<=last;cell++){
      const origin=cell*18+5, biome=biomeAt(origin);
      if(biome!=='nether'&&biome!=='end')continue;
      const kinds:readonly Kind[]=biome==='nether'?nether:end;
      for(let i=0;i<kinds.length;i++){
        const kind=kinds[i],x0=origin+i*2.2;
        if(biomeAt(x0)!==biome)continue;
        const flying=kind==='blaze'||kind==='ghast'||kind==='dragon';
        const cross=kind==='magma-cube'||kind==='enderman'||kind==='zombified-piglin';
        let z=(i%2?1:-1)*(4+i*1.1), x=x0;
        const trigger=x0-APPROACH_DISTANCE;
        const age=(position-trigger)/1.295;
        if(cross&&age>=LIFT_DURATION)continue;
        if(cross){z=age>=0?0:Math.max(0,Math.min(1,-age/2))*z;}
        else if(kind==='dragon'){z=-14; x+=Math.sin(t*.5+cell)*4;}
        else z+=Math.sin(t*.7+i)*.4;
        let y=terrainHeight(Math.round(x),Math.round(z));
        if(flying)y=kind==='dragon'?10:kind==='ghast'?7:Math.max(1,y)+1.8;
        else if(cross&&Math.abs(z)<1.6)y=0;
        else if(kind==='strider')y=Math.max(-2,y);
        else if(y<=-10){continue;}
        if(cross&&age>=0){if(reduced)continue;y+=liftAt(age).rise;}
        const id=cell+':'+kind;present.add(id);visible.add(kind);
        let m=models.get(id);if(!m){m=model(tiles,kind);models.set(id,m);group.add(m.root);m.root.name=kind;}
        m.root.position.set(x,y,z);m.root.rotation.y=kind==='enderman'?Math.floor(t/2.8)%2*Math.PI:Math.sin(t*.4+i)*.4;
        m.pose(reduced?0:t+i);
      }
    }
    for(const [id,m] of models)if(!present.has(id)){m.root.removeFromParent();models.delete(id);}
    host.dataset.dimensionMobs=[...visible].sort().join(' ');
  };
}
