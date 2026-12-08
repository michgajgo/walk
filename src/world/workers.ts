import { Group, Mesh } from 'three';
import { actor, type Kind } from './actors';
import { biomeAt, caveAt } from './biomes';
import { terrainHeight, workerSite, type Tile } from './terrain';
import type { WorldTiles } from './tiles';

export const WORKER_INTERVAL = 60;
const WORK_DURATION = 14;
const clamp = (n:number)=>Math.max(0,Math.min(1,n));
const mix = (a:number,b:number,p:number)=>a+(b-a)*clamp(p);

export function workerPhase(t:number) {
  const minute = Math.floor(t/WORKER_INTERVAL);
  const age = t-minute*WORKER_INTERVAL;
  return {minute,age,active:minute>=1 && age<WORK_DURATION};
}

export function workerField(group:Group,tiles:WorldTiles) {
  const site = new Group();
  const worker = actor(tiles,'traveler');
  worker.root.name = 'AI worker';
  group.add(site,worker.root);
  worker.root.visible=false;
  let current=0, location=workerSite(1);
  let task: 'wood'|'mine'|'animal'|'monster' = 'wood';
  let target: ReturnType<typeof actor> | undefined;
  let platformY: number | null = null;
  const logs:Mesh[] = [], leaves:Mesh[] = [], placed:Mesh[] = [], particles:Mesh[] = [];
  function block(tile:Tile,x:number,y:number,z:number,sx=1,sy=1,sz=1) {
    const mesh = new Mesh(tiles.block(tile),tiles.material);
    mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); site.add(mesh); return mesh;
  }
  function setup(minute:number) {
    current=minute; site.clear();
    logs.length=leaves.length=placed.length=particles.length=0;
    location=workerSite(minute);
    const biome=biomeAt(location.x);
    task=minute%4===1 && biome!=='desert' && biome!=='badlands'?'wood':minute%4===3?'animal':minute%4===0?'monster':'mine';
    if(caveAt(location.x)>.1 && location.z<0){ location.z=Math.max(4,-location.z); location.y=terrainHeight(location.x,location.z); }
    target=undefined;
    platformY=null;
    if (biome==='ocean'||biome==='end'||(biome==='nether'&&location.y<0)) {
      location.z = location.z < 0 ? -5 : 5;
      platformY = biome==='ocean'?0:Math.max(0,terrainHeight(location.x,location.z));
      location.y=platformY;
      task='mine';
      const deck:Tile=biome==='ocean'?'planks':biome==='nether'?'basalt':'endStone';
      for(let dx=-4;dx<=6;dx++)for(let dz=-1;dz<=1;dz++)block(deck,location.x+dx,platformY-.5,location.z+dz);
    }
    const {x,y,z}=location;
    if(task==='animal'||task==='monster') {
      const kinds: Kind[]=task==='animal'?['pig','sheep','chicken']:['zombie','skeleton','creeper'];
      target=actor(tiles,kinds[Math.floor(minute/4)%kinds.length]);
      site.add(target.root);
      for(let i=0;i<3;i++) particles.push(block(task==='animal'?'wool':'steel',x,y+.5,z,.22,.22,.22));
      return;
    }
    for(let i=0;i<3;i++) logs.push(block(task==='wood'?'bark':i===1?'ironOre':i===2?'coalOre':'stone',x,y+i*.9+.45,z,.9,.9,.9));
    if(task==='wood') for(let h=2;h<=4;h++) {
      const r=h===4?1:2;
      for(let dx=-r;dx<=r;dx++) for(let dz=-r;dz<=r;dz++){
        if(Math.abs(dx)===r && Math.abs(dz)===r)continue;
        if(dx===0 && dz===0 && h<3)continue;
        if(Math.abs(z+dz)<2)continue;
        leaves.push(block('leaves',x+dx,y+h+.5,z+dz));
      }
    }
    for(let i=0;i<3;i++){
      const bx=x+2+i%2,bz=z;
      placed.push(block(task==='wood'?'planks':'stone',bx,(platformY??terrainHeight(bx,bz))+.5+(i===2?1:0),bz));
      particles.push(block(task==='wood'?'rings':'ironOre',x,y+1,z,.25,.25,.25));
    }
  }
  function floor(x:number,z:number) {
    if(platformY!==null)return platformY;
    const i=Math.floor(x);return mix(terrainHeight(i,z),terrainHeight(i+1,z),x-i);
  }
  return function updateWorker(t:number,reduced:boolean) {
    const {minute,age,active}=workerPhase(t);
    // Prepare the environment before arrival, but never spawn the person before the minute mark.
    const prepared=Math.max(1,Math.floor((t+8)/WORKER_INTERVAL));
    if(prepared!==current)setup(prepared);
    if(current!==minute || minute===0){
      worker.root.visible=false;
      if(target)target.root.visible=false;
      logs.forEach(m=>m.visible=true); leaves.forEach(m=>m.visible=true);
      placed.forEach(m=>m.visible=false); particles.forEach(m=>m.visible=false);
      return 'waiting';
    }
    const {x,y,z}=location;
    if(target){
      const tx=x+Math.min(2.5,Math.max(0,age-1.5)*.45);
      const tz=z+Math.sin(age*1.2)*.35;
      target.root.visible=age<6.7;
      target.root.position.set(tx,floor(tx,Math.round(tz)),tz);
      target.root.rotation.y=0;
      target.pose(age*7,age<5.5&&!reduced);
      particles.forEach((m,i)=>{
        m.visible=age>=6.7 && age<8.2;
        if(m.visible)m.position.set(tx-.15*i,floor(tx,z)+.3,z+.2*i);
      });
      worker.root.visible=active;
      if(!active)return 'done';
      const px=age<1.5?mix(x-2.6,x-1.05,age/1.5):age<6.7?tx-1.05:age<8.2?mix(tx-1.05,tx,(age-6.7)/1.5):mix(tx,x+5,(age-8.2)/5.8);
      worker.root.position.set(px,floor(px,z),z);
      worker.root.rotation.y=0;
      worker.pose(t*6.5,(age<1.5||age>=6.7)&&!reduced,0,false,age>=1.5&&age<6.7?'chop':age>=8.2?'carry':null);
      return age<1.5?'approach':age<6.7?'hunt':age<8.2?'collect':'explore';
    }
    const chopped=Math.min(3,Math.max(0,Math.floor((age-1.5)/1.25)));
    const built=Math.min(chopped,Math.min(3,Math.max(0,Math.floor((age-8)/.9)+1)));
    logs.forEach((m,i)=>m.visible=i>=chopped);
    leaves.forEach((m,i)=>m.visible=chopped<3 || age<5.6+i*.035);
    placed.forEach((m,i)=>m.visible=i<built);
    particles.forEach((m,i)=>{
      const p=age-(1.5+(i+1)*1.25);
      m.visible=!reduced && p>=0 && p<.45;
      if(m.visible)m.position.set(mix(x,x-1.05,p/.45),mix(y+i+.5,y+1.1,p/.45),z);
    });
    worker.root.visible=active;
    if(!active)return 'done';
    let px=x-2.6, direction=0, walking=false, work:'chop'|'carry'|'place'|null=null;
    let phase='approach';
    if(age<1.5){px=mix(x-2.6,x-1.05,age/1.5);walking=true;}
    else if(age<5.5){px=x-1.05;work='chop';phase=task==='mine'?'mine':'chop';}
    else if(age<8){px=mix(x-1.05,x+1.1,(age-5.5)/2.5);walking=true;work='carry';phase='carry';}
    else if(age<10.8){px=x+1.1;work='place';phase='build';}
    else {px=mix(x+1.1,x+4.8,(age-10.8)/3.2);walking=true;direction=0;phase='explore';}
    worker.root.position.set(px,floor(px,z),z);
    worker.root.rotation.y=direction;
    worker.pose(t*6.5,walking&&!reduced,0,false,work);
    return phase;
  };
}
