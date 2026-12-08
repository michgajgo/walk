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
  const eyeMaterial=new MeshBasicMaterial({color:0x39a79a});
  const pupilMaterial=new MeshBasicMaterial({color:0x102e28});
  function rebuild(destination:Destination){
    frame.clear();last=destination;
    const end=destination==='end';
    const add=(x:number,y:number,z:number,tile:'endStone'|'obsidian'|'moss',sx=1,sy=1,sz=1)=>{
      const m=new Mesh(tiles.block(tile),tiles.material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);frame.add(m);
    };
    if(end){
      // Twelve frames, four empty corners and a horizontal 3 x 3 star field.
      surface.rotation.set(-Math.PI/2,0,0);surface.position.set(0,.045,0);surface.scale.set(3/3.8,3/4.2,1);
      for(const side of [-2,2])for(let i=-1;i<=1;i++)for(const [x,z] of [[side,i],[i,side]]){
        add(x,-.27,z,'endStone',1,.54,1);
        add(x,.005,z,'moss',.96,.13,.96);
        const eye=new Mesh(tiles.block('ice'),eyeMaterial);eye.position.set(x,.105,z);eye.scale.set(.56,.14,.56);frame.add(eye);
        const pupil=new Mesh(tiles.block('ice'),pupilMaterial);pupil.position.set(x,.183,z);pupil.scale.set(.14,.035,.31);frame.add(pupil);
      }
    }else{
      surface.rotation.set(0,Math.PI/2,0);surface.position.set(0,2.1,0);surface.scale.set(1,1,1);
      for(const z of [-2.4,2.4])for(let y=.5;y<=4.5;y++)add(0,y,z,'obsidian',.8,1,1);
      for(const z of [-1.4,-.45,.5,1.45]){add(0,4.7,z,'obsidian',.8,1,1);add(0,-.7,z,'obsidian',.8,1,1);}
    }
    overlay.style.background=destination==='nether'?'radial-gradient(ellipse, #b64cf144, #6324a9cc)':destination==='end'?'radial-gradient(ellipse, #18162455, #8b62c5aa)':'radial-gradient(ellipse, #c8f3ff22, #5c63c5aa)';
  }
  function update(x:number,seconds:number,reduced:boolean){
    const event=portalAt(x);gate.visible=!!event;
    if(!event){overlay.style.opacity='0';host.dataset.portal='none';host.dataset.portalShape='none';host.dataset.portalPhase='none';return;}
    const d=x-event.x;
    gate.position.set(event.x,0,0);
    if(event.destination!==last){rebuild(event.destination);lastFrame=-1;}
    const tick=Math.floor(seconds*12);
    if(tick!==lastFrame){lastFrame=tick;
      ctx.fillStyle=event.destination==='end'?'#060810':event.destination==='nether'?'#591d91':'#434797';ctx.fillRect(0,0,48,64);
      for(let py=0;py<64;py+=3)for(let px=0;px<48;px+=3){
        const v=(Math.sin(px*.27+py*.13+seconds*2)+Math.cos(py*.31-px*.19-seconds*1.7))*.5;
        ctx.fillStyle=event.destination==='end'?(v>.94?'#dce8ff':v>.80?'#8172aa':v>.30?'#101424':'#05070e'):event.destination==='nether'?(v>.4?'#c780ff':v>-.3?'#933bd4':'#6b25a8'):(v>.4?'#a7b5ff':'#626dc6');
        ctx.fillRect(px,py,3,3);
      }
      texture.needsUpdate=true;
    }
    const pulse=Math.max(0,1-Math.abs(d)/2.6);
    overlay.style.opacity=String(reduced?pulse*.15:pulse*.66);
    surfaceMaterial.opacity=event.destination==='end'?1:.78+pulse*.12;
    if(event.destination==='end')overlay.style.background='radial-gradient(ellipse, #060710ee, #211435aa 48%, #0b091855)';
    host.dataset.portal=event.destination;
    host.dataset.portalShape=event.destination==='end'?'floor':'upright';
    host.dataset.portalPhase=Math.abs(d)<.85?'crossing':d<0?'approach':'exit';
  }
  return {update,dispose(){overlay.remove();plane.dispose();texture.dispose();surfaceMaterial.dispose();eyeMaterial.dispose();pupilMaterial.dispose();group.remove(gate);}};
}
