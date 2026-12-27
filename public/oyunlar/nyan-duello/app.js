import {createDuelState,stepDuel,ClapGesture} from './duel.js?v=nyan-hearts-v3';
import {renderHearts,heartLabel} from './hearts.js';
import {stepEagle} from './eagle.js?v=nyan-vertical-v1';
import {PoseController} from './pose.js';
import {createDuelScene} from './duel-scene.js?v=nyan-online-v1';
import {joinOnline,interpolate} from './online-client.js?v=nyan-hearts-v2';
import {NyanAudio} from './audio.js?v=nyan-hearts-v3';
import {LossVideo} from './loss-video.js?v=nyan-loss-video-v1';
import {LOSS_VIDEO_SOURCE} from './loss-video-config.js?v=nyan-loss-video-v1';

const $=id=>document.getElementById(id);
let state=createDuelState(),source='camera',pose=null,manualPaused=false,loading=false,queuedFlap=false,queuedFire=false;
let cameraAttempt=0;
let toastUntil=0,flashUntil=0,reticleUntil=0;
const keys=new Set(),clap=new ClapGesture();
const formatTime=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const lossVideo=new LossVideo({overlay:$('loss-video-overlay'),video:$('loss-video'),playButton:$('loss-video-play'),closeButton:$('loss-video-close'),fullscreenButton:$('loss-video-fullscreen'),source:LOSS_VIDEO_SOURCE,onError:()=>toast('Video açılamadı. Oynat düğmesiyle yeniden deneyebilirsin.',4)});
const sounds=new NyanAudio({onError:()=>toast('Ses yüklenemedi. Ses düğmesiyle yeniden deneyebilirsin.',4),onLossVideo:()=>{void lossVideo.play();}});
let muted=false;try{muted=localStorage.getItem('nyan-muted')==='true';}catch{}
function applyMute(){sounds.setEnabled(!muted);lossVideo.setEnabled(!muted);$('sound').textContent=muted?'♪̸':'♫';$('sound').setAttribute('aria-label',muted?'Sesi aç':'Sesi kapat');$('sound').title=muted?'Ses kapalı · Sesi aç':'Ses açık · Sesi kapat';$('sound').setAttribute('aria-pressed',String(muted));}
applyMute();
function play(name){if(name==='hurt')void sounds.playHurt();if(name==='hit')void sounds.playHit();}
function toast(message,seconds=2){$('toast').textContent=message;toastUntil=performance.now()+seconds*1000;}
let view;
try{view=createDuelScene($('space'));}catch(error){$('fatal-error').hidden=false;$('fatal-error').textContent='3B sahne başlatılamadı. Tarayıcında WebGL ve donanım hızlandırmasını açıp sayfayı yenile.';console.error(error);throw error;}
const cats={
  nyan:{name:'Nyan Cat',team:'REÇEL',weapon:'ÇİLEK REÇELİ',icon:'=^.^=',color:'pink',item:'jam',alt:'Tamek çilek reçeli'},
  shadow:{name:'Shadow Cat',team:'ÇOKOKREM',weapon:'ÇOKOKREM',icon:'=ò.ó=',color:'dark',item:'choco',alt:'Ülker Çokokrem'}
};
let phase='solo',preferred='keyboard',connection=null,previous=null;
const online=()=>phase!=='solo';
const inBattle=()=>state.status==='playing'&&(!online()||phase==='playing');
const caps=text=>text.toLocaleUpperCase('tr');
function selectSource(next){
  preferred=next;
  $('select-keys').setAttribute('aria-pressed',next==='keyboard');
  $('camera-start').setAttribute('aria-pressed',next==='camera');
  $('input-note').textContent=next==='keyboard'?'W ile yüksel, S ile alçal. B ile çırp, Boşluk ile ateş et.':'Ellerini birleştirerek ateş et. Görüntün cihazında kalır.';
}
function setAvatar(el,cat){
  el.className='avatar '+cat.color;
  el.textContent=cat.icon;
}
function showCats(){
  const mine=state.cat||'nyan',other=state.enemy.cat||'shadow';
  for(const [selector,key] of [['.player-card',mine],['.enemy-card',other]]){
    const el=document.querySelector(selector),cat=cats[key];
    el.dataset.cat=key;
    setAvatar(el.querySelector('.avatar'),cat);
    const title=el.querySelector('h2');
    title.firstChild.textContent=caps(cat.name)+' ';
    title.querySelector('span').textContent=cat.team+' TAKIMI';
  }
  $('enemy-marker').querySelector('span').textContent=caps(cats[other].name);
  document.querySelector('.weapon-status span').textContent=cats[mine].weapon;
  renderHearts($('player-health'),state.health);
  renderHearts($('enemy-health'),state.enemy.health);
}
function stopCamera(){
  cameraAttempt++;
  loading=false;
  controller.stop();
  pose=null;
}
function menu(){
  connection?.close();
  connection=previous=null;
  phase='solo';
  stopCamera();
  source=preferred;
  lossVideo.reset();sounds.reset();view.reset();
  state=createDuelState();manualPaused=false;
  toastUntil=flashUntil=reticleUntil=0;
  resetInput();showCats();updateSource();selectSource(preferred);
  document.body.classList.remove('playing','online');
  for(const id of ['paused-panel','result','preflight','lobby','cat-options','chosen-cat','touch-controls','enemy-marker'])$(id).hidden=true;
  $('intro').hidden=false;
  $('pause').disabled=false;
  $('choose-online').disabled=$('keyboard-start').disabled=false;
  $('choose-online').focus({preventScroll:true});
}
function lobby(heading,info){
  $('intro').hidden=true;
  $('lobby').hidden=false;
  $('lobby-heading').textContent=heading;
  $('lobby-info').textContent=info;
  $('cat-options').hidden=phase!=='choose';
  $('chosen-cat').hidden=phase!=='waiting';
}
function startOnline(){
  menu();
  phase='connecting';
  document.body.classList.add('online');
  sounds.unlock();
  lobby('Bağlanıyor…','Çevrimiçi düello hazırlanıyor.');
  connection=joinOnline(receive);
  if(preferred==='camera')startCamera();
  else updateSource();
}
function choose(cat){
  if(phase!=='choose')return;
  $('pick-nyan').disabled=$('pick-shadow').disabled=true;
  connection.select(cat);
}
function receive(message){
  const {type}=message;
  if(type==='choose'){
    phase=type;
    $('pick-nyan').disabled=$('pick-shadow').disabled=false;
    lobby('Kedini seç.','İlk sen geldin. Diğer kedi rakibinin olacak. İkiniz de 5 kalple başlayacaksınız.');
    $('pick-nyan').focus({preventScroll:true});
    return;
  }
  if(type==='selecting'){
    phase=type;
    lobby('Rakibin seçiyor…','İlk oyuncu kedisini seçince diğer kediyle düelloya katılacaksın.');
    return;
  }
  if(type==='waiting'){
    phase=type;
    state.cat=message.cat;
    state.enemy.cat=state.cat==='nyan'?'shadow':'nyan';
    const selected=cats[state.cat];
    setAvatar($('chosen-cat').querySelector('.avatar'),selected);
    $('chosen-cat').querySelector('strong').textContent=selected.name;
    lobby('Rakip bekleniyor',cats[state.enemy.cat].name+' ile oynayacak ikinci oyuncu gelince geri sayım başlayacak.');
    return;
  }
  if(type==='error'||type==='left'){
    phase=type;
    state.status='ready';state.events=[];state.projectiles=[];
    previous=null;
    showEnd(type,message.message);
    return;
  }
  if(!['countdown','frame','result'].includes(type))return;
  const entering=!document.body.classList.contains('playing');
  previous=type==='frame'&&phase==='playing'?{state,at:performance.now()}:null;
  phase=type==='frame'?'playing':type;
  message.state.events.unshift(...state.events);
  state=message.state;
  if(entering){
    if($('help-dialog').open)$('help-dialog').close();
    $('lobby').hidden=$('cat-options').hidden=true;
    document.body.classList.add('playing');
    resetInput();showCats();updateSource();
    $('your-cat').textContent='SEN · '+caps(cats[state.cat].name);
    $('opponent-cat').textContent='RAKİP · '+caps(cats[state.enemy.cat].name);
    $('pause').textContent='AYRIL';
    $('game').focus({preventScroll:true});
  }
  $('preflight').hidden=type!=='countdown';
  if(type==='countdown')$('countdown-value').textContent=message.seconds;
}
function showEnd(outcome,detail){
  const won=outcome==='won',draw=outcome==='draw',ended=won||draw||outcome==='lost';
  $('result').dataset.outcome=outcome;
  if(ended&&!draw){
    const winner=won?(state.cat||'nyan'):(state.enemy.cat||'shadow');
    const cat=cats[winner];
    $('result-title').textContent=won?'Tatlı zafer!':'Bir dahaki galaksi.';
    $('result-description').textContent=online()?(won?'Rakibini 10 kez vurdun.':'Rakibin 10 isabetle düelloyu kazandı.'):
      won?'Shadow Cat 10 reçele dayanamadı. Gökkuşağı senin!':'Nyan Cat 10 kez vuruldu. Yeniden uçmaya ne dersin?';
    $('result-symbol').textContent=won?'✦':'✧';
    $('result-image').src='./assets/projectiles/'+cat.item+'.png';
    $('result-image').alt=cat.alt;
    $('result-overline').textContent=cat.team+' TAKIMI KAZANDI';
    sounds.finish(outcome,winner);
  }else{
    if(draw)sounds.setRunning(false);else sounds.reset();
    $('result-title').textContent=draw?'Berabere!':outcome==='left'?'Rakibin ayrıldı.':'Bağlantı kesildi.';
    $('result-overline').textContent='ÇEVRİMİÇİ DÜELLO';
    $('result-description').textContent=detail||(draw?'İki kedi de son canını aynı anda kaybetti.':'Yeni bir rakip arayabilir veya ana menüye dönebilirsin.');
  }
  $('result-hits').textContent=state.hits;
  $('result-time').textContent=formatTime(state.time);
  $('result-accuracy').textContent=(state.shots?Math.round(state.hits/state.shots*100):0)+'%';
  $('restart').firstChild.textContent=online()?'Yeni rakip ara ':'Bir düello daha ';
  if($('help-dialog').open)$('help-dialog').close();
  $('lobby').hidden=$('preflight').hidden=$('paused-panel').hidden=$('touch-controls').hidden=true;
  $('result').hidden=false;
  document.body.classList.remove('playing');
  if(online())stopCamera();
  resetInput();
  $('restart').focus({preventScroll:true});
}
function guidance(){
  if(source==='camera'&&!pose)return 'TAKİP YOK · KLAVYEYE GEÇEBİLİRSİN';
  if(state.flight.returning)return 'ALAN SINIRI · MERKEZE DÖNÜŞ';
  if(state.warning)return '⚠ '+cats[state.enemy.cat].team+' GELİYOR · YÖN DEĞİŞTİR';
  const {flight:p,enemy:e}=state;
  const angle=(Math.atan2(e.x-p.x,e.distance-p.distance)*180/Math.PI-p.heading+540)%360-180;
  if(Math.abs(angle)>10)return angle>0?'RAKİBİN SAĞINDA →':'← RAKİBİN SOLUNDA';
  if(!state.locked&&Math.abs(e.altitude-p.altitude)>8)return e.altitude>p.altitude?'↑ YÜKSEL':'↓ ALÇAL';
  return '';
}

const controller=new PoseController({video:$('camera-video'),canvas:$('pose-canvas'),onPose(value){
  pose=value;
  if(!value){clap.reset();queuedFire=false;queuedFlap=false;stepEagle(state.flight,{active:false},0);return;}
  const gesture=clap.update(value.landmarks,$('camera-video').videoWidth,$('camera-video').videoHeight);
  pose.handsTogether=gesture.together;
  if(source==='camera'&&inBattle()&&!manualPaused&&!document.hidden&&!$('help-dialog').open&&gesture.fire)queuedFire=true;
},onStatus({state:status,message}){
  $('tracking-status').textContent=message;$('camera-dot').classList.toggle('active',status==='tracking');
  $('camera-placeholder').hidden=status==='tracking';$('camera-message').textContent=status==='loading'?'KAMERA HAZIRLANIYOR':status==='error'?'KAMERA BAŞLATILAMADI':'KOLLARIN VE KALÇAN GÖRÜNSÜN';
  if(status==='error')toast(message,5);
}});
function resetInput(){connection?.input();keys.clear();queuedFlap=queuedFire=false;clap.reset();stepEagle(state.flight,{active:false},0);}
function updateSource(){
  $('source-switch').textContent=source==='camera'?'KLAVYE ↗':'KAMERA ↗';
  $('camera-title').textContent=source==='camera'?'PİLOT KAMERASI':'KLAVYE KONTROLÜ';
  $('controls-hint').innerHTML=source==='camera'?'<span><kbd>↟</kbd> Kanat çırp</span><span><kbd>↔</kbd> Yönel</span><span><kbd>⋈</kbd> Elleri birleştir · ateş</span>':'<span><kbd>W S</kbd> Yüksel / alçal</span><span><kbd>← →</kbd> Dön</span><span><kbd>B</kbd> Çırp</span><span><kbd>BOŞLUK</kbd> Ateş et</span>';
  $('touch-controls').hidden=source==='camera'||state.status==='ready';
  if(source==='keyboard'){$('camera-placeholder').hidden=false;$('camera-message').textContent='W ↑  S ↓  ·  BOŞLUK ATEŞ';$('tracking-status').textContent='Klavye kontrolü aktif';$('camera-dot').classList.remove('active');}
}
function begin(){
  state=createDuelState();state.status='playing';manualPaused=false;view.reset();resetInput();
  $('intro').hidden=true;$('result').hidden=true;document.body.classList.add('playing');
  lossVideo.reset();sounds.reset();sounds.unlock();sounds.setHidden(document.hidden);sounds.setRunning(!document.hidden);
  showCats();updateSource();toast(source==='camera'?'İKİ KOLUNU KALDIR VE ÇIRP':'W İLE YÜKSEL · S İLE ALÇAL',4);
}
async function startCamera(){
  if(loading)return;
  const attempt=++cameraAttempt;
  loading=true;resetInput();source='camera';pose=null;updateSource();
  if(!online()&&state.status==='ready'){
    $('keyboard-start').disabled=$('choose-online').disabled=true;
    $('input-note').textContent='Kameraya izin ver. Uçuş hazırlanıyor…';
  }
  sounds.unlock();
  const ok=await controller.start();
  if(attempt!==cameraAttempt)return;
  loading=false;
  $('keyboard-start').disabled=$('choose-online').disabled=false;
  if(ok){
    manualPaused=false;
    if(!online()&&state.status==='ready')begin();
    else toast('KAMERA KONTROLÜ AKTİF',2);
  }else if(!online()&&state.status==='ready'){
    sounds.setRunning(false);
    selectSource('keyboard');
    $('input-note').textContent='Kamera açılamadı. Klavyeyle oynayabilirsin.';
  }else useKeyboard();
}
function useKeyboard(){
  stopCamera();source='keyboard';manualPaused=false;resetInput();updateSource();
  if(!online()&&state.status==='ready')begin();
  else toast('KLAVYE KONTROLÜ AKTİF',2);
}
$('camera-start').onclick=()=>selectSource('camera');
$('select-keys').onclick=()=>{
  if(loading){stopCamera();$('keyboard-start').disabled=$('choose-online').disabled=false;}
  selectSource('keyboard');
};
$('keyboard-start').onclick=()=>preferred==='camera'?startCamera():useKeyboard();
$('choose-online').onclick=startOnline;
$('pick-nyan').onclick=()=>choose('nyan');
$('pick-shadow').onclick=()=>choose('shadow');
for(const id of ['cancel-online','menu-result','menu-paused'])$(id).onclick=menu;
$('source-switch').onclick=()=>source==='camera'?useKeyboard():startCamera();
$('pause-keyboard').onclick=useKeyboard;
$('restart').onclick=()=>online()?startOnline():begin();
function togglePause(){if(online()||state.status!=='playing')return;manualPaused=!manualPaused;resetInput();}
$('pause').onclick=()=>online()?menu():togglePause();
$('resume').onclick=()=>{if(source==='camera'&&!pose){toast('Kamerada bir adım geri çekil veya klavyeye geç.',3);return;}manualPaused=false;resetInput();};
$('sound').onclick=()=>{sounds.unlock();muted=!muted;applyMute();try{localStorage.setItem('nyan-muted',String(muted));}catch{}};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('game').requestFullscreen();}catch{toast('Tam ekran bu tarayıcıda kullanılamıyor.',3);}};
let helpWasPaused=false;
$('help').onclick=()=>{helpWasPaused=manualPaused;manualPaused=true;resetInput();$('help-dialog').showModal();};
$('help-close').onclick=()=>$('help-dialog').close();
$('help-dialog').addEventListener('close',()=>{manualPaused=helpWasPaused;resetInput();});
window.addEventListener('keydown',event=>{
  if($('help-dialog').open)return;
  if(state.status!=='ready'&&['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.code))event.preventDefault();
  if(event.repeat)return;
  if(inBattle())sounds.resumeOnGesture();
  if(event.code==='KeyP'||event.code==='Escape'){togglePause();return;}
  if(!online()&&event.code==='KeyR'&&state.status!=='ready'){begin();return;}
  if(source!=='keyboard'||!inBattle()||manualPaused)return;
  keys.add(event.code);
  if(event.code==='KeyB')queuedFlap=true;
  if(event.code==='Space')queuedFire=true;
});
window.addEventListener('keyup',event=>keys.delete(event.code));
window.addEventListener('pointerdown',()=>{if(inBattle())sounds.resumeOnGesture();});
window.addEventListener('blur',()=>{if(inBattle()){manualPaused=!online();resetInput();}});
document.addEventListener('visibilitychange',()=>{sounds.setHidden(document.hidden);lossVideo.setHidden(document.hidden);if(document.hidden&&inBattle()){manualPaused=!online();resetInput();}});
for(const [id,key]of[['touch-left','ArrowLeft'],['touch-right','ArrowRight']]){
  $(id).onpointerdown=e=>{e.preventDefault();keys.add(key);$(id).setPointerCapture(e.pointerId);};
  $(id).onpointerup=$(id).onpointercancel=()=>keys.delete(key);
}
$('touch-flap').onpointerdown=e=>{e.preventDefault();queuedFlap=true;};$('touch-fire').onpointerdown=e=>{e.preventDefault();queuedFire=true;};
let last=performance.now(),lastHud=0,wasPaused=false;
function frame(now){
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
  const playing=inBattle(),trackingLost=source==='camera'&&!pose;
  const paused=playing&&!online()&&(manualPaused||trackingLost||document.hidden||$('help-dialog').open);
  if(paused&&!wasPaused)resetInput();
  const finalFrame=phase==='result'&&state.events.length>0;
  sounds.setHidden(document.hidden);sounds.setRunning((playing&&!paused)||finalFrame);lossVideo.setHidden(document.hidden);
  wasPaused=paused;
  let input={active:playing&&!paused,paused,angle:90,bank:0};
  if(source==='camera'&&pose)input={...input,...pose};
  else if(source==='keyboard'){
    const left=keys.has('ArrowLeft')||keys.has('KeyA'),right=keys.has('ArrowRight')||keys.has('KeyD');
    input.bank=(right?1:0)-(left?1:0);
    input.vertical=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
    input.angle=keys.has('ArrowDown')?45:keys.has('ArrowUp')?140:90;
    input.leftAngle=input.angle+(left?-25:right?25:0);input.rightAngle=input.angle+(right?-25:left?25:0);
  }
  input.flap=queuedFlap;input.fire=queuedFire;queuedFlap=queuedFire=false;
  if(!online())stepDuel(state,input,dt);
  else if(playing)connection.input(document.hidden||trackingLost||$('help-dialog').open?{}:input);
  // Read the actual totals on both clients, even when several network frames arrive together.
  if((playing&&!paused)||finalFrame)void sounds.updateHealth(state.health,state.enemy.health);
  for(const ev of state.events){
    if(ev.type==='fire'){reticleUntil=now+150;toast(cats[state.cat||'nyan'].team+' YOLDA',.6);}
    if(ev.type==='flap')toast(!online()&&state.flight.flapCount===1?'TEK ÇIRPIŞ · KALKIŞ TAMAM':'GÜÇLÜ ÇIRPIŞ · YÜKSELİYORSUN',1.4);
    if(ev.type==='player-hit'){play('hurt');flashUntil=now+280;toast(`İSABET ALDIN · ${heartLabel(state.health)} KALP`,2);}
    if(ev.type==='enemy-hit'){play('hit');toast(`TAM İSABET · RAKİPTE ${heartLabel(state.enemy.health)} KALP`,2);}
    if(['won','lost','draw'].includes(ev.type))showEnd(ev.type);
  }
  const visible=view.render(previous?interpolate(previous,state,now):state,dt,paused);state.events=[];
  $('paused-panel').hidden=!paused||$('help-dialog').open;
  if(paused){$('pause-reason').textContent=trackingLost?'Kolların ve kalçan kamerada görünsün. Takip gelince düello devam eder.':'Hazır olduğunda kaldığın yerden devam et.';$('pause-keyboard').hidden=source!=='camera';$('resume').hidden=trackingLost;}
  const locked=playing&&!paused&&state.locked&&state.flight.flying;
  $('reticle').classList.toggle('locked',locked);$('lock-glow').classList.toggle('on',locked);$('lock-label').textContent=locked?'HEDEF KİLİTLENDİ · ATEŞLE':'HEDEFİ ORTALA';
  $('reticle').classList.toggle('fired',now<reticleUntil);$('hit-flash').classList.toggle('hit',now<flashUntil);$('toast').classList.toggle('show',now<toastUntil&&playing&&!paused);
  const marker=$('enemy-marker');marker.hidden=!playing||!visible.enemyScreen.visible||state.enemy.health===0;
  if(!marker.hidden){marker.style.left=`${visible.enemyScreen.x}px`;marker.style.top=`${visible.enemyScreen.y}px`;marker.classList.toggle('locked',locked);}
  $('combat-notice').textContent=playing&&!paused?(online()?guidance():state.warning?'⚠ ÇOKOKREM GELİYOR · YÖN DEĞİŞTİR':''):'';
  renderHearts($('player-health'),state.health);
  renderHearts($('enemy-health'),state.enemy.health);
  if(now-lastHud>90){
    lastHud=now;
    $('timer').textContent=formatTime(state.time);$('altitude').innerHTML=`${Math.round(state.flight.altitude)}<small> M</small>`;$('speed').innerHTML=`${Math.round(state.flight.speed)}<small> KT</small>`;$('flaps').textContent=String(state.flight.flapCount).padStart(2,'0');
    $('altitude-bar').style.width=`${Math.min(100,state.flight.altitude/1.6)}%`;$('speed-bar').style.width=`${Math.min(100,state.flight.speed/2.4)}%`;
    $('flight-mode').textContent=!state.flight.flying?'KALKIŞ BEKLİYOR':input.vertical>0?'YÜKSELİŞ':input.vertical<0?'ALÇALIŞ':({flap:'GÜÇLÜ YÜKSELİŞ',glide:'DENGELİ SÜZÜLÜŞ',brake:'YAVAŞLAMA',dive:'DALIŞ'})[state.flight.band];
    $('weapon-ready').textContent=state.cooldown>0?'YENİDEN HAZIRLANIYOR':!state.flight.flying?(source==='keyboard'?'W VEYA B İLE KALK':'ÖNCE KANAT ÇIRP'):'ATIŞA HAZIR';$('ammo-light').classList.toggle('wait',state.cooldown>0||!state.flight.flying);
    const label={connecting:'BAĞLANIYOR',choose:'KEDİNİ SEÇ',waiting:'RAKİP BEKLENİYOR',selecting:'RAKİP SEÇİYOR',countdown:'GERİ SAYIM',playing:'ÇEVRİMİÇİ · 1’E 1',result:'DÜELLO BİTTİ',left:'RAKİP AYRILDI',error:'BAĞLANTI KESİLDİ'};
    $('game-status').textContent=online()?label[phase]:state.status==='ready'?'UÇUŞA HAZIR':paused?'DÜELLO DURAKLATILDI':playing?'DÜELLO AKTİF':state.status==='won'?'ZAFER SENİN':'DÜELLO BİTTİ';
    $('pause').textContent=online()?'AYRIL':manualPaused?'▶ DEVAM ET':'Ⅱ DURAKLAT';
  }
  requestAnimationFrame(frame);
}
Object.defineProperty(window,'winglab',{value:Object.freeze({getState:()=>structuredClone({...state,phase,source})})});
window.addEventListener('pagehide',()=>{connection?.close();controller.dispose();sounds.dispose();lossVideo.dispose();});
updateSource();requestAnimationFrame(frame);
