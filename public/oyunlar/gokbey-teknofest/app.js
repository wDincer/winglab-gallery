import {createFlightScene} from './scene.js?v=gokbey15';
import {PoseController} from './pose.js';
import {createFlightState,resolveAirplaneControl,clamp} from './flight.js';
import {BRIDGES,WEATHER,EFFECTS,createRun,powerAt,stepFestival,updateRun,detectFestivalCollision} from './festival.js?v=gokbey15';
const $=id=>document.getElementById(id),keys=new Set();
import {joinOnline} from './online-client.js?v=gokbey15';
const LENGTH=BRIDGES.at(-1).distance;
const newFlight=()=>({...createFlightState(),altitude:52});
let state=newFlight(),run=createRun(),mode='keyboard',preferred='keyboard',pose=null,cameraStatus='off';
let manualLift=false,started=false,paused=false,manualAngle=90,manualBank=0,manualThrottle=0,lastTime=performance.now();
let scene,raf,hudElapsed=0,soundEnabled=true,toastTimer,helpPaused=false,attempt=0;
let phase='menu',match=null,connection=null,previous=null,resultTimer,flashTimer;
const online=()=>Boolean(connection);
const playing=()=>phase==='playing';
const hunter=()=>match?.role==='hunter';
const pilotFlight=()=>hunter()?match.rival:state;
const roles={pilot:'Pilot',hunter:'İmha edici'};
const goal={
  pilot:'15 geçidi tamamla. Rakibin ateşinden ve çarpışmadan kaç.',
  hunter:'Pilotu 5 kez vur veya ona çarp. Ateş için Boşluk tuşuna basılı tut.'
};
const audio=new Audio('./assets/rotor.mp3');audio.id='rotor-audio';audio.hidden=true;audio.loop=true;audio.preload='auto';audio.volume=.48;document.body.append(audio);let audioAttempting=false;
function toast(text){$('toast').textContent=text;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3500);}
function active(){
  return started&&(phase==='solo'||playing())&&!paused&&!document.hidden&&!state.crashed&&!run.complete&&
    !$('help-dialog').open&&(mode==='keyboard'||(cameraStatus==='tracking'&&!!pose));
}
function input(){return mode==='camera'?pose:{angle:manualAngle,leftAngle:manualAngle,rightAngle:manualAngle,closed:manualAngle<25,bank:manualBank,bodyThrottle:Math.max(manualThrottle,keys.has('g')?1:0),bodyLean:Math.max(manualThrottle,keys.has('g')?1:0)*30,bodyCalibrated:true};}
function syncSound(){const play=soundEnabled&&active()&&state.flying;audio.muted=!soundEnabled;if(!play){audio.pause();return;}if(audio.paused&&!audioAttempting){audioAttempting=true;audio.play().catch(()=>{}).finally(()=>audioAttempting=false);}}
let effectsContext;
function primeSound(){
  if(!soundEnabled)return;
  audio.play().then(()=>syncSound()).catch(()=>{});
  try{
    effectsContext??=new (window.AudioContext||window.webkitAudioContext)();
    effectsContext.resume().catch(()=>{});
  }catch{/* The rotor still plays in browsers without Web Audio. */}
}
function combatSound(type){
  const ctx=effectsContext;
  if(!soundEnabled||document.hidden||ctx?.state!=='running')return;
  const [start,end,duration,volume]=type==='fire'?[430,75,.14,.085]:
    type==='hit'?[168,42,.26,.14]:[105,26,.74,.15];
  const tone=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
  tone.type=type==='fire'?'triangle':'sawtooth';
  tone.frequency.setValueAtTime(start,now);tone.frequency.exponentialRampToValueAtTime(end,now+duration);
  gain.gain.setValueAtTime(.001,now);gain.gain.linearRampToValueAtTime(volume,now+.012);
  gain.gain.exponentialRampToValueAtTime(.001,now+duration);
  tone.connect(gain);gain.connect(ctx.destination);
  tone.onended=()=>{tone.disconnect();gain.disconnect();};
  tone.start(now);tone.stop(now+duration);
}
function setAngle(n){manualAngle=clamp(Number(n),0,180);$('manual-angle').value=manualAngle;$('angle-value').textContent=Math.round(manualAngle)+'°';}
function syncMode(){const keyboard=mode==='keyboard';document.body.classList.toggle('keyboard-mode',keyboard);$('keyboard-panel').hidden=!keyboard;$('body-throttle').hidden=!started;$('camera-mode').classList.toggle('active',!keyboard);$('keyboard-mode').classList.toggle('active',keyboard);$('camera-mode').setAttribute('aria-pressed',String(!keyboard));$('keyboard-mode').setAttribute('aria-pressed',String(keyboard));$('calibrate-body').hidden=keyboard;$('camera-placeholder').hidden=!!$('camera-video').srcObject&&['tracking','lost'].includes(cameraStatus);}
const controller=new PoseController({video:$('camera-video'),canvas:$('pose-canvas'),onPose(value){pose=value;},onStatus(status){cameraStatus=status.state;$('camera-dot').classList.toggle('tracking',status.state==='tracking');$('camera-message').textContent=status.message;$('camera-toggle').title=['tracking','lost','loading'].includes(status.state)?'Kamerayı kapat':'Kamerayı aç';$('camera-toggle').setAttribute('aria-label',$('camera-toggle').title);if(status.state==='error')toast(status.message);syncMode();syncSound();}});
function clearInput(){
  keys.clear();manualLift=false;manualBank=manualThrottle=0;
  if(online()){connection.input();setAngle(90);}
}
function useKeyboard(){
  attempt++;clearInput();mode='keyboard';pose=null;controller.stop();cameraStatus='off';syncMode();
}
async function useCamera(){
  if(cameraStatus==='loading')return;
  const id=++attempt;
  clearInput();mode='camera';pose=null;syncMode();
  const ready=await controller.start();
  if(id!==attempt)return;
  if(!ready){useKeyboard();toast('Kamera açılamadı. Klavyeyle devam edebilirsin.');}
}
function selectSource(next){
  preferred=next;
  $('start-keyboard').setAttribute('aria-pressed',String(next==='keyboard'));
  $('start-camera').setAttribute('aria-pressed',String(next==='camera'));
  $('input-note').textContent=next==='keyboard'?'W S irtifa · A D yön · G gaz · Boşluk ateş':'Kollarını aç, gaz için öne eğil. Görüntün cihazında kalır.';
}
function clearRound(){
  clearTimeout(resultTimer);clearTimeout(toastTimer);clearTimeout(flashTimer);
  $('toast').classList.remove('visible');$('hit-flash').classList.remove('show');
  connection?.close();connection=match=previous=null;
  started=paused=false;phase='menu';useKeyboard();setAngle(90);
  state=newFlight();run=createRun(run.weather);
  audio.pause();audio.currentTime=0;
  for(const id of ['result','help-dialog'])if($(id).open)$(id).close();
  for(const id of ['lobby','countdown','rival-marker','aim-note','crosshair','steer','fire','leave','combat'])$(id).hidden=true;
  $('view-label').textContent='Takip kamerası';
  $('mission-title').textContent='İki kat. Bir rota.';$('mission-id').textContent='PARKUR';
  $('pause').innerHTML='Ⅱ <span>Duraklat</span>';$('pause').setAttribute('aria-label','Duraklat');
  $('crosshair').classList.remove('locked');$('crosshair').style.cssText='';
  document.body.classList.remove('duel','hunter','locked');document.body.classList.add('setup');
}
function menu(){
  clearRound();$('intro').hidden=false;selectSource(preferred);hud();$('choose-online').focus({preventScroll:true});
}
function enterFlight(){
  started=true;paused=false;
  document.body.classList.remove('setup');
  $('intro').hidden=$('lobby').hidden=true;
  $('crosshair').hidden=online()&&!hunter();
  $('leave').hidden=false;
  $('combat').hidden=!online();
  document.body.classList.toggle('hunter',hunter());
  syncMode();hud();$('simulator').focus({preventScroll:true});
}
function startRound(network){
  clearRound();$('intro').hidden=true;primeSound();
  if(network){
    document.body.classList.add('duel');
    phase='connecting';$('lobby').hidden=false;$('seats').hidden=true;
    $('lobby-heading').textContent='Bağlanıyor…';
    $('lobby-copy').textContent='İki kişilik uçuş hazırlanıyor.';
    connection=joinOnline(receive);
    $('cancel-online').focus({preventScroll:true});
  }else{
    phase='solo';enterFlight();
  }
  if(preferred==='camera')void useCamera();
}
function receive(message){
  const {type}=message;
  if(type==='waiting'){
    phase=type;$('seats').hidden=false;
    $('lobby-heading').textContent='Rakip bekleniyor';
    $('lobby-copy').textContent='İlk sen geldin. Pilot olarak kuleden kalkacaksın. İmha edici karşı uçtan başlayacak.';
    return;
  }
  if(type==='left'||type==='error'){
    phase=type;clearInput();previous=null;
    if($('help-dialog').open)$('help-dialog').close();
    $('lobby').hidden=$('countdown').hidden=true;
    return finish(message.message||'Yeni bir eşleşme başlatabilirsin.',false,type==='left'?'Rakibin ayrıldı.':'Bağlantı kesildi.');
  }
  if(!['countdown','frame','result'].includes(type))return;
  const first=!match;
  previous=playing()&&type==='frame'?{state,rival:match.rival,at:performance.now()}:null;
  const camera=state.camera;
  message.events.unshift(...(match?.events??[]));
  match=message;
  state={...message.state,camera};
  run={...message.run,used:new Set(message.run.used),collected:new Set(message.run.collected)};
  phase=type==='frame'?'playing':type;
  if(first){
    if($('help-dialog').open)$('help-dialog').close();
    enterFlight();
    $('mission-id').textContent='ÇEVRİMİÇİ · 1’E 1';
    $('mission-title').textContent=roles[match.role];
    $('count-role').textContent='SEN · '+roles[match.role].toLocaleUpperCase('tr');
    $('count-task').textContent=goal[match.role];
    $('rival-label').textContent=hunter()?'PİLOT':'İMHA EDİCİ';
    $('hit-label').textContent=hunter()?'İSABETLERİN':'ALDIĞIN İSABET';
  }
  $('countdown').hidden=type!=='countdown';
  $('crosshair').hidden=type!=='frame'||!hunter();
  if(type==='countdown')$('seconds').textContent=message.seconds;
  if(type==='result'){
    const win=message.winner===message.role;
    const reason={finish:'Pilot 15 geçidi tamamladı.',collision:'İki helikopter çarpıştı. İmha edici kazandı.',hits:'İmha edici beşinci isabetle pilotu düşürdü.'};
    finish(reason[message.reason],win,win?'Görevi tamamladın!':'Görev sona erdi.');
  }
}

function pause(value){
  if(online()||!started)return;
  paused=value;clearInput();
  $('pause').innerHTML=value?'▶ <span>Devam et</span>':'Ⅱ <span>Duraklat</span>';
  $('pause').setAttribute('aria-label',value?'Devam et':'Duraklat');syncSound();hud();
}
function finish(message,win=false,title=win?'Gökyüzünde iz bıraktın.':'Yeniden deneyelim.'){
  if(!online()){state.crashed=!win;phase='result';}
  clearInput();audio.pause();attempt++;controller.stop();
  if($('help-dialog').open)$('help-dialog').close();
  $('result-eyebrow').textContent=online()?(match?.winner?roles[match.winner].toLocaleUpperCase('tr')+' KAZANDI':'ÇEVRİMİÇİ UÇUŞ'):(win?'PARKUR TAMAMLANDI':'UÇUŞ SONA ERDİ');
  $('result-title').textContent=title;$('result-message').textContent=message;
  $('result-coins').textContent=online()?(match?.hits||0)+'/5':run.coins;
  $('result-unit').textContent=online()?'İSABET':'COIN';
  $('result-gates').textContent=run.passed.length+'/'+BRIDGES.length;
  $('result-time').textContent=formatTime(state.time);
  $('restart').firstChild.textContent=online()?'Yeni rakip ara ':'Yeniden havalan ';
  $('result').querySelector('.result-stats').hidden=online()&&!match?.winner;
  $('fire').hidden=$('steer').hidden=$('crosshair').hidden=true;
  hud();
  resultTimer=setTimeout(()=>{if(!$('result').open)$('result').showModal();},match?.winner==='hunter'?850:0);
}
function formatTime(t){return String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');}
function view(){state.camera=state.camera==='chase'?'cockpit':'chase';$('view-label').textContent=state.camera==='chase'?'Takip kamerası':'Pilot görünümü';}
async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await $('simulator').requestFullscreen();}catch{toast('Bu tarayıcıda tam ekran açılamadı.');}}

function hud(){
  const p=input(),control=resolveAirplaneControl(p??{angle:90}),powers=hunter()?{boost:1,slow:false,fog:false}:powerAt(run,state.time),next=BRIDGES[run.passed.length];
  $('speed').textContent=Math.round(state.speed);$('altitude').textContent=Math.round(state.altitude);$('time').textContent=formatTime(state.time);$('vertical-label').textContent=!state.flying?'Kule platformu':Math.abs(state.verticalSpeed)<.3?'Dengeli uçuş':state.verticalSpeed>0?'↑ Tırmanış':'↓ Alçalış';
  $('speed-label').textContent=state.crashed?'Uçuş sona erdi':!started?'Kalkışa hazır':!active()?'Uçuş bekliyor':!state.flying?'Kollarını aç':control.attitudeBand.id==='descent'?'Fren ve alçalış':control.forwardDescent?'İlerle ve alçal':powers.slow?'Yavaşlatıcı aktif':powers.boost>1?'Hızlandırıcı aktif':control.throttling?'Gövde gazı · %'+Math.round(control.throttle*100):'Seyir gücü';
  const distance=pilotFlight().distance;
  $('gate-count').textContent=run.passed.length+' / '+BRIDGES.length+' GEÇİT';
  $('distance').textContent=Math.round(Math.max(0,LENGTH-distance))+' M KALDI';
  $('progress-fill').style.width=clamp(distance/LENGTH*100,0,100)+'%';
  $('weather').textContent=WEATHER[run.weather].name;$('weather-icon').textContent={clear:'☀',cloudy:'☁',sunset:'◒',rain:'☂'}[run.weather];$('weather-note').textContent=powers.fog?'SİS TUZAĞI':'GÖRÜŞ AÇIK';
  $('coins').innerHTML=run.coins+'<small> / 5</small>';$('unlock-label').textContent=run.red?'Kırmızı GÖKBEY açıldı!':'5 coin ile kırmızı gövdeyi aç';document.querySelector('.coin-card').classList.toggle('unlocked',run.red);[...$('unlock-dots').children].forEach((o,i)=>o.classList.toggle('lit',i<run.coins));
  if(next){$('next-id').textContent=String(next.id).padStart(2,'0');for(const [i,id]of[[1,'upper-route'],[0,'lower-route']]){const effect=EFFECTS[next.tiers[i].effect],el=$(id).querySelector('strong');el.textContent=effect.symbol+' '+effect.label;el.style.color=effect.color;}}
  $('left-angle').textContent=p?Math.round(p.leftAngle??p.angle)+'°':'—';$('right-angle').textContent=p?Math.round(p.rightAngle??p.angle)+'°':'—';$('throttle-value').textContent='%'+Math.round(control.throttle*100);$('throttle-fill').style.width=control.throttle*100+'%';$('throttle-test').setAttribute('aria-pressed',String(control.throttle>0));$('body-status').textContent=mode==='keyboard'?'G basılı: tam gaz':pose?.bodyCalibrated?'Dik duruş ayarlı · Öne eğim '+Math.max(0,Math.round(pose.bodyLean??0))+'°':cameraStatus==='tracking'?'Dik dur, ayarlanıyor…':'Gövden kadrajda olsun';$('calibrate-body').disabled=cameraStatus!=='tracking';
  let title='Kalkış izni sende.',subtitle='Kameranı aç veya klavyeyle başla.';
  if(state.crashed){title='Uçuş sona erdi.';subtitle='R ile yeniden havalan.';}else if(run.complete){title=BRIDGES.length+'/'+BRIDGES.length+' · Parkur tamamlandı.';subtitle='Yeni bir hava durumunda yeniden uç.';}else if(paused){title='Uçuş duraklatıldı.';subtitle='Space ile devam et.';}else if(started&&!active()){title=cameraStatus==='loading'?'Kamera hazırlanıyor…':'Vücut takibi bekleniyor.';subtitle='Kolların ve kalçan kadrajda olsun.';}else if(started){title=!state.flying?'Kalkış için kollarını aç.':control.attitudeBand.id==='descent'?'Fren ve güçlü alçalış.':control.throttling?'Gövde gazı aktif.':control.forwardDescent?'İlerle ve alçal.':p?.angle>100?'Yükseliyorsun.':'Dengeli uçuş.';subtitle=mode==='keyboard'?'↑ ↓ kol · ← → dönüş · G gaz':'Kollar irtifa, gövde gaz, tek kol dönüş.';}
  if(match){
    if(hunter())$('fire').style.setProperty('--reload',clamp(1-match.cooldown/.6,0,1));
    $('hit-total').textContent=match.hits+' / 5';
    $('hit-meter').setAttribute('aria-valuenow',String(match.hits));
    [...$('hit-meter').children].forEach((el,i)=>el.classList.toggle('hit',i<match.hits));
    $('rival-range').textContent=Math.round(match.range).toLocaleString('tr-TR')+' m';
    if(mode==='keyboard'||(pose&&cameraStatus==='tracking')){
      title=hunter()?'Pilotu 5 kez vur veya ona çarp.':'15 geçidi tamamla.';
      subtitle=hunter()?'Boşluk veya Ateş düğmesiyle ateş et.':'Atışlardan ve rakibinden kaç.';
    }else{
      title='Vücut takibi bekleniyor.';
      subtitle='Maç sürüyor. Klavyeye geçebilirsin.';
    }
  }
  $('control-title').textContent=title;$('control-subtitle').textContent=subtitle;$('status-dot').style.background=active()?'#8de5ce':'transparent';
  const effects=[];for(const [id,end,label]of[['boost',run.boostUntil,'» HIZLANDIRICI'],['slow',run.slowUntil,'≋ YAVAŞLATICI'],['fog',run.fogUntil,'☁ SİS']])if(state.time<end)effects.push(label+' '+Math.ceil(end-state.time)+' SN');$('effect-status').hidden=hunter()||!effects.length;$('effect-status').textContent=effects.join(' · ');
  $('steer').hidden=mode!=='keyboard'||!started||!(playing()||phase==='solo');
  $('fire').hidden=!(playing()&&hunter());
}

function sendControls(fire=false){
  if(!playing())return;
  if(!active())return connection.input();
  connection.input({...input(),fire:fire&&hunter(),firing:hunter()&&keys.has(' ')});
}
function shoot(){
  if(!playing()||!hunter()||!active())return;
  keys.add(' ');sendControls(true);
}
function release(key){
  keys.delete(key);
  if(key===' ')sendControls();
}
function combatEvents(){
  for(const event of match.events){
    if(event.type==='fire'&&hunter()){
      combatSound('fire');
      $('fire').animate?.([{transform:'scale(.94)'},{transform:'scale(1)'}],{duration:150});
    }else if(event.type==='hit'){
      combatSound('hit');
      $('hit-flash').classList.add('show');clearTimeout(flashTimer);
      flashTimer=setTimeout(()=>$('hit-flash').classList.remove('show'),240);
      toast((hunter()?'Tam isabet':'İsabet aldın')+' · '+event.hits+' / 5');
    }else if(event.type==='result'&&event.winner==='hunter'){
      combatSound('explosion');
    }else if(event.type==='respawn'&&event.role===match.role){
      toast(hunter()?'Uçuş hattına döndün.':'Son kontrol noktasına döndün.');
    }
  }
}
function drawTarget(target){
  const visible=playing()&&target?.visible;
  const marker=$('rival-marker');
  marker.hidden=!visible;
  if(visible){
    marker.classList.toggle('distant',match.range>1500);
    marker.style.left=target.x+'px';marker.style.top=target.y+'px';
    $('marker-text').textContent=$('rival-label').textContent+' · '+Math.round(match.range)+' m';
  }
  $('aim-note').hidden=!playing();
  if(!playing())return;
  const {locked,range,rival}=match;
  document.body.classList.toggle('locked',locked);
  if(hunter()&&Number.isFinite(target?.aimX)&&Number.isFinite(target?.aimY)){
    $('crosshair').style.left=target.aimX+'px';$('crosshair').style.top=target.aimY+'px';
  }
  const dx=(rival.x-state.x)*Math.cos(state.heading*Math.PI/180);
  const dy=rival.altitude-state.altitude;
  const hint=Math.abs(dy)>Math.abs(dx)?(dy>0?'↑ Yüksel':'↓ Alçal'):(dx>0?'Sağa yönel →':'← Sola yönel');
  const behind=(rival.distance-state.distance)*Math.cos(state.heading*Math.PI/180)<0;
  $('aim-note').textContent=hunter()?(state.turning?'Takip için dönüyorsun':locked?'Hedef kilitlendi · Ateş et':range>1000?'Menzile yaklaş · 1.000 m':behind?'Pilot arkanda':hint):
    (locked?'Hedef alındın · Yön değiştir':range<180?'Çarpışmadan kaç':behind?'İmha edici arkanda':'İmha edici karşıda');
}
$('start-keyboard').onclick=()=>selectSource('keyboard');
$('start-camera').onclick=()=>selectSource('camera');
$('start-solo').onclick=()=>startRound(false);
$('choose-online').onclick=()=>startRound(true);
for(const id of ['leave','menu-result','cancel-online'])$(id).onclick=menu;
$('camera-mode').onclick=()=>{if(mode!=='camera')void useCamera();};
$('keyboard-mode').onclick=useKeyboard;
$('camera-toggle').onclick=()=>mode==='camera'?useKeyboard():useCamera();
$('throttle-test').onclick=()=>{if(paused||state.crashed||run.complete)return;if(mode!=='keyboard')useKeyboard();manualThrottle=manualThrottle?0:1;hud();};
$('manual-angle').oninput=e=>setAngle(e.target.value);
$('pause').onclick=()=>pause(!paused);
$('reset').onclick=()=>startRound(false);
$('restart').onclick=()=>startRound(online());
$('view-toggle').onclick=view;$('fullscreen').onclick=fullscreen;
$('sound').onclick=()=>{soundEnabled=!soundEnabled;$('sound').textContent=soundEnabled?'♫':'♪';$('sound').setAttribute('aria-pressed',String(soundEnabled));$('sound').setAttribute('aria-label',soundEnabled?'Sesi kapat':'Sesi aç');$('sound').title=soundEnabled?'Sesi kapat':'Sesi aç';syncSound();};
$('calibrate-body').onclick=()=>{controller.resetBodyCalibration();if(pose)pose={...pose,bodyThrottle:0,bodyCalibrated:false};toast('Kısa süre dik dur. Normal duruşun ayarlanıyor.');};
$('help').onclick=()=>{helpPaused=paused;clearInput();pause(true);$('help-dialog').showModal();};
$('close-help').onclick=$('help-done').onclick=()=>$('help-dialog').close();
$('help-dialog').addEventListener('close',()=>{if(phase==='solo')pause(helpPaused);});
$('result').addEventListener('cancel',e=>e.preventDefault());
window.addEventListener('keydown',e=>{
  if($('help-dialog').open||$('result').open||e.altKey||e.metaKey||e.ctrlKey)return;
  const k=e.key.toLowerCase();
  if(k==='escape'&&!started&&online()){menu();return;}
  if(!started||(!playing()&&phase!=='solo'))return;
  if(e.target.matches('input')&&k.startsWith('arrow'))return;
  if(['arrowup','arrowdown','arrowleft','arrowright',' ','g'].includes(k))e.preventDefault();
  if(e.repeat)return;
  if(k==='r'&&!online()){preferred=mode;startRound(false);return;}
  if(k===' '){if(online())shoot();else pause(!paused);return;}
  if(k==='c'){view();return;}
  if(k==='f'){fullscreen();return;}
  if(['arrowup','arrowdown','arrowleft','arrowright','w','s','a','d','g'].includes(k)){
    if(mode!=='keyboard')useKeyboard();
    keys.add(k);
  }
});
window.addEventListener('keyup',e=>release(e.key.toLowerCase()));
for(const button of document.querySelectorAll('#steer button,#fire')){
  const key=button.dataset.key??' ';
  button.onpointerdown=e=>{
    e.preventDefault();button.setPointerCapture(e.pointerId);
    if(key===' ')shoot();else keys.add(key);
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>release(key);
}
$('fire').onclick=e=>{if(!e.detail){shoot();release(' ');}};
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{clearInput();lastTime=performance.now();syncSound();});
window.addEventListener('resize',()=>scene?.resize());


// Smooth only the transforms between snapshots. The HUD and damage stay authoritative.
function blend(from,to,t){
  if(Math.abs(from.distance-to.distance)>55||Math.abs(from.x-to.x)>55)return to;
  const next={...to};
  for(const k of ['x','altitude','distance','bank','pitch'])next[k]=from[k]+(to[k]-from[k])*t;
  next.heading=from.heading+((to.heading-from.heading+540)%360-180)*t;
  return next;
}
function frame(now){
  const dt=clamp((now-lastTime)/1000,0,.1);lastTime=now;
  const running=active();
  if(mode==='keyboard'&&running){
    const up=keys.has('arrowup')||keys.has('w'),down=keys.has('arrowdown')||keys.has('s');
    if(online()){
      if(up||down){setAngle(up===down?90:up?150:35);manualLift=true;}
      else if(manualLift){manualLift=false;setAngle(90);}
    }else if(up||down)setAngle(manualAngle+(up?1:-1)*dt*45);
    manualBank=Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'));
  }
  if(online()){
    if(playing())sendControls();
    if(match)combatEvents();
  }else if(running){
    const p=input();
    const previous={...state};
    stepFestival(state,{...p,active:true,paused:false},run,dt);
    if(state.flying){
      const contact=detectFestivalCollision(previous,state);
      if(contact){
        Object.assign(state,previous);finish(contact.message);
      }else{
        const beforeRed=run.red,events=updateRun(run,previous,state);
        if(events.picked)toast('+'+events.picked+' coin'+(run.red&&!beforeRed?' · Kırmızı GÖKBEY açıldı!':''));
        if(events.missed)finish(events.message);
        else if(run.complete)finish(run.coins+' coin topladın ve '+BRIDGES.length+' çift katlı geçidi tamamladın.',true);
      }
    }
  }
  state.started=started;state.frozen=online()?!playing():!active();
  const t=previous?clamp((now-previous.at)/50,0,1):1;
  const visible=scene?.update(t===1?state:blend(previous.state,state,t),dt,run,
    t===1?match:{...match,rival:blend(previous.rival,match.rival,t)});
  if(match){drawTarget(visible);match.events=[];}
  syncSound();hudElapsed+=dt;if(hudElapsed>.08){hud();hudElapsed=0;}
  raf=requestAnimationFrame(frame);
}
try{scene=createFlightScene($('world'));raf=requestAnimationFrame(frame);}catch(e){console.error(e);$('fatal').hidden=false;}
selectSource(preferred);syncMode();hud();
window.addEventListener('pagehide',()=>{
  clearTimeout(resultTimer);connection?.close();cancelAnimationFrame(raf);controller.dispose();scene?.dispose();audio.pause();
  effectsContext?.close().catch(()=>{});
});
Object.defineProperty(window,'winglab',{value:Object.freeze({getState:()=>({
  ...state,mode,paused,cameraStatus,manualAngle,active:active(),coins:run.coins,red:run.red,weather:run.weather,
  passed:run.passed.length,gateCount:BRIDGES.length,effects:powerAt(run,state.time),
  phase,role:match?.role??(phase==='waiting'?'pilot':null),rival:match?{...match.rival}:null,
  hits:match?.hits,shots:match?.shots,locked:match?.locked,range:match?.range,winner:match?.winner,reason:match?.reason,
  audio:{paused:audio.paused,loop:audio.loop,muted:audio.muted,source:audio.currentSrc}
})})});
