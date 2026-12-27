import * as T from './vendor/three.module.js';
import {BRIDGES,CONFIG,COINS,EFFECTS,WEATHER,BIRD_COUNT,birdAt} from './festival.js?v=gokbey15';
import {createHelicopter} from './helicopter.js';
import {createEagleModel} from './eagle-model.js';

// Tracer meshes are reused across snapshots. Impact particles follow ballistic
// trajectories from the authoritative hit point, including on the result screen.
function createCombatFX(scene){
  const bolts=[],axis=new T.Vector3(0,1,0),velocity=new T.Vector3();
  const hot=new T.MeshBasicMaterial({color:'#fffccc',toneMapped:false});
  const tail=new T.MeshBasicMaterial({color:'#ff5e0b',toneMapped:false});
  function newBolt(){
    const g=new T.Group();
    const tip=new T.Mesh(new T.CylinderGeometry(.38,.38,3.5,8),hot);
    const streak=new T.Mesh(new T.CylinderGeometry(.29,.05,16,8),tail);
    tip.position.y=-1.75;streak.position.y=-11.5;
    g.add(tip,streak);scene.add(g);bolts.push(g);
    return g;
  }
  const debris=new T.Group();scene.add(debris);
  const glow=document.createElement('canvas');glow.width=glow.height=128;
  const ctx=glow.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'#fff');gradient.addColorStop(.23,'#ffed92');
  gradient.addColorStop(.49,'#ff6a00dc');gradient.addColorStop(.77,'#ca330057');gradient.addColorStop(1,'#aa270000');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(glow);map.colorSpace=T.SRGBColorSpace;
  const fire=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  const smoke=new T.Sprite(new T.SpriteMaterial({map,color:'#352e2b',transparent:true,depthWrite:false}));
  fire.renderOrder=2;smoke.renderOrder=1;debris.add(fire,smoke);
  const count=72,dirs=[],lines=new T.BufferGeometry();
  const points=new T.BufferAttribute(new Float32Array(count*6),3);
  lines.setAttribute('position',points);
  for(let i=0;i<count;i++)dirs.push(new T.Vector3().randomDirection().multiplyScalar(9+35*Math.random()));
  const sparks=new T.LineSegments(lines,new T.LineBasicMaterial({color:'#ffbc38',transparent:true,depthWrite:false,toneMapped:false}));
  sparks.frustumCulled=false;debris.add(sparks);
  let age=0,large=false;
  function clear(){debris.visible=false;for(const bolt of bolts)bolt.visible=false;}
  function burst(position,lethal){
    debris.position.copy(position);debris.visible=true;
    age=0;large=lethal;smoke.visible=large;
  }
  function step(shots,dt,eye){
    shots.forEach((p,i)=>{
      const bolt=bolts[i]??newBolt();bolt.visible=true;bolt.position.copy(p);
      velocity.set(p.vx,p.vy,p.vz).normalize();bolt.quaternion.setFromUnitVectors(axis,velocity);
      const width=Math.max(1,eye.distanceTo(bolt.position)*.006);
      bolt.scale.set(width,1,width);
    });
    for(let i=shots.length;i<bolts.length;i++)bolts[i].visible=false;
    if(!debris.visible)return;
    const t=age/(large?1.8:.48);
    if(t>=1){debris.visible=false;return;}
    age+=dt;
    const size=large?1:.38;
    fire.scale.setScalar((16+50*Math.sqrt(t))*size);
    fire.material.opacity=Math.max(0,1-t*1.9);
    smoke.scale.setScalar(16+45*t);smoke.position.y=11*t;
    smoke.material.opacity=Math.sin(t*Math.PI)*.88;
    sparks.material.opacity=1-t;
    const distance=(1-Math.exp(-3*t))*size;
    for(let i=0;i<count;i++){
      const v=dirs[i],fall=15*t*t*size;
      points.setXYZ(i*2,v.x*distance,v.y*distance-fall,v.z*distance);
      points.setXYZ(i*2+1,v.x*distance*.83,v.y*distance*.83-fall,v.z*distance*.83);
    }
    points.needsUpdate=true;
  }
  clear();
  return {clear,burst,step};
}

export function createFlightScene(canvas){
  const finish=BRIDGES.at(-1).distance;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1,.2,6000);
  const ambient=new T.HemisphereLight('#e2f3ff','#52624b',2.6),sun=new T.DirectionalLight('#fff4dd',3.5);sun.position.set(-150,260,100);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-75,right:75,top:75,bottom:-75,near:1,far:650});sun.shadow.normalBias=.1;scene.add(ambient,sun,sun.target);
  const mat=(color,roughness=.78)=>new T.MeshStandardMaterial({color,roughness});
  const M={concrete:mat('#b1b8b6'),red:mat('#cd263d'),black:mat('#151f2e'),metal:mat('#515d62'),grass:mat('#7b9267'),asphalt:mat('#545f64'),white:mat('#f8f4e9'),gold:new T.MeshStandardMaterial({color:'#ffc843',metalness:.7,roughness:.24,emissive:'#ad6612',emissiveIntensity:.25})};
  function mesh(g,m,p=scene){const o=new T.Mesh(g,m);p.add(o);return o;}
  const cube=new T.BoxGeometry();
  function box(w,h,d,x,y,z,m,p=scene){const o=mesh(cube,m,p);o.scale.set(w,h,d);o.position.set(x,y,z);o.castShadow=h>.3&&!m.isMeshBasicMaterial;o.receiveShadow=!m.isMeshBasicMaterial;return o;}
  function rod(a,b,r,m,p=scene){const v=new T.Vector3(...b).sub(new T.Vector3(...a)),o=mesh(new T.CylinderGeometry(r,r,v.length(),6),m,p);o.position.copy(new T.Vector3(...a).add(new T.Vector3(...b)).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return o;}
  const signs=new Map();
  function sign(text,w,h,color='#ffffff',bg='#162834'){
    const key=[text,color,bg].join('/');
    if(!signs.has(key)){
      const c=document.createElement('canvas');c.width=w>10?768:128;c.height=128;
      const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle=color;
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 78px Arial';ctx.fillText(text,c.width/2,67,c.width*.92);
      const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
      signs.set(key,new T.MeshBasicMaterial({map:t,toneMapped:false}));
    }
    return mesh(new T.PlaneGeometry(w,h),signs.get(key));
  }
  // Each face has its own outward normal. The hunter sees correctly oriented text.
  function signPair(parent,text,w,h,x,y,z,color,bg){
    const front=sign(text,w,h,color,bg),back=front.clone();
    front.position.set(x,y,z);back.position.set(x,y,-z);back.rotation.y=Math.PI;parent.add(front,back);
  }
  const sky=mesh(new T.SphereGeometry(5000,24,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color('#69b9ed')},bottom:{value:new T.Color('#d8eafa')}},vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v;uniform vec3 top;uniform vec3 bottom;void main(){float h=normalize(v).y;gl_FragColor=vec4(mix(bottom,top,smoothstep(-.04,.6,h)),1.);}'}));
  const ground=mesh(new T.PlaneGeometry(7200,finish+7600),M.grass);ground.rotation.x=-Math.PI/2;ground.position.set(2850,0,-finish/2);ground.receiveShadow=true;
  const sea=mesh(new T.PlaneGeometry(5000,finish+7600),new T.MeshStandardMaterial({color:'#51a9bd',roughness:.24,metalness:.3}));sea.rotation.x=-Math.PI/2;sea.position.set(-3240,-.5,-finish/2);
  const lamp=color=>new T.MeshBasicMaterial({color,toneMapped:false});
  const edge=lamp('#e3fbff'),amber=lamp('#ffc453'),threshold=lamp('#69ffae'),stop=lamp('#ff3943');
  box(44,.15,finish+720,0,.05,-finish/2,M.asphalt);
  for(let d=-336;d<finish+336;d+=24){
    box(.5,.08,10,0,.17,-d,M.white);
    for(const x of [-19,19]){
      box(.3,.08,22,x,.17,-d,M.white);
      box(.8,.35,.8,x*1.1,.28,-d,d<150||d>finish-150?amber:edge);
    }
  }
  for(const d of [-340,finish+340]){
    for(let x=-18;x<=18;x+=3){
      box(1,.4,.7,x,.3,-d,d<0?threshold:stop);
      if(Math.abs(x)>3)box(1.6,.07,21,x,.17,-d+Math.sign(d)*18,M.white);
    }
  }
  let seed=4281;const rand=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
  const walls=['#d7d4c7','#c1c7c6','#e6dfce'].map(color=>mat(color));
  for(let i=0;i<200;i++){
    const x=i%2?280+rand()*1200:-280-rand()*440,z=400-rand()*(finish+800),h=8+rand()*38;
    const w=15+rand()*30,d=18+rand()*30;
    box(w,h,d,x,h/2,z,walls[i%3]);if(i%3===0)box(w+1,1,d+1,x,h+.5,z,M.red);
  }
  // Tower-top helipad, 52 metres above the festival grounds.
  for(const x of[-12,12])for(const z of[-12,12])box(3.5,50,3.5,x,25,z,M.concrete);
  for(let y=6;y<40;y+=10)for(const z of[-12,12]){rod([-12,y,z],[12,y+10,z],.4,M.metal);rod([12,y,z],[-12,y+10,z],.4,M.metal);}
  box(31,3,31,0,49.8,0,M.black);box(37,.6,37,0,51.5,0,M.concrete);
  const pad=mesh(new T.CircleGeometry(16.5,64),M.asphalt);pad.rotation.x=-Math.PI/2;pad.position.y=51.82;
  const ring=mesh(new T.RingGeometry(13.8,14.15,80),M.white);ring.rotation.x=-Math.PI/2;ring.position.y=51.84;
  for(const x of[-3.5,3.5])box(1,.06,10,x,51.86,0,M.white);box(7,.06,1,0,51.86,0,M.white);
  for(let i=0;i<16;i++){const a=i*Math.PI/8,l=mesh(new T.SphereGeometry(.2,8,6),threshold);l.position.set(Math.cos(a)*16.5,52,Math.sin(a)*16.5);}
  signPair(scene,'GÖKBEY / KALKIŞ KULESİ',27,5,0,46.5,15.6);
  // Exact supplied festival photograph on a large LED stage wall.
  const stage=new T.Group();stage.position.set(-140,0,-85);scene.add(stage);
  box(115,4,40,0,4,0,M.black,stage);box(116,50,3,0,29,-12,M.black,stage);
  const photo=new T.TextureLoader().load('./assets/teknofest-reference.webp');photo.colorSpace=T.SRGBColorSpace;
  const led=mesh(new T.PlaneGeometry(108,48),new T.MeshBasicMaterial({map:photo}),stage);led.position.set(0,29,-10.3);
  for(const x of[-69,69]){box(18,39,3,x,24,-10,M.red,stage);for(let y=10;y<43;y+=7)box(12,4,3.5,x,y,-8,M.black,stage);}
  for(const [text,x]of[['TEKNOFEST',-30],['İSTANBUL',30]]){const s=sign(text,55,10,'#ffffff','#cd263d');s.position.set(x,61,-9);stage.add(s);}
  for(let x=-58;x<=58;x+=8){const l=mesh(new T.SphereGeometry(.55,8,6),edge,stage);l.position.set(x,55,-8);}
  const crowd=new T.InstancedMesh(new T.CylinderGeometry(.48,.65,1.65,5),mat('#ffffff'),650),heads=new T.InstancedMesh(new T.SphereGeometry(.36,6,5),mat('#c89776'),650),dummy=new T.Object3D();for(let i=0;i<650;i++){dummy.position.set(-205+rand()*130,.9,-40+rand()*125);dummy.updateMatrix();crowd.setMatrixAt(i,dummy.matrix);crowd.setColorAt(i,new T.Color(['#ba3044','#ba3044','#d7d9df','#305677','#443d50'][i%5]));dummy.position.y=2.05;dummy.updateMatrix();heads.setMatrixAt(i,dummy.matrix);}scene.add(crowd,heads);
  for(let i=0;i<2*Math.ceil(finish/105);i++){const x=(i%2?1:-1)*(85+(i%4)*24),z=-230-Math.floor(i/2)*105;box(16,5,16,x,2.5,z,i%3?M.white:M.red);const roof=mesh(new T.ConeGeometry(12,7,4),i%2?M.red:M.white);roof.rotation.y=Math.PI/4;roof.position.set(x,8,z);}
  for(let i=0;i<finish/110+2;i++){
    const x=i%2?-66:66,z=90-i*110;
    rod([x,0,z],[x,24,z],.18,M.metal);
    const flag=new T.Group();flag.position.z=z;scene.add(flag);
    signPair(flag,'☾ ★',7,4.5,x+3.6,21,.02,'#ffffff','#cd263d');
  }
  for(let i=0;i<finish/180;i++){const x=130+(i%2)*40,z=-150-i*180;box(1.8,1.8,13,x,3,z,M.white);box(16,.35,3,x,3,z+1,M.white);box(5,.25,2,x,3,z+5,M.red);}
  const lights=Object.fromEntries(Object.entries(EFFECTS).map(([key,info])=>[key,lamp(info.color)]));
  const gates=[];
  for(const b of BRIDGES){
    const g=new T.Group();g.position.z=-b.distance;scene.add(g);
    // Keep each bridge independently cullable after batching. Its signs are
    // navigation aids, not obstacles between the chase camera and the rotors.
    g.userData.gate={id:b.id,z:g.position.z,parts:[],labels:[]};
    gates.push(g.userData.gate);
    for(const x of[-b.halfWidth,b.halfWidth]){
      box(4,122,9,x,61,0,M.concrete,g);box(7,2,12,x,1,0,M.concrete,g);
      box(1,.8,1,x,123.5,0,stop,g);
      for(const y of [37,79,114])box(4.1,1.7,9.1,x,y,0,M.red,g);
    }
    for(const y of CONFIG.deckLevels){box(128,CONFIG.deckThickness,CONFIG.deckDepth,0,y,0,M.concrete,g);box(127,.08,7.8,0,y+1.04,0,M.asphalt,g);
      for(const z of[-4,4]){for(const ry of[1.5,2.3,3])box(128,.16,.16,0,y+ry,z,M.metal,g);for(let x=-64;x<=64;x+=8)box(.17,2,.17,x,y+2,z,M.metal,g);}
      for(let x=-58;x<60;x+=9)box(4,.05,.18,x,y+1.1,0,M.white,g);
      for(const side of[-1,1]){const ramp=box(45,1.4,8,side*84,y-9,10,M.concrete,g);ramp.rotation.z=side*-.4;}
    }
    if(b.distance===finish){
      signPair(g,'FİNİŞ',42,8,0,129,.15,'#ffffff','#cc2039');
      for(const side of[-1,1])for(let i=0;i<20;i++){
        const color=(i+Math.floor(i/10))%2?M.white:M.black;
        box(4,4,.2,side*(23+i%10*4),127+Math.floor(i/10)*4,0,color,g);
      }
    }
    for(const [index,tier]of b.tiers.entries()){
      const info=EFFECTS[tier.effect],light=lights[tier.effect];
      for(const z of[-4.4,4.4]){
        for(const x of[-45,45])box(.48,34,.48,x,tier.y,z,light,g);
        box(90,.48,.48,0,tier.y+17,z,light,g);
      }
      signPair(g,`${String(b.id).padStart(2,'0')} / ${index?'ÜST':'ALT'} / ${info.label}`,38,4,0,tier.y+14,4.5,'#142a3a',info.color);
      for(const x of[-33,33])signPair(g,'››',6,5,x,tier.y,4.6,info.color,'#223745');
    }
  }
  // Batch stationary festival geometry to keep thousands of railings and tents inexpensive.
  scene.updateMatrixWorld(true);const batches=new Map(),staticMeshes=[];scene.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o!==sky)staticMeshes.push(o);});
  for(const o of staticMeshes){
    const gate=o.parent.userData.gate;
    const key=o.material.uuid+':'+o.castShadow+':'+o.receiveShadow+':'+(gate?.id??0);
    let b=batches.get(key);
    if(!b){b={gate,material:o.material,cast:o.castShadow,receive:o.receiveShadow,positions:[],normals:[],uvs:[]};batches.set(key,b);}
    const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    b.positions.push(g.attributes.position.array);b.normals.push(g.attributes.normal.array);b.uvs.push(g.attributes.uv.array);
    g.dispose();o.parent.remove(o);if(o.geometry!==cube)o.geometry.dispose();
  }
  cube.dispose();
  function join(arrays){const out=new Float32Array(arrays.reduce((n,a)=>n+a.length,0));let offset=0;for(const a of arrays){out.set(a,offset);offset+=a.length;}return out;}
  for(const b of batches.values()){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(join(b.positions),3));
    g.setAttribute('normal',new T.BufferAttribute(join(b.normals),3));
    g.setAttribute('uv',new T.BufferAttribute(join(b.uvs),2));
    const o=mesh(g,b.material);o.castShadow=b.cast;o.receiveShadow=b.receive;
    if(b.gate)(b.material.map?b.gate.labels:b.gate.parts).push(o);
  }
  function updateGates(){
    // Measure the actual camera position rather than a fixed offset from the
    // pilot. The offset varies with speed, view mode, and direction of travel.
    for(const gate of gates){
      const dz=gate.z-camera.position.z;
      const distance=Math.abs(dz);
      const ahead=distance<3400&&(dz*forward.z>0||Math.abs(forward.z)<.85);
      const structural=ahead&&(lastView==='cockpit'||distance>22);
      const readable=ahead&&distance>74;
      for(const piece of gate.parts)piece.visible=structural;
      for(const label of gate.labels)label.visible=readable;
    }
  }
  const coinMeshes=new Map();for(const c of COINS){const coin=mesh(new T.CylinderGeometry(2.3,2.3,.55,32),M.gold);coin.rotation.x=Math.PI/2;coin.position.set(c.x,c.y,-c.distance);const inner=mesh(new T.TorusGeometry(1.75,.12,5,32),M.white,coin);inner.rotation.x=Math.PI/2;inner.position.y=.3;coinMeshes.set(c.id,coin);}
  const birds=[];
  // Simulate every bird but only allocate articulated geometry inside visual range.
  function drawBirds(s,online){
    let count=0;
    if(!online)for(let i=0;i<BIRD_COUNT;i++){
      const p=birdAt(i,s.time);
      if(Math.abs(p.z+s.distance)>620)continue;
      if(!birds[count]){
        const model=createEagleModel();model.root.scale.setScalar(.52);
        scene.add(model.root);birds.push(model);
      }
      const bird=birds[count++],wing=90+Math.sin(s.time*3+i)*22;
      bird.root.visible=true;bird.root.position.set(p.x,p.y,p.z);
      bird.root.rotation.y=Math.cos(s.time*.24+i*1.7)>0?Math.PI/2:-Math.PI/2;
      bird.root.rotation.z=Math.sin(s.time*.38+i)*.12;
      bird.update({altitude:p.y,leftWingAngle:wing,rightWingAngle:wing});
    }
    for(let i=count;i<birds.length;i++)birds[i].root.visible=false;
  }
  const clouds=new T.InstancedMesh(new T.SphereGeometry(1,10,7),mat('#ffffff',1),120);
  for(let i=0;i<30;i++){
    const x=(rand()-.5)*2300,y=240+rand()*210,z=500-rand()*(finish+1000);
    for(let j=0;j<4;j++){
      dummy.position.set(x+j*18,y+rand()*8,z+rand()*10);
      dummy.scale.set(23+rand()*15,9+rand()*7,15+rand()*8);
      dummy.updateMatrix();clouds.setMatrixAt(i*4+j,dummy.matrix);
    }
  }
  clouds.computeBoundingSphere();scene.add(clouds);
  const rainGeometry=new T.BufferGeometry(),rainPositions=new Float32Array(3000);for(let i=0;i<1000;i++){rainPositions[i*3]=(rand()-.5)*180;rainPositions[i*3+1]=rand()*100;rainPositions[i*3+2]=(rand()-.5)*180;}rainGeometry.setAttribute('position',new T.BufferAttribute(rainPositions,3));const rain=new T.Points(rainGeometry,new T.PointsMaterial({color:'#d6e8f5',size:.22,transparent:true,opacity:.65}));scene.add(rain);
  const pilot=createHelicopter(),hunter=createHelicopter();
  scene.add(pilot.root,hunter.root);
  // The pilot keeps the original unlockable paint. The hunter has an anthracite
  // fuselage, orange trim, contrasting blade tips and paired weapon pods.
  const hulls=new Set();
  hunter.root.traverse(o=>{
    if(!o.isMesh||!o.material.isMeshStandardMaterial)return;
    const color=o.material.color.getHexString();
    if(color==='087cad')hulls.add(o.material);
    if(color==='f4f4df')o.material.color.set('#ff9228');
  });
  for(const side of[-1,1]){
    const pylon=mesh(new T.BoxGeometry(1.6,.26,1.9),M.black,hunter.root);
    pylon.position.set(side*2,-.48,-1);
    const pod=mesh(new T.CylinderGeometry(.34,.34,3.6,12),mat('#ff8422'),hunter.root);
    pod.rotation.x=Math.PI/2;pod.position.set(side*2.6,-.57,-1.8);
    const barrel=mesh(new T.CylinderGeometry(.17,.17,1,10),M.black,hunter.root);
    barrel.rotation.x=Math.PI/2;barrel.position.set(side*2.6,-.57,-3.95);
  }
  const rad=Math.PI/180;
  function place(model,flight,dt,red){
    model.root.position.set(flight.x,flight.altitude+2.15,-flight.distance);
    model.root.rotation.set(flight.pitch*rad,-flight.heading*rad,-flight.bank*rad,'YXZ');
    model.update(flight,flight.frozen?0:dt,red);
  }
  const fx=createCombatFX(scene);
  const haze=new T.Fog('#d8eafa',800,3400),fog=new T.FogExp2('#d8e4ec',.024);
  const target=new T.Vector3(),desired=new T.Vector3(),look=new T.Vector3(),forward=new T.Vector3();
  const sunOffset=new T.Vector3(-150,260,100),aim=new T.Vector3(),point=new T.Vector3();
  let weatherKey='',lastRole='',lastTime=0,lastView='',lastHits=0,ended=false;
  function resize(){
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio,lastRole==='solo'?1.5:1.15));
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  function update(s,dt,run,match=null){
    const role=match?.role??'solo',attacking=role==='hunter',intro=!s.started&&!match;
    const self=attacking?hunter:pilot,other=attacking?pilot:hunter;
    const reset=role!==lastRole||s.time+.3<lastTime;
    if(reset){
      lastHits=0;ended=false;fx.clear();
      if(role!==lastRole){lastRole=role;resize();}
    }
    lastTime=s.time;
    const w=WEATHER[run.weather];
    if(weatherKey!==run.weather){
      weatherKey=run.weather;
      sky.material.uniforms.top.value.set(w.sky);sky.material.uniforms.bottom.value.set(w.horizon);
      sun.color.set(w.sun);clouds.count=w.clouds*4;haze.color.set(w.horizon);
      sun.intensity=run.weather==='rain'?1.6:run.weather==='cloudy'?2.2:3.5;
      ground.material.color.set(run.weather==='sunset'?'#8c8861':'#7b9267');
    }
    scene.fog=!attacking&&s.time<run.fogUntil?fog:haze;
    place(self,s,dt,!attacking&&run.red);
    if(match?.rival)place(other,match.rival,dt,attacking&&run.red);
    if(match)for(const m of hulls)m.color.set('#252932');
    target.copy(self.root.position);
    const destroyed=match?.winner&&['hits','collision'].includes(match.reason);
    const lost=destroyed&&role!==match.winner;
    self.root.visible=!lost&&s.camera!=='cockpit';
    other.root.visible=!!match?.rival&&(!destroyed||lost);
    const yaw=s.heading*rad,pitch=s.pitch*rad;
    forward.set(Math.sin(yaw),0,-Math.cos(yaw));
    if(s.camera==='cockpit'&&!intro){
      desired.copy(target).addScaledVector(forward,4);desired.y+=1;
      look.copy(target).addScaledVector(forward,150);look.y+=1;
    }else if(intro&&camera.aspect<.85){desired.set(22,67,32);look.set(0,43,0);}
    else if(intro){desired.set(25,65,32);look.set(-20,54,-3);}
    else{
      desired.copy(target).addScaledVector(forward,camera.aspect<.85?-42:-33);desired.y+=12;
      look.copy(target).addScaledVector(forward,45);look.y+=1;
    }
    const view=intro?'intro':s.camera;
    const teleport=reset||lastView!==view||desired.distanceToSquared(camera.position)>75*75
      ||match?.events?.some(e=>e.type==='respawn'&&e.role===role);
    if(teleport)camera.position.copy(desired);
    else camera.position.lerp(desired,1-Math.exp(-dt*(match?9:4)));
    lastView=view;camera.lookAt(look);
    updateGates();
    sky.position.copy(camera.position);sun.position.copy(target).add(sunOffset);
    sun.target.position.copy(target);sun.target.updateMatrixWorld();
    coinMeshes.forEach((o,id)=>{
      o.visible=!attacking&&!run.collected.has(id)&&Math.abs(o.position.z+s.distance)<920;
      if(o.visible&&!s.frozen)o.rotation.z+=dt*1.6;
    });
    drawBirds(s,!!match);
    rain.visible=run.weather==='rain';rain.position.copy(target);
    if(rain.visible&&!s.frozen){
      for(let i=0;i<1000;i++){rainPositions[i*3+1]-=dt*55;if(rainPositions[i*3+1]<-20)rainPositions[i*3+1]=80;}
      rainGeometry.attributes.position.needsUpdate=true;
    }
    if(match){
      if(destroyed&&!ended){
        const result=match.events?.find(e=>e.type==='result');
        fx.burst(result?.position??(lost?self:other).root.position,true);
        ended=true;
      }else if(!ended&&match.hits>lastHits){
        const hit=match.events?.find(e=>e.type==='hit');
        fx.burst(hit?.position??pilot.root.position,false);
      }
      lastHits=match.hits;
      fx.step(match.projectiles??[],dt,camera.position);
    }
    renderer.render(scene,camera);
    if(!match?.rival)return {visible:false,x:0,y:0};
    const width=canvas.clientWidth,height=canvas.clientHeight;
    const distance=Math.max(30,Math.min(match.range||450,450));
    aim.copy(target).addScaledVector(forward,distance*Math.cos(pitch));
    aim.y+=distance*Math.sin(pitch);
    aim.project(camera);
    point.copy(other.root.position).project(camera);
    return {
      visible:other.root.visible&&point.z>=-1&&point.z<=1&&Math.abs(point.x)<=1&&Math.abs(point.y)<=1,
      x:(1+point.x)*width/2,y:(1-point.y)*height/2,
      aimX:(1+aim.x)*width/2,aimY:(1-aim.y)*height/2
    };
  }
  return {update,resize,dispose(){scene.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of(Array.isArray(o.material)?o.material:[o.material])){m.map?.dispose();m.dispose();}});sun.shadow.dispose();renderer.dispose();}};
}
