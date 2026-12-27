import * as THREE from './vendor/three.module.js';
import {ROOMS,DUCK,clearSight} from './rooms.js?v=duck-online-v1';
import {createDuck} from './duck-model.js?v=duck-waves-v1';

function seeded(seed=78){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function surfaceTexture(kind){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d'),random=seeded(kind==='wall'?17:39);
  ctx.fillStyle=kind==='wall'?'#b4a35f':kind==='floor'?'#8a7952':'#c2bd93';ctx.fillRect(0,0,256,256);
  const image=ctx.getImageData(0,0,256,256);
  for(let i=0;i<image.data.length;i+=4){const noise=(random()-.5)*(kind==='floor'?34:15);for(let c=0;c<3;c++)image.data[i+c]+=noise;}
  ctx.putImageData(image,0,0);
  if(kind==='wall'){
    ctx.strokeStyle='#746a3520';ctx.lineWidth=.7;
    for(let y=-16;y<280;y+=32)for(let x=-12;x<280;x+=24){
      const px=x+(y%64?12:0);ctx.beginPath();ctx.moveTo(px,y-9);ctx.bezierCurveTo(px+9,y-2,px+9,y+4,px,y+12);ctx.bezierCurveTo(px-9,y+4,px-9,y-2,px,y-9);ctx.stroke();
      ctx.beginPath();ctx.moveTo(px-5,y+2);ctx.lineTo(px+5,y+2);ctx.stroke();
    }
    ctx.fillStyle='#514c2326';ctx.fillRect(255,0,1,256);
  }else if(kind==='ceiling'){
    ctx.strokeStyle='#645f4a70';ctx.lineWidth=2;ctx.strokeRect(0,0,256,256);ctx.strokeStyle='#ded7ae90';ctx.lineWidth=1;ctx.strokeRect(3,3,250,250);
  }
  const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}
function exitSignTexture(arrow='forward'){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=224;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#e8edcc';ctx.fillRect(0,0,768,224);
  ctx.fillStyle='#145d3a';ctx.fillRect(9,9,750,206);
  ctx.strokeStyle='#e8edcc';ctx.lineWidth=4;ctx.strokeRect(22,22,724,180);
  ctx.fillStyle='#f3f3d6';ctx.textAlign=arrow?'left':'center';ctx.textBaseline='middle';
  ctx.font='bold 112px Arial, sans-serif';ctx.fillText('ÇIKIŞ',arrow?52:384,118);
  if(arrow){
    // The same four cached arrows describe the route in each wall's local view.
    // Paths avoid platform-dependent arrow-font substitutions.
    ctx.save();ctx.translate(628,112);ctx.rotate({forward:0,right:Math.PI/2,back:Math.PI,left:-Math.PI/2}[arrow]??0);
    ctx.beginPath();ctx.moveTo(0,-65);ctx.lineTo(-58,-3);ctx.lineTo(-21,-3);
    ctx.lineTo(-21,63);ctx.lineTo(21,63);ctx.lineTo(21,-3);ctx.lineTo(58,-3);ctx.closePath();ctx.fill();ctx.restore();
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}

function snowflake(ctx,x,y,r){
  ctx.save();ctx.translate(x,y);ctx.scale(r,r);ctx.lineWidth=.09;ctx.lineCap='round';
  ctx.beginPath();
  for(let arm=0;arm<6;arm++){
    ctx.moveTo(0,0);ctx.lineTo(0,-1);
    for(const side of [-1,1]){
      ctx.moveTo(0,-.58);ctx.lineTo(side*.25,-.81);
      ctx.moveTo(0,-.29);ctx.lineTo(side*.19,-.4);
    }
    ctx.rotate(Math.PI/3);
  }
  ctx.stroke();ctx.restore();
}
function powerBoxTexture(ice=false){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  if(ice){
    const fill=ctx.createLinearGradient(0,10,200,256);
    fill.addColorStop(0,'#008dae');fill.addColorStop(.6,'#064180');fill.addColorStop(1,'#0b2553');
    ctx.fillStyle='#b6faff';ctx.fillRect(0,0,256,256);
    ctx.fillStyle=fill;ctx.fillRect(9,9,238,238);
    ctx.strokeStyle='#52eaff';ctx.lineWidth=4;ctx.strokeRect(19,19,218,218);
    ctx.strokeStyle='#efffff';snowflake(ctx,128,128,88);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
  }
  ctx.fillStyle='#efd270';ctx.fillRect(0,0,256,256);
  ctx.fillStyle='#154e54';ctx.fillRect(17,17,222,222);
  ctx.strokeStyle='#61e4d4';ctx.lineWidth=5;ctx.strokeRect(26,26,204,204);
  ctx.fillStyle='#fff2b5';ctx.font='bold 184px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('?',128,141);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return texture;
}

function segment(parent,from,to,width,material,end=width*.6){
  const start=new THREE.Vector3(...from),delta=new THREE.Vector3(...to).sub(start);
  const part=new THREE.Mesh(new THREE.CylinderGeometry(end,width,delta.length(),6),material);
  part.position.copy(start).addScaledVector(delta,.5);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  parent.add(part);return part;
}

// The controlled pursuer is an articulated, ember-lit variant of the long-limbed helpers.
function createHunter(){
  const root=new THREE.Group(),body=new THREE.Group();root.add(body);
  const shell=new THREE.MeshStandardMaterial({color:0x291a20,flatShading:true,roughness:.43,metalness:.35});
  const bone=new THREE.MeshStandardMaterial({color:0x594134,flatShading:true,roughness:.7});
  const ember=new THREE.MeshBasicMaterial({color:0xff541c,toneMapped:false});
  const core=new THREE.MeshBasicMaterial({color:0xffe589,toneMapped:false});
  const facet=new THREE.IcosahedronGeometry(1,0);
  const oval=(group,x,y,z,w,h,d,material)=>{
    const o=new THREE.Mesh(facet,material);o.scale.set(w,h,d);o.position.set(x,y,z);group.add(o);return o;
  };
  // Vertical coordinates are relative to the monster centre at 1.35 m.
  oval(body,0,.87,-.08,.38,.35,.31,shell);
  oval(body,0,.38,0,.46,.34,.24,shell);
  oval(body,0,.42,-.215,.135,.18,.08,ember);
  oval(body,0,.43,-.27,.06,.09,.045,core);
  oval(body,0,-.32,0,.23,.13,.14,bone);
  segment(body,[0,-.35,0],[0,.7,.05],.11,shell,.08);
  const limbs=[];
  for(const side of[-1,1]){
    const eye=oval(body,side*.135,.87,-.35,.12,.055,.036,core);eye.rotation.z=side*.32;
    segment(body,[side*.21,1.03,-.08],[side*.39,1.43,.06],.135,shell,.007);
    segment(body,[side*.35,1.34,.03],[side*.39,1.43,.06],.04,ember,.005);
    segment(body,[side*.02,.68,.15],[side*.46,.42,.1],.04,ember,.018);
    for(let i=0;i<3;i++)segment(body,[side*.06,.09+.1*i,-.12],[side*(.24+.045*i),.25+.105*i,-.13],.039,bone);
    const arm=new THREE.Group(),leg=new THREE.Group();body.add(arm,leg);
    arm.position.set(side*.44,.48,0);leg.position.set(side*.13,-.33,0);
    oval(arm,0,0,0,.145,.135,.16,shell);
    oval(arm,0,.05,0,.15,.046,.165,ember);
    segment(arm,[0,0,0],[side*.23,-.81,.19],.08,shell);
    segment(arm,[side*.23,-.81,.19],[side*.37,-1.34,-.26],.074,bone);
    oval(arm,side*.37,-1.36,-.27,.135,.115,.095,shell);
    for(let j=-1;j<=1;j++)segment(arm,[side*.37+j*.065,-1.4,-.28],[side*.34+j*.13,-1.73+Math.abs(j)*.1,-.4],.033,shell,.004);
    segment(leg,[0,0,0],[side*.16,-.43,-.15],.078,shell);
    segment(leg,[side*.16,-.43,-.15],[side*.2,-.95,.02],.052,bone);
    oval(leg,side*.2,-.95,-.06,.095,.064,.19,shell);
    limbs.push({arm,leg,side});
  }
  function pose(monster,time,frozen){
    root.rotation.y=-monster.heading*Math.PI/180;
    ember.color.setHex(frozen?0x4acfff:0xff541c);
    core.color.setHex(frozen?0xe6ffff:0xffe589);
    body.position.y=frozen?0:.022*Math.sin(time*6);
    for(const {arm,leg,side} of limbs){
      const step=frozen||!monster.moving?0:side*Math.sin(time*6);
      leg.rotation.x=step*.21;arm.rotation.x=.13-step*.15;
    }
  }
  return {root,pose};
}

function createIce(){
  const root=new THREE.Group();
  const shell=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({
    color:0x6ddcff,transparent:true,opacity:.28,depthWrite:false,toneMapped:false
  }));
  const edges=new THREE.LineSegments(new THREE.EdgesGeometry(shell.geometry),
    new THREE.LineBasicMaterial({color:0xceffff,transparent:true,opacity:.94,depthWrite:false,toneMapped:false}));
  const crystals=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),new THREE.MeshStandardMaterial({
    color:0x85edff,emissive:0x217fa8,roughness:.23,flatShading:true
  }),12);
  const dummy=new THREE.Object3D();
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    dummy.position.set(Math.cos(a)*.71,-.6,Math.sin(a)*.71);
    dummy.scale.set(.1,.22+.09*(i%3),.1);dummy.rotation.set(Math.sin(a)*.42,0,-Math.cos(a)*.42);
    dummy.updateMatrix();crystals.setMatrixAt(i,dummy.matrix);
  }
  root.add(shell,edges,crystals);root.visible=false;return root;
}

function frostBorder(){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=576;
  const ctx=canvas.getContext('2d'),random=seeded(129);
  const gradient=ctx.createRadialGradient(512,288,0,512,288,590);
  gradient.addColorStop(.4,'#00beff00');gradient.addColorStop(.8,'#009ad161');gradient.addColorStop(1,'#a7faffec');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,1024,576);
  ctx.strokeStyle='#deffff';
  for(let i=0;i<100;i++){
    ctx.globalAlpha=.19+random()*.56;
    const edge=i%2;
    snowflake(ctx,edge?random()*1024:(i%4===0?0:1024),edge?(i%4===1?0:576):random()*576,8+random()*37);
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  const border=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,fog:false,toneMapped:false
  }));
  border.position.z=-.06;border.renderOrder=5;
  return border;
}

export class RoomScene{
  constructor(canvas){
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#625d38');this.scene.fog=new THREE.Fog('#817547',12,65);
    this.camera=new THREE.PerspectiveCamera(66,1,.04,110);
    this.scene.add(new THREE.HemisphereLight(0xfff4c4,0x5b4c2f,2.1));
    this.scene.add(new THREE.AmbientLight(0xbab176,.4));
    const sun=new THREE.DirectionalLight(0xfff3b9,1.1);sun.position.set(-2,6,2);this.scene.add(sun);
    this.localLights=[];
    for(let i=0;i<4;i++){const light=new THREE.PointLight(0xffffd2,22,23,2);this.localLights.push(light);this.scene.add(light);}
    const wallMap=surfaceTexture('wall'),floorMap=surfaceTexture('floor'),ceilingMap=surfaceTexture('ceiling');
    this.materials={
      wall:new THREE.MeshStandardMaterial({map:wallMap,roughness:.98}),
      trim:new THREE.MeshStandardMaterial({color:0x8d8252,roughness:1}),
      floor:new THREE.MeshStandardMaterial({map:floorMap,roughness:1,color:0xc4b993}),
      ceiling:new THREE.MeshStandardMaterial({map:ceilingMap,roughness:1}),
      lamp:new THREE.MeshBasicMaterial({color:0xffffe1}),
      rim:new THREE.MeshStandardMaterial({color:0x797556,roughness:.9}),
      dust:new THREE.PointsMaterial({color:0xfff6c1,size:.018,transparent:true,opacity:.36,depthWrite:false})
    };
    this.cube=new THREE.BoxGeometry(1,1,1);this.origin={x:0,z:0};this.layoutId=null;this.worldGroup=null;
    this.signMaterials={
      arrows:Object.fromEntries(['forward','right','back','left'].map(arrow=>[arrow,new THREE.MeshBasicMaterial({map:exitSignTexture(arrow),toneMapped:false})])),
      destination:new THREE.MeshBasicMaterial({map:exitSignTexture(false),toneMapped:false}),
      backing:new THREE.MeshStandardMaterial({color:0x174a32,roughness:.72}),
      screws:new THREE.MeshStandardMaterial({color:0xd3d0b7,roughness:.35,metalness:.6}),
      glow:new THREE.MeshBasicMaterial({color:0xa9ffc2,toneMapped:false}),
      frame:new THREE.MeshStandardMaterial({color:0x32754b,emissive:0x176c3c,emissiveIntensity:.7,roughness:.5}),
      door:new THREE.MeshStandardMaterial({color:0x164d31,emissive:0x0f6c39,emissiveIntensity:.5,roughness:.66,side:THREE.DoubleSide}),
      threshold:new THREE.MeshBasicMaterial({color:0x68efa1,transparent:true,opacity:.21,depthWrite:false})
    };
    this.signGroup=new THREE.Group();this.scene.add(this.signGroup);this.navigationId=null;
    this.exitGroup=null;this.exitKey=null;
    this.duck=createDuck();this.scene.add(this.duck.root);
    this.impact=new THREE.Group();this.impact.visible=false;this.scene.add(this.impact);
    this.impactMaterial=new THREE.MeshBasicMaterial({color:0xfff1a6,transparent:true,depthWrite:false});
    this.impactRing=new THREE.Mesh(new THREE.RingGeometry(.26,.29,40),this.impactMaterial);this.impactRing.rotation.x=-Math.PI/2;this.impact.add(this.impactRing);
    this.impactStars=[];
    const sparkGeometry=new THREE.OctahedronGeometry(.065);
    for(let i=0;i<6;i++){const spark=new THREE.Mesh(sparkGeometry,this.impactMaterial);this.impactStars.push(spark);this.impact.add(spark);}
    this.wallHits=0;this.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;
    const ctx=shadowCanvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,1,32,32,32);gradient.addColorStop(0,'#151b11aa');gradient.addColorStop(1,'#151b1100');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
    const shadowMap=new THREE.CanvasTexture(shadowCanvas);
    this.shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.5*DUCK.scale,1.4*DUCK.scale),new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));this.shadow.rotation.x=-Math.PI/2;this.shadow.position.y=.012;this.scene.add(this.shadow);
    const monsterMap=new THREE.TextureLoader().load('./assets/monster.webp');monsterMap.colorSpace=THREE.SRGBColorSpace;
    // Actor pools share textures, geometry and materials across the whole run.
    this.monsterMaterial=new THREE.SpriteMaterial({map:monsterMap,transparent:true,alphaTest:.1,color:0xb8b29a});
    this.monsterShadowGeometry=new THREE.PlaneGeometry(2.3,1.7);
    this.monsterShadowMaterial=new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false});
    this.monsterPool=[];this.boxPool=[];
    this.boxMaterials={
      body:new THREE.MeshStandardMaterial({map:powerBoxTexture(),roughness:.34,metalness:.15,emissive:0x89c4a4,emissiveIntensity:.32}),
      ribbon:new THREE.MeshStandardMaterial({color:0xf3d775,roughness:.26,metalness:.45,emissive:0xd6a837,emissiveIntensity:.35}),
      halo:new THREE.MeshBasicMaterial({color:0x78ead5,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide,toneMapped:false})
    };
    this.boxHaloGeometry=new THREE.RingGeometry(.44,.48,36);
    this.powerEffect=new THREE.Group();this.scene.add(this.powerEffect);
    this.powerHaloMaterial=new THREE.MeshBasicMaterial({color:0x8df5db,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
    this.powerRing=new THREE.Mesh(new THREE.RingGeometry(.59,.63,48),this.powerHaloMaterial);this.powerRing.rotation.x=-Math.PI/2;this.powerEffect.add(this.powerRing);
    this.powerShieldMaterial=new THREE.MeshBasicMaterial({color:0x8df5db,transparent:true,opacity:.11,depthWrite:false,toneMapped:false});
    this.powerShield=new THREE.Mesh(new THREE.SphereGeometry(.62,24,16),this.powerShieldMaterial);this.powerEffect.add(this.powerShield);
    this.powerEffect.visible=false;
    this.lookTarget=new THREE.Vector3();this.followPosition=new THREE.Vector3();this.started=false;
    this.resize();this.onResize=()=>this.resize();addEventListener('resize',this.onResize);
  }
  buildRooms(layout){
    // Only nine nearby blocks are drawn. GPU geometry is released on a block
    // change; coordinates are rebased so distant travel retains smooth motion.
    if(this.worldGroup){
      this.scene.remove(this.worldGroup);
      this.worldGroup.traverse(item=>{if(item.geometry&&item.geometry!==this.cube)item.geometry.dispose();if(item.isInstancedMesh)item.dispose?.();});
    }
    this.worldGroup=new THREE.Group();this.scene.add(this.worldGroup);
    this.origin={...layout.origin};this.layoutId=layout.id;this.started=false;
    const group=this.worldGroup,dummy=new THREE.Object3D(),ox=this.origin.x,oz=this.origin.z;
    const walls=new THREE.InstancedMesh(this.cube,this.materials.wall,layout.walls.length);
    const trim=new THREE.InstancedMesh(this.cube,this.materials.trim,layout.walls.length);
    layout.walls.forEach((wall,index)=>{
      dummy.position.set(wall.x-ox,wall.h/2,wall.z-oz);dummy.scale.set(wall.w,wall.h,wall.d);dummy.updateMatrix();walls.setMatrixAt(index,dummy.matrix);
      dummy.position.y=.055;dummy.scale.set(wall.w+.045,.11,wall.d+.045);dummy.updateMatrix();trim.setMatrixAt(index,dummy.matrix);
    });group.add(walls,trim);
    const width=(layout.maxX-layout.minX+1)*ROOMS.cellSize,depth=(layout.maxZ-layout.minZ+1)*ROOMS.cellSize;
    const centerX=(layout.minX+layout.maxX)*ROOMS.cellSize/2-ox,centerZ=(layout.minZ+layout.maxZ)*ROOMS.cellSize/2-oz;
    this.materials.floor.map.repeat.set(width*1.6,depth*1.6);this.materials.ceiling.map.repeat.set(width,depth);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),this.materials.floor);floor.rotation.x=-Math.PI/2;floor.position.set(centerX,0,centerZ);group.add(floor);
    const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),this.materials.ceiling);ceiling.rotation.x=Math.PI/2;ceiling.position.set(centerX,ROOMS.ceiling,centerZ);group.add(ceiling);
    const fixtures=[];
    for(const room of layout.rooms)for(const x of[-4.3,4.3])for(const z of[-4.3,4.3])fixtures.push({x:room.x+x,z:room.z+z});
    const lamps=new THREE.InstancedMesh(this.cube,this.materials.lamp,fixtures.length);
    const rims=new THREE.InstancedMesh(this.cube,this.materials.rim,fixtures.length);
    fixtures.forEach((p,i)=>{dummy.position.set(p.x-ox,ROOMS.ceiling-.028,p.z-oz);dummy.scale.set(.83,.025,1.5);dummy.updateMatrix();rims.setMatrixAt(i,dummy.matrix);dummy.position.y-=.019;dummy.scale.set(.74,.018,1.4);dummy.updateMatrix();lamps.setMatrixAt(i,dummy.matrix);});group.add(rims,lamps);
    const random=seeded(63),positions=new Float32Array(6000);
    for(let i=0;i<2000;i++){positions[i*3]=centerX+(random()-.5)*width;positions[i*3+1]=random()*(ROOMS.ceiling-.1);positions[i*3+2]=centerZ+(random()-.5)*depth;}
    const dust=new THREE.BufferGeometry();dust.setAttribute('position',new THREE.BufferAttribute(positions,3));group.add(new THREE.Points(dust,this.materials.dust));
    // A chunk change also rebases signs, even if the navigation cell is unchanged.
    this.navigationId=null;
  }
  buildSigns(layout){
    this.signGroup.traverse(item=>{if(item.geometry&&item.geometry!==this.cube)item.geometry.dispose();});
    this.signGroup.clear();this.navigationId=layout.navigationId??layout.id;
    const half=ROOMS.cellSize/2,jambOffset=(half+ROOMS.doorWidth/2)/2;
    const width=Math.min(2.85,(ROOMS.cellSize-ROOMS.doorWidth)/2-.4),height=.83;
    const mountPanel=(sign,wallDX,wallDZ,primary=false)=>{
      const dx=sign.dx,dz=sign.dz,tx=-wallDZ,tz=wallDX;
      const doorX=sign.x+wallDX*half,doorZ=sign.z+wallDZ*half;
      // A repeater uses a closed wall's centre when possible, or a real jamb
      // when this side also has a doorway. Nothing occupies the doorway hole.
      let placement=null;
      for(const offset of primary?[jambOffset,-jambOffset]:[0,jambOffset,-jambOffset]){
        const x=doorX+tx*offset,z=doorZ+tz*offset;
        const wall=layout.walls.find(w=>{
          const along=wallDX!==0?w.d:w.w,across=wallDX!==0?w.w:w.d;
          const centerAcross=wallDX!==0?Math.abs(w.x-doorX):Math.abs(w.z-doorZ);
          const centerAlong=wallDX!==0?Math.abs(w.z-z):Math.abs(w.x-x);
          return across<ROOMS.wallThickness+.1&&centerAcross<.02&&centerAlong+width/2<along/2-.06&&w.h>2.95;
        });
        if(wall){placement={x:x-wallDX*(ROOMS.wallThickness/2+.035),z:z-wallDZ*(ROOMS.wallThickness/2+.035)};break;}
      }
      if(!placement)return;
      const nx=-wallDX,nz=-wallDZ;
      const right=dx*nz-dz*nx,forward=-(dx*nx+dz*nz);
      const arrow=Math.abs(right)>.5?(right>0?'right':'left'):(forward>0?'forward':'back');
      const panel=new THREE.Group();panel.position.set(placement.x-this.origin.x,2.5,placement.z-this.origin.z);
      panel.rotation.y=Math.atan2(nx,nz);
      const backing=new THREE.Mesh(new THREE.BoxGeometry(width+.08,height+.08,.045),this.signMaterials.backing);panel.add(backing);
      const face=new THREE.Mesh(new THREE.PlaneGeometry(width,height),this.signMaterials.arrows[arrow]);face.position.z=.025;panel.add(face);
      const strip=new THREE.Mesh(this.cube,this.signMaterials.glow);strip.scale.set(width-.1,.035,.018);strip.position.set(0,height/2+.02,.03);panel.add(strip);
      for(const x of[-width/2+.075,width/2-.075])for(const y of[-height/2+.075,height/2-.075]){
        const screw=new THREE.Mesh(new THREE.CircleGeometry(.018,6),this.signMaterials.screws);screw.position.set(x,y,.027);panel.add(screw);
      }
      panel.userData={cellX:sign.cellX,cellZ:sign.cellZ,dx,dz,distance:sign.distance,arrow,repeater:!primary,wallDX,wallDZ};this.signGroup.add(panel);
    };
    const path=layout.pathToExit??[],indices=new Map(path.map((cell,index)=>[`${cell.x},${cell.z}`,index]));
    for(const sign of layout.signs??[]){
      if(Math.abs(sign.dx)+Math.abs(sign.dz)!==1)continue;
      mountPanel(sign,sign.dx,sign.dz,true);
      const id=`${sign.cellX},${sign.cellZ}`,index=indices.get(id),previous=index>0?path[index-1]:null;
      const turn=previous&&(sign.cellX-previous.x!==sign.dx||sign.cellZ-previous.z!==sign.dz);
      if(id!==layout.navigationId&&!turn)continue;
      // Three views of each current/turn room make the instruction visible on
      // approach, rather than only beside the outgoing door at close range.
      for(const[wallDX,wallDZ]of[[0,-1],[1,0],[0,1],[-1,0]]){
        if(wallDX===sign.dx&&wallDZ===sign.dz)continue;
        mountPanel(sign,wallDX,wallDZ);
      }
    }
  }
  updateExit(layout){
    const exit=layout.exit;
    const key=exit?`${exit.x},${exit.z},${exit.radius}`:null;
    if(this.exitKey!==key){
      if(this.exitGroup){this.scene.remove(this.exitGroup);this.exitGroup.traverse(item=>{if(item.geometry&&item.geometry!==this.cube)item.geometry.dispose();});}
      this.exitGroup=null;this.exitKey=key;
      if(exit){
        const group=new THREE.Group();
        const box=(width,height,depth,x,y,z,material)=>{const mesh=new THREE.Mesh(this.cube,material);mesh.scale.set(width,height,depth);mesh.position.set(x,y,z);group.add(mesh);return mesh;};
        for(const x of[-2,2]){
          box(.2,3.12,.35,x,1.56,0,this.signMaterials.frame);
          box(.042,2.91,.37,x,1.55,0,this.signMaterials.glow);
        }
        box(4.2,.2,.35,0,3.06,0,this.signMaterials.frame);
        box(3.84,.045,.38,0,2.98,0,this.signMaterials.glow);
        const door=new THREE.Mesh(new THREE.PlaneGeometry(3.78,2.95),this.signMaterials.door);door.position.y=1.48;group.add(door);
        // This frame is a destination visual; movement keeps the same circular
        // reach radius supplied by the run state and adds no collision surface.
        for(const side of[-1,1]){
          box(.055,1.9,.028,-1.48,1.43,side*.018,this.signMaterials.frame);
          box(3.02,.055,.028,0,.48,side*.018,this.signMaterials.frame);
          box(3.02,.055,.028,0,2.39,side*.018,this.signMaterials.frame);
          box(.09,.43,.095,1.37,1.27,side*.085,this.signMaterials.screws);
        }
        box(3.18,.79,.12,0,3.44,0,this.signMaterials.backing);
        for(const side of[-1,1]){
          const sign=new THREE.Mesh(new THREE.PlaneGeometry(3.1,.71),this.signMaterials.destination);sign.position.set(0,3.44,side*.065);sign.rotation.y=side<0?Math.PI:0;group.add(sign);
        }
        const threshold=new THREE.Mesh(new THREE.RingGeometry(Math.max(.1,exit.radius-.18),exit.radius,64),this.signMaterials.threshold);threshold.rotation.x=-Math.PI/2;threshold.position.y=.019;group.add(threshold);
        const light=new THREE.PointLight(0x71ffa4,17,9,2);light.position.set(0,2.3,.55);group.add(light);
        const approach=layout.pathToExit?.at(-2),cell=exit.cell;
        if(approach&&cell)group.rotation.y=Math.atan2(approach.x-cell.x,approach.z-cell.z);
        this.exitGroup=group;this.scene.add(group);
      }
    }
    if(this.exitGroup){
      this.exitGroup.position.set(exit.x-this.origin.x,0,exit.z-this.origin.z);
      const cell=exit.cell??{x:Math.round(exit.x/ROOMS.cellSize),z:Math.round(exit.z/ROOMS.cellSize)};
      this.exitInLayout=cell.x>=layout.minX&&cell.x<=layout.maxX&&cell.z>=layout.minZ&&cell.z<=layout.maxZ;
    }
  }
  monsterVisual(index){
    if(this.monsterPool[index])return this.monsterPool[index];
    const sprite=new THREE.Sprite(this.monsterMaterial);sprite.scale.set(2.05,2.7,1);
    const shadow=new THREE.Mesh(this.monsterShadowGeometry,this.monsterShadowMaterial);shadow.rotation.x=-Math.PI/2;
    this.scene.add(sprite,shadow);const pair={sprite,shadow};this.monsterPool.push(pair);return pair;
  }
  buildOnline(){
    const world=new THREE.Group(),view=new THREE.Group(),hunter=createHunter();
    const shadow=new THREE.Mesh(this.monsterShadowGeometry,this.monsterShadowMaterial);
    shadow.rotation.x=-Math.PI/2;
    const ice={duck:createIce(),monster:createIce()};
    world.add(hunter.root,shadow,ice.duck,ice.monster);
    const beam=new THREE.Group();
    for(const [radius,color,opacity] of [[.022,0xf0ffff,1],[.082,0x38dfff,.37]]){
      const material=new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,opacity,toneMapped:false});
      beam.add(new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,1,8),material));
    }
    world.add(beam);
    const border=frostBorder(),claws=[];
    const dark=new THREE.MeshStandardMaterial({color:0x24171b,roughness:.54});
    const tips=new THREE.MeshBasicMaterial({color:0xff622d,toneMapped:false});
    for(const side of [-1,1]){
      const claw=new THREE.Group();
      for(let i=0;i<3;i++){
        const x=side*i*.041,y=.04*Math.sin(i*1.4);
        const joint=[x,y+.068,-.025];
        segment(claw,[x-side*.012,-.06,.04],joint,.025,dark,.016);
        segment(claw,joint,[x-side*.021,y+.107,-.07],.015,tips,.002);
      }
      view.add(claw);claws.push({side,claw});
    }
    view.add(border);this.scene.add(world,this.camera);this.camera.add(view);
    this.iceBox={
      body:new THREE.MeshBasicMaterial({map:powerBoxTexture(true),toneMapped:false,transparent:true,depthWrite:false}),
      ribbon:new THREE.MeshBasicMaterial({color:0x75efff,toneMapped:false,transparent:true,depthWrite:false}),
      halo:new THREE.MeshBasicMaterial({color:0x5defff,transparent:true,opacity:.86,depthWrite:false,side:THREE.DoubleSide,toneMapped:false})
    };
    this.onlineFX={world,view,hunter,shadow,ice,beam,border,claws,tips,
      a:new THREE.Vector3(),b:new THREE.Vector3(),axis:new THREE.Vector3(0,1,0)};
  }
  updateOnline(state,intro){
    const online=!intro&&state.online;
    if(!this.onlineFX&&!online)return;
    if(!this.onlineFX)this.buildOnline();
    const {world,view,hunter,shadow,ice,beam,border,claws,tips,a,b,axis}=this.onlineFX;
    world.visible=view.visible=Boolean(online);
    if(!online)return;
    const {monster,role,frozen}=online,p=state.player,time=state.elapsed??0;
    const first=role==='monster',viewer=first?monster:p,other=first?p:monster;
    const ox=this.origin.x,oz=this.origin.z;
    const sight=Math.hypot(p.x-monster.x,p.z-monster.z)<60&&clearSight(viewer,other,state.maze.layout.walls);
    this.duck.root.visible=this.shadow.visible=!first||sight;
    hunter.root.visible=shadow.visible=!first&&sight;
    hunter.root.position.set(monster.x-ox,monster.y,monster.z-oz);
    hunter.pose(monster,time,frozen.monster>0);
    shadow.position.set(monster.x-ox,.015,monster.z-oz);
    ice.duck.visible=frozen.duck>0&&this.duck.root.visible;
    ice.monster.visible=frozen.monster>0&&hunter.root.visible;
    ice.duck.position.copy(this.duck.root.position);ice.duck.position.y+=.09;
    ice.duck.scale.set(.56,.48,.51);
    ice.monster.position.copy(hunter.root.position);ice.monster.scale.set(1.23,1.82,1.12);
    const tan=Math.tan(this.camera.fov*Math.PI/360);
    border.visible=frozen[role]>0;
    border.scale.set(.12*tan*this.camera.aspect,.12*tan,1);
    border.material.opacity=Math.min(1,frozen[role]*3);
    tips.color.setHex(frozen.monster>0?0x9eeaff:online.canCast?0x51faff:0xff622d);
    for(const {claw,side} of claws){
      claw.visible=first;
      const sway=monster.moving&&!frozen.monster&&!this.reducedMotion ? .012*Math.sin(time*8+side) : 0;
      claw.position.set(side*.53*tan*this.camera.aspect*.80,-.54*tan+sway,-.5);
      claw.rotation.z=side*.17;
    }
    // A short bolt at the start of the five-second immobilization. Neither the
    // beam nor the ice is ever drawn through a closed wall or around a corner.
    const seconds=Math.max(frozen.duck,frozen.monster);
    beam.visible=sight&&seconds>4.48;
    if(beam.visible){
      a.copy(this.duck.root.position);a.y+=.14;
      b.copy(hunter.root.position);b.y+=.38;
      if(first){
        // Offset the camera-side endpoint, so the line does not fill the eye.
        b.set(.21,-.14,-.49).applyQuaternion(this.camera.quaternion).add(this.camera.position);
      }
      beam.position.lerpVectors(a,b,.5);
      const length=b.sub(a).length();
      beam.quaternion.setFromUnitVectors(axis,b.normalize());
      const width=Math.max(.05,(seconds-4.48)/.52);
      beam.scale.set(width,length,width);
    }
  }
  boxVisual(index){
    if(this.boxPool[index])return this.boxPool[index];
    const root=new THREE.Group(),body=new THREE.Group();root.add(body);
    const box=new THREE.Mesh(this.cube,this.boxMaterials.body);box.scale.setScalar(.68);body.add(box);
    for(const axis of['x','z']){
      const band=new THREE.Mesh(this.cube,this.boxMaterials.ribbon);band.scale.set(axis==='x'?.73:.09,.025,axis==='z'?.73:.09);band.position.y=.355;body.add(band);
    }
    const halo=new THREE.Mesh(this.boxHaloGeometry,this.boxMaterials.halo);halo.rotation.x=-Math.PI/2;halo.position.y=-.39;root.add(halo);
    this.scene.add(root);const visual={root,body,halo,box};this.boxPool.push(visual);return visual;
  }
  updateActors(state,intro){
    const monsters=state.monsters??(state.monster?[state.monster]:[]),boxes=state.boxes??[];
    const time=state.elapsed??0,ox=this.origin.x,oz=this.origin.z;
    const online=!intro&&state.online;
    const viewer=online?.role==='monster'?online.monster:state.player;
    const visible=point=>!online||(Math.hypot(point.x-viewer.x,point.z-viewer.z)<55&&clearSight(viewer,point,state.maze.layout.walls));
    const power=state.power?.remaining>0?state.power.type:null;
    this.monsterMaterial.color.set(power==='freeze'?0x8ce5fa:power==='slow'?0xc6a1ed:0xb8b29a);
    for(let i=0;i<monsters.length;i++){
      const monster=monsters[i],visual=this.monsterVisual(i),animation=power==='freeze'?0:time;
      const jitter=monster.stage==='chasing'?Math.sin(animation*34+i)*.022:0;
      const nearby=online?.role==='monster'&&Math.hypot(viewer.x-monster.x,viewer.z-monster.z)<.85;
      visual.sprite.visible=visual.shadow.visible=!intro&&!nearby&&visible(monster);
      visual.sprite.position.set(monster.x-ox+jitter,1.36+Math.sin(animation*10+i)*.035,monster.z-oz);
      visual.sprite.scale.x=2.05+Math.sin(animation*9+i)*.045;
      visual.shadow.position.set(monster.x-ox,.015,monster.z-oz);
    }
    for(let i=monsters.length;i<this.monsterPool.length;i++)this.monsterPool[i].sprite.visible=this.monsterPool[i].shadow.visible=false;
    // Keep two spare actors for wave transitions, releasing scene references
    // after a reset instead of retaining the largest wave forever.
    while(this.monsterPool.length>monsters.length+2){const visual=this.monsterPool.pop();this.scene.remove(visual.sprite,visual.shadow);}
    // Once armed, see the opponent through pickups that cannot be collected.
    if(online)this.iceBox.body.opacity=this.iceBox.ribbon.opacity=online.charges[online.role] ? .18 : 1;
    for(let i=0;i<boxes.length;i++){
      const box=boxes[i],visual=this.boxVisual(i),phase=time*1.3+i*.7;
      visual.root.visible=!intro&&visible(box);visual.root.userData.boxId=box.id;
      const materials=online?this.iceBox:this.boxMaterials;
      visual.box.material=materials.body;visual.halo.material=materials.halo;
      visual.body.children[1].material=visual.body.children[2].material=materials.ribbon;
      visual.root.position.set(box.x-ox,box.y+Math.sin(phase)*.05,box.z-oz);
      visual.body.rotation.y=time*.65+i*.8;visual.body.rotation.z=Math.sin(phase*.8)*.045;
      visual.halo.scale.setScalar(1+Math.sin(phase*1.5)*.08);
    }
    for(let i=boxes.length;i<this.boxPool.length;i++)this.boxPool[i].root.visible=false;
    while(this.boxPool.length>boxes.length+2)this.scene.remove(this.boxPool.pop().root);
    this.powerEffect.visible=!intro&&Boolean(power);
    if(this.powerEffect.visible){
      const color=power==='boost'?0xffd777:power==='slow'?0xc8acff:power==='freeze'?0x8de7ff:0x8df5db;
      this.powerHaloMaterial.color.set(color);this.powerShieldMaterial.color.set(color);
      this.powerEffect.position.set(state.player.x-ox,state.player.y+.03,state.player.z-oz);
      this.powerRing.rotation.z=time*.6;this.powerRing.scale.setScalar(1+Math.sin(time*3)*.035);
      this.powerShield.visible=power==='shield';
    }
  }
  resize(){
    const{clientWidth:width,clientHeight:height}=this.renderer.domElement;
    this.renderer.setSize(width,height,false);this.camera.aspect=width/Math.max(1,height);this.camera.updateProjectionMatrix();
  }
  render(state,intro,dt,time){
    const layout=state.maze.layout;if(this.layoutId!==layout.id)this.buildRooms(layout);
    if(this.navigationId!==(layout.navigationId??layout.id))this.buildSigns(layout);
    this.updateExit(layout);
    const p=state.player,flight=state.flight,ox=this.origin.x,oz=this.origin.z;
    const first=!intro&&state.online?.role==='monster',viewer=first?state.online.monster:p;
    const role=intro?'intro':state.online?.role??'solo';
    if(role!==this.role){this.role=role;this.started=false;}
    this.duck.root.visible=this.shadow.visible=true;
    this.signGroup.visible=!intro&&!first;
    if(this.exitGroup){
      // Standard depth-tested meshes keep the distant exit behind room walls.
      // Fog and this local visibility limit prevent a beacon at the starting room.
      this.exitGroup.visible=!intro&&this.exitInLayout&&Math.hypot(viewer.x-layout.exit.x,viewer.z-layout.exit.z)<60;
      this.signMaterials.frame.emissiveIntensity=state.mode==='won'?1.25:.7;
      this.signMaterials.threshold.opacity=state.mode==='won'?.38:.21;
    }
    if(this.wallHits!==state.wallHits){this.wallHits=state.wallHits;this.started=false;}
    if(intro){
      this.duck.root.position.set(1.15,.5,-3.8);
      this.duck.update({...flight,leftWingAngle:75,rightWingAngle:75,heading:180,pitch:0,bank:0},.5);
      this.duck.root.rotation.y=Math.PI-.25;this.duck.root.rotation.z=Math.sin(time*.55)*.025;
      this.duck.root.position.y+=Math.sin(time*.9)*.015;
      this.camera.position.set(1.65,1.1,-1.4);this.camera.lookAt(.4,.65,-4.1);
      this.shadow.position.set(1.15,.013,-3.8);this.started=false;
    }else if(first){
      // The server's monster coordinates and heading are already interpolated.
      // Keeping the camera at the collision centre also prevents corner peeking.
      this.duck.root.position.set(p.x-ox,p.y,p.z-oz);this.duck.update(flight,p.y);
      this.shadow.position.set(p.x-ox,.013,p.z-oz);this.shadow.material.opacity=Math.max(.25,1-p.y*.2);
      const heading=viewer.heading*Math.PI/180;
      this.camera.position.set(viewer.x-ox,viewer.y+.25,viewer.z-oz);
      this.lookTarget.copy(this.camera.position);
      this.lookTarget.x+=Math.sin(heading);this.lookTarget.z-=Math.cos(heading);this.lookTarget.y-=.047;
      this.camera.lookAt(this.lookTarget);
    }else{
      this.duck.root.position.set(p.x-ox,p.y,p.z-oz);this.duck.update(flight,p.y);
      const heading=flight.heading*Math.PI/180;
      let distance=3.8;
      while(distance>.55&&!clearSight(p,{x:p.x-Math.sin(heading)*distance,z:p.z+Math.cos(heading)*distance},layout.walls))distance-=.25;
      if(state.online&&distance<=.55)distance=Math.min(distance,DUCK.radius*.75);
      this.followPosition.set(p.x-ox-Math.sin(heading)*distance,Math.min(ROOMS.ceiling-.3,p.y+.95),p.z-oz+Math.cos(heading)*distance);
      this.lookTarget.set(p.x-ox+Math.sin(heading)*2,Math.max(.55,p.y+.1),p.z-oz-Math.cos(heading)*2);
      if(!this.started){this.camera.position.copy(this.followPosition);this.started=true;}
      this.camera.position.lerp(this.followPosition,1-Math.exp(-dt*12));
      if(!clearSight(p,{x:this.camera.position.x+ox,z:this.camera.position.z+oz},layout.walls))this.camera.position.copy(this.followPosition);
      this.camera.lookAt(this.lookTarget);
      this.shadow.position.set(p.x-ox,.013,p.z-oz);this.shadow.material.opacity=Math.max(.25,1-p.y*.2);
    }
    const remaining=state.impact?.remaining??0,progress=1-remaining/(state.impact?.duration||.55);
    this.impact.visible=!intro&&remaining>0;
    if(this.impact.visible){
      if(first){
        this.impact.position.set(0,-.17,-.92).applyQuaternion(this.camera.quaternion).add(this.camera.position);
      }else this.impact.position.set(p.x-ox,p.y+.45,p.z-oz);
      this.impactRing.scale.setScalar(1+progress*2.4);this.impactMaterial.opacity=(1-progress)*.9;
      this.impactStars.forEach((spark,i)=>{const angle=i*Math.PI/3+progress*1.1,radius=.32+progress*.5;spark.position.set(Math.cos(angle)*radius,.1+Math.sin(progress*Math.PI)*.16,Math.sin(angle)*radius);spark.rotation.set(progress*3,angle,Math.PI/4);});
      if(!this.reducedMotion){const shake=Math.sin(progress*34)*(1-progress)*.035;this.camera.position.x+=shake;this.camera.position.y+=Math.cos(progress*27)*(1-progress)*.018;}
    }
    const px=intro?0:viewer.x,pz=intro?0:viewer.z;
    const anchorX=Math.round(px/ROOMS.cellSize)*ROOMS.cellSize,anchorZ=Math.round(pz/ROOMS.cellSize)*ROOMS.cellSize;
    this.localLights.forEach((light,i)=>{light.position.set(anchorX-ox+(i%2?4.3:-4.3),ROOMS.ceiling-.2,anchorZ-oz+(i<2?-4.3:4.3));light.intensity=22*(1+Math.sin(time*11.7+i*5)*.025);});
    this.updateOnline(state,intro);
    this.updateActors(state,intro);
    this.renderer.render(this.scene,this.camera);
  }
}
