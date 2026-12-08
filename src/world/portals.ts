import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace } from 'three';
import type { WorldTiles } from './tiles';
type Destination = 'nether'|'end'|'forest';
export function portalAt(x:number) {
  const cycle=Math.floor(Math.max(0,x)/792);
  let best:{x:number;destination:Destination}|null=null;
  for(let c=Math.max(0,cycle-1);c<=cycle+1;c++) {
    for(const [offset,destination] of [[616,'nether'],[704,'end'],[792,'forest']] as const){
      const boundary=c*792+offset;
      if(!best || Math.abs(x-boundary)<Math.abs(x-best.x))best={x:boundary,destination};
    }
  }
  return best && Math.abs(x-best.x)<30?best:null;
}
export function portalField(group:Group,tiles:WorldTiles,host:HTMLElement) {
  const gate=new Group(); group.add(gate);
  const canvas=document.createElement('canvas');canvas.width=48;canvas.height=64;
  const ctx=canvas.getContext('2d')!;
  const texture=new CanvasTexture(canvas);texture.magFilter=NearestFilter;texture.minFilter=NearestFilter;texture.colorSpace=SRGBColorSpace;
  const surfaceMaterial=new MeshBasicMaterial({map:texture,side:DoubleSide,transparent:true,opacity:.88,depthWrite:false});
  const plane=new PlaneGeometry(3.8,4.2);
  const surface=new Mesh(plane,surfaceMaterial);surface.rotation.y=Math.PI/2;surface.position.set(0,2.1,0);gate.add(surface);
  const frame=new Group();gate.add(frame);
  const overlay=document.createElement('div');
  Object.assign(overlay.style,{position:'absolute',inset:'0',pointerEvents:'none',opacity:'0',zIndex:'1'});
  host.append(overlay);
  let last:Destination|null=null, lastFrame=-1;
  function rebuild(destination:Destination){
    frame.clear();last=destination;
    const tile=destination==='end'?'endStone':'obsidian';
    const add=(y:number,z:number)=>{const m=new Mesh(tiles.block(tile),tiles.material);m.position.set(0,y,z);m.scale.set(.8,1,1);frame.add(m);};
    for(const z of [-2.4,2.4])for(let y=.5;y<=4.5;y++)add(y,z);
    for(const z of [-1.4,-.45,.5,1.45]){add(4.7,z);add(-.7,z);}
    overlay.style.background=destination==='nether'?'radial-gradient(ellipse, #b64cf144, #6324a9cc)':destination==='end'?'radial-gradient(ellipse, #18162455, #8b62c5aa)':'radial-gradient(ellipse, #c8f3ff22, #5c63c5aa)';
  }
  function update(x:number,seconds:number,reduced:boolean){
    const event=portalAt(x);gate.visible=!!event;
    if(!event){overlay.style.opacity='0';host.dataset.portal='none';host.dataset.portalPhase='none';return;}
    const d=x-event.x;
    gate.position.set(event.x,0,0);
    if(event.destination!==last){rebuild(event.destination);lastFrame=-1;}
    const tick=Math.floor(seconds*12);
    if(tick!==lastFrame){lastFrame=tick;
      ctx.fillStyle=event.destination==='end'?'#131323':event.destination==='nether'?'#591d91':'#434797';ctx.fillRect(0,0,48,64);
      for(let py=0;py<64;py+=3)for(let px=0;px<48;px+=3){
        const v=(Math.sin(px*.27+py*.13+seconds*2)+Math.cos(py*.31-px*.19-seconds*1.7))*.5;
        ctx.fillStyle=event.destination==='end'?(v>.72?'#c6c2e5':v>.25?'#42335d':'#1d192b'):event.destination==='nether'?(v>.4?'#c780ff':v>-.3?'#933bd4':'#6b25a8'):(v>.4?'#a7b5ff':'#626dc6');
        ctx.fillRect(px,py,3,3);
      }
      texture.needsUpdate=true;
    }
    const pulse=Math.max(0,1-Math.abs(d)/2.6);
    overlay.style.opacity=String(reduced?pulse*.15:pulse*.66);
    surfaceMaterial.opacity=.78+pulse*.12;
    host.dataset.portal=event.destination;
    host.dataset.portalPhase=Math.abs(d)<.85?'crossing':d<0?'approach':'exit';
  }
  return {update,dispose(){overlay.remove();plane.dispose();texture.dispose();surfaceMaterial.dispose();group.remove(gate);}};
}
