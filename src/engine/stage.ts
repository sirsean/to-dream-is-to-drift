import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildDrifter } from './assemble.js';
import type { Drifter } from '../types';

export type Motion='still'|'idle'|'walk';
type StageInput={kind:'equipment';id:string}|{kind:'drifter';token:Drifter};
type Callbacks={ready:()=>void;error:(message:string)=>void};
let runtimePromise:Promise<any> | undefined;
async function runtimeData() {
  return runtimePromise ||= Promise.all(['collection','trait-coverage','character-overrides','attachment-combinations','totem-attachments','host-geometry-rules','portrait-bindings','attachment-profiles'].map(async name=>{
    const response=await fetch('/data/runtime/'+name+'.json');if(!response.ok)throw Error('The model register could not be loaded.');return response.json();
  })).then(([items,registry,overrides,combinations,totemFits,geometryRules,portraitData,profileData])=>({items,registry,overrides,combinations,totemFits,geometryRules,portraitData,profileData})).catch(e=>{runtimePromise=undefined;throw e;});
}
export function disposeModel(root:THREE.Object3D) {
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>(),skeletons=new Set<THREE.Skeleton>();
  root.traverse((object:any)=>{if(object.geometry)geometries.add(object.geometry);if(object.skeleton)skeletons.add(object.skeleton);for(const material of(Array.isArray(object.material)?object.material:[object.material]))if(material){materials.add(material);for(const value of Object.values(material))if((value as any)?.isTexture)textures.add(value as THREE.Texture);}});
  skeletons.forEach(s=>s.dispose());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>{t.dispose();(t.source?.data as any)?.close?.();});root.removeFromParent();
}

export class DriftStage {
  private renderer:THREE.WebGLRenderer;
  private scene=new THREE.Scene();
  private camera=new THREE.PerspectiveCamera(38,1,.005,100);
  private controls:OrbitControls;
  private loader=new GLTFLoader();
  private environment:THREE.WebGLRenderTarget;
  private root:THREE.Object3D | null=null;
  private motion:any;
  private resizeObserver:ResizeObserver;
  private intersection:IntersectionObserver;
  private frame=0;
  private dead=false;
  private visible=true;
  private generation=0;
  private time=0;
  private lastFrame=0;
  private mode:Motion='still';
  private playing=false;
  private announced=false;
  private dirty=true;
  private homePosition=new THREE.Vector3();
  private homeTarget=new THREE.Vector3();
  private input:StageInput;
  private contextLost=(event:Event)=>{event.preventDefault();this.callbacks.error('The 3D view was interrupted. Reload the model to continue.');};
  constructor(private host:HTMLDivElement,input:StageInput,private callbacks:Callbacks) {
    this.input=input;
    host.removeAttribute('data-ready');
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;
    this.renderer.domElement.setAttribute('aria-hidden','true');this.renderer.domElement.addEventListener('webglcontextlost',this.contextLost);host.append(this.renderer.domElement);
    this.scene.background=new THREE.Color('#292a26');
    const pmrem=new THREE.PMREMGenerator(this.renderer),room=new RoomEnvironment();this.environment=pmrem.fromScene(room,.05);this.scene.environment=this.environment.texture;this.scene.environmentIntensity=.35;room.dispose();pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xf2eddf,0x514737,1.2));
    for(const [color,intensity,position] of [[0xfff2da,2.4,[-3,5,5]],[0xc6d4dc,1.5,[4,3,1]],[0xe4d6b3,2,[1,4,-4]]] as [number,number,number[]][]){const light=new THREE.DirectionalLight(color,intensity);light.position.set(...position as [number,number,number]);this.scene.add(light);}
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#292a26',roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.008;this.scene.add(ground);
    const grid=new THREE.GridHelper(24,80,0x696451,0x49483d);(grid.material as THREE.Material).transparent=true;(grid.material as THREE.Material).opacity=.14;grid.position.y=-.006;this.scene.add(grid);
    this.scene.fog=new THREE.Fog('#292a26',8,28);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.enablePan=false;this.controls.dampingFactor=.09;this.controls.maxPolarAngle=Math.PI*.86;this.controls.minDistance=.15;this.controls.maxDistance=15;
    this.controls.addEventListener('change',()=>{this.dirty=true;});
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);
    this.intersection=new IntersectionObserver(([entry])=>{this.visible=entry.isIntersecting;});this.intersection.observe(host);
    this.resize();this.frame=requestAnimationFrame(this.render);void this.load();
  }
  private resize(){const {width,height}=this.host.getBoundingClientRect();if(width<1||height<1)return;this.renderer.setSize(width,height,false);this.camera.aspect=width/height;this.camera.updateProjectionMatrix();this.dirty=true;}
  private async load() {
    const generation=++this.generation;
    try {
      const data=await runtimeData();if(this.dead||generation!==this.generation)return;
      let root:THREE.Object3D,artworkView:any;
      if(this.input.kind==='drifter') {
        const result=await buildDrifter({token:this.input.token.id,record:this.input.token,data,loader:this.loader,disposeModel});
        root=result.models[0];this.motion=result.motion;artworkView={azimuth:-25,elevation:3};
      } else {
        const id=this.input.id;
        const item=data.items.find((i:any)=>i.id===id);if(!item)throw Error('This equipment model is unavailable.');
        if(item.models.length!==1)throw Error('Unexpected model detail configuration.');
        const gltf=await this.loader.loadAsync(item.models[0]);root=gltf.scene;artworkView=item.artworkView;
        const box=new THREE.Box3().setFromObject(root),center=box.getCenter(new THREE.Vector3());root.position.sub(new THREE.Vector3(center.x,box.min.y,center.z));
      }
      if(this.dead||generation!==this.generation){disposeModel(root);return;}
      this.root=root;this.scene.add(root);root.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
      const vertical=size.y/2/Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2));
      const horizontal=size.x/2/Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2))/this.camera.aspect;
      const distance=Math.max(vertical,horizontal,size.z*1.25)*1.35;
      const azimuth=THREE.MathUtils.degToRad(artworkView?.azimuth??25),elevation=THREE.MathUtils.degToRad(artworkView?.elevation??7);
      this.controls.target.copy(center);this.camera.position.set(center.x+Math.sin(azimuth)*Math.cos(elevation)*distance,center.y+Math.sin(elevation)*distance,center.z+Math.cos(azimuth)*Math.cos(elevation)*distance);
      this.controls.minDistance=Math.max(.05,distance*.3);this.controls.maxDistance=Math.max(5,distance*3.5);this.controls.update();
      this.homePosition.copy(this.camera.position);this.homeTarget.copy(center);
      this.dirty=true;
    } catch(error){if(!this.dead)this.callbacks.error(error instanceof Error?error.message:'The model could not load. Try again.');}
  }
  setMotion(mode:Motion,playing:boolean){this.mode=mode;this.playing=playing;this.time=0;this.motion?.apply(mode,0);this.dirty=true;}
  setPlaying(playing:boolean){this.playing=playing;this.dirty=true;}
  setReviewTime(seconds:number){this.playing=false;this.time=seconds;this.motion?.apply(this.mode,seconds);this.dirty=true;}
  reset(){this.camera.position.copy(this.homePosition);this.controls.target.copy(this.homeTarget);this.controls.update();}
  zoom(direction:number){const offset=this.camera.position.clone().sub(this.controls.target).multiplyScalar(direction>0?.8:1.25);offset.clampLength(this.controls.minDistance,this.controls.maxDistance);this.camera.position.copy(this.controls.target).add(offset);this.controls.update();}
  rotate(direction:number){const spherical=new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));spherical.theta+=direction*.15;this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(spherical));this.controls.update();}
  getState(){return {ready:!!this.root,mode:this.mode,playing:this.playing,time:this.time,lod:0,visible:this.visible,renderFrame:this.renderer.info.render.frame,renderTriangles:this.renderer.info.render.triangles,camera:this.camera.position.toArray(),target:this.controls.target.toArray(),bounds:this.root?new THREE.Box3().setFromObject(this.root).getSize(new THREE.Vector3()).toArray():null,memory:{...this.renderer.info.memory},rig:this.motion?.getState()};}
  private render=(now:number)=>{
    if(this.dead)return;this.frame=requestAnimationFrame(this.render);
    const delta=Math.min((now-this.lastFrame)/1000,.08);this.lastFrame=now;
    if(!this.visible||document.hidden)return;
    if(this.playing&&this.mode!=='still'){this.time=(this.time+delta)%(this.mode==='walk'?1.2:4);this.motion?.apply(this.mode,this.time);this.dirty=true;}
    this.controls.update();
    if(this.dirty){this.renderer.render(this.scene,this.camera);this.dirty=false;
      if(this.root&&!this.announced){this.announced=true;this.host.dataset.ready='true';this.callbacks.ready();}
    }
  };
  dispose(){if(this.dead)return;this.dead=true;this.generation++;cancelAnimationFrame(this.frame);this.resizeObserver.disconnect();this.intersection.disconnect();this.controls.dispose();if(this.root)disposeModel(this.root);disposeModel(this.scene);this.environment.dispose();this.renderer.domElement.removeEventListener('webglcontextlost',this.contextLost);this.renderer.dispose();this.renderer.domElement.remove();}
}
