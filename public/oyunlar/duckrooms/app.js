import {RoomScene} from './room-scene.js?v=duck-online-v1';
import {PoseController} from './pose.js';
import {stepEagle} from './eagle.js?v=duck-waves-v1';
import {createRun,stepRun,ROOMS,worldSpeed,monsterDistance} from './rooms.js?v=duck-online-v1';
import {Soundscape} from './audio.js';
import {playerPowerFactor,monsterPowerFactor} from './powers.js?v=duck-waves-v1';
import {joinOnline} from './online-client.js?v=duck-online-v1';
import {cellAt,cellCenter} from './maze.js?v=duck-waves-v1';
let phase='menu',preferred='keyboard',connection=null,match=null,prior=null,casting=false;
const online=()=>Boolean(connection);
const monster=()=>match?.role==='monster';
const roleName=()=>monster()?'CANAVAR':'DUCK';
const opponent=()=>monster()?'duck':'monster';
const $=id=>document.getElementById(id);
const touch=matchMedia('(pointer: coarse)').matches;
if(touch)$('start-keyboard').lastChild.textContent='Dokunmatik';
let run=createRun(),intro=true,paused=false,source='keyboard',pose=null,flap=false,modalAction=null;
const held=new Set();
let toastUntil=0;
function toast(message,seconds=3.5){$('toast').textContent=message;toastUntil=performance.now()+seconds*1000;$('toast').classList.add('visible');}
const sound=new Soundscape({onError:()=>toast('Ses oynatılamadı. ♪ düğmesine dokunarak yeniden dene.',6)});
let scene;
try{scene=new RoomScene($('world'));}catch(error){$('fatal').hidden=false;console.error(error);}

function clearInput(){
  held.clear();flap=casting=false;
  if(connection)connection.input();else stepEagle(run.flight,{active:false},0);
}
function selectSource(next){
  preferred=next;
  for(const kind of ['keyboard','camera'])$('start-'+kind).setAttribute('aria-pressed',String(next===kind));
  $('input-note').textContent=next==='keyboard'?'İlk gelen Duck, ikinci oyuncu canavar olur.':'Görüntü cihazında kalır. Sabitlemek için F tuşuna bas.';
}
function menu(){
  connection?.close();connection=match=prior=null;
  phase='menu';intro=true;paused=false;
  sound.reset();setSource('keyboard');run=createRun();
  document.body.classList.remove('playing','won','online','monster','locked','frozen','stunned');
  $('choices').hidden=$('intro').hidden=false;
  for(const id of ['queue','hud','modal','start-clock','freeze-kit','crosshair','immobile','leave'])$(id).hidden=true;
  $('pause').hidden=$('touch-flap').hidden=false;
  $('touch-up').textContent='FREN';$('touch-down').textContent='DALIŞ';
  $('touch-up').setAttribute('aria-label','Yavaşla');$('touch-down').setAttribute('aria-label','Alçal');
  $('session-label').textContent=$('role').textContent='LEVEL 00';
  $('objective').textContent='Okları izle. Çıkışı bul.';$('altitude-unit').textContent='m · YÜKSEKLİK';
  $('danger').style.boxShadow='none';$('toast').classList.remove('visible');
  selectSource(preferred);$('choose-online').focus({preventScroll:true});
}
function startOnline(){
  menu();sound.unlock();
  phase='connecting';document.body.classList.add('online');
  $('queue').hidden=false;$('choices').hidden=$('seats').hidden=true;
  $('queue-title').textContent='Bağlanıyor…';$('queue-note').textContent='Labirent hazırlanıyor.';
  $('session-label').textContent='ÇEVRİMİÇİ · 1’E 1';
  $('cancel-online').focus();
  connection=joinOnline(receive);setSource(preferred);
  if(source==='camera')void tracker.start();
}
function enterOnline(){
  intro=false;paused=false;
  if(!$('modal').hidden)closeModal();
  document.body.classList.add('playing');document.body.classList.toggle('monster',monster());
  $('intro').hidden=$('pause').hidden=$('power-status').hidden=true;
  $('hud').hidden=$('leave').hidden=$('freeze-kit').hidden=false;
  $('role').textContent=$('count-role').textContent='SEN · '+roleName();
  $('objective').textContent=monster()?'Duck’ı yakala.':'Okları izle. Çıkışı bul.';
  const camera=source==='camera';
  const walk=camera?'Kollarını aç':touch?'İleri’ye bas':'W ile ilerle';
  const fly=camera?'Kanat çırp':touch?'Kalkış’a dokun':'B ile havalan';
  $('count-goal').textContent=monster()?walk+'. Duck’a bir metre yaklaş. Yardımcıların onu bayıltır.':fly+'. Canavardan kaç ve yeşil çıkışa ulaş.';
  $('keyboard-hint').hidden=source==='camera'||monster();$('monster-hint').hidden=source==='camera'||!monster();
  $('touch-flap').hidden=monster();
  if(monster()){
    $('touch-up').textContent='İLERİ';$('touch-down').textContent='GERİ';
    $('touch-up').setAttribute('aria-label','İleri yürü');$('touch-down').setAttribute('aria-label','Geri yürü');
    $('altitude-unit').textContent='m · DUCK';
  }
  $('game').focus({preventScroll:true});uiClock=0;
}
function receive(message){
  const {type}=message;
  if(type==='waiting'){
    phase=type;$('seats').hidden=false;
    $('queue-title').textContent='Canavar bekleniyor';
    $('queue-note').textContent='İlk sen geldin. Duck olarak oynayacaksın. İkinci oyuncu gelince kaçış başlayacak.';
    return;
  }
  if(type==='left'||type==='error'){
    phase=type;prior=null;endOnline(type);return;
  }
  if(!['countdown','frame','result'].includes(type))return;
  const first=!match;
  prior=type==='frame'&&phase==='playing'?{player:run.player,monster:match.monster,heading:run.flight.heading,at:performance.now()}:null;
  phase=type==='frame'?'playing':type;
  const {state,events,...info}=message;
  run.maze.update(info.role==='monster'?info.monster:state.player);
  const pending=match?run.events:[];
  match=info;
  run={...state,maze:run.maze,online:match,events:[...pending,...events]};
  run.monster=run.monsters.find(m=>m.stage==='chasing')??null;
  if(first)enterOnline();
  $('start-clock').hidden=type!=='countdown';
  $('crosshair').hidden=type!=='frame';
  if(type==='countdown')$('seconds').textContent=message.seconds;
  if(type==='result')endOnline(type);
}
function endOnline(type){
  tracker.stop();$('start-clock').hidden=true;$('immobile').hidden=true;
  const ended=type==='result',won=ended&&match.winner===match.role;
  document.body.classList.toggle('won',won);
  const title=ended?(won?'Kazandın!':'Kaybettin.'):type==='left'?'Rakibin ayrıldı.':'Bağlantı kesildi.';
  const message=ended?(match.winner==='duck'?'Duck yeşil çıkışa ulaştı.':'Canavar Duck’ı yakaladı.'):'Yeniden eşleşebilir veya ana ekrana dönebilirsin.';
  const stats=ended?'<p><em>'+Math.floor(run.elapsed)+' saniye</em> · '+run.roomsEntered+' oda · '+run.escaped+' takip atlatıldı.</p>':'';
  showModal({kicker:ended?'ÇEVRİMİÇİ · '+roleName():'ÇEVRİMİÇİ',title,copy:'<p>'+message+'</p>'+stats,
    primary:'YENİ RAKİP ARA',secondary:'ANA EKRAN',action:startOnline,secondaryAction:menu});
}
function reset(){
  phase='solo';sound.reset();run=createRun();paused=false;clearInput();$('modal').hidden=true;
  document.body.classList.remove('won');
  toast(source==='keyboard'?'B ile bir kez kalk. Sonra havada kalırsın; çıkış oklarını izle.':'Bir kez kanat çırparak kalk. Havada kal, duvardaki çıkış oklarını izle.',6);
}
function setSource(next){
  clearInput();source=next;pose=null;
  const camera=source==='camera';
  $('camera-view').hidden=!camera;$('keyboard-hint').hidden=camera||monster();$('monster-hint').hidden=camera||!monster();$('camera-status').hidden=!camera;
  $('source-label').textContent=camera?'VÜCUT KONTROLÜ':touch?'DOKUNMATİK':'KLAVYE KONTROLÜ';
  $('switch-source').textContent=camera?(touch?'DOKUNMATİK ↗':'KLAVYE ↗'):'KAMERA ↗';
  if(!camera)tracker.stop();
}
async function start(mode){
  sound.unlock();intro=false;$('game').focus();document.body.classList.add('playing');$('intro').hidden=true;$('hud').hidden=false;
  reset();setSource(mode);
  if(mode==='camera')await tracker.start();
}
const tracker=new PoseController({video:$('camera-video'),canvas:$('pose-map'),
  onPose:value=>{pose=value;if(!value)clearInput();},
  onStatus:({state,message})=>{
    $('camera-status').textContent=message;$('pilot-dot').style.background=state==='tracking'?'#e5ef89':'#f0a67c';
    if(state==='error'&&source==='camera'){
      if(online()){
        setSource('keyboard');
        if(intro)$('queue-note').textContent='Kamera açılamadı. Klavye kontrolü etkin.';
        else toast('Kamera açılamadı. Klavye kontrolü etkin.');
        return;
      }
      showModal({kicker:'KAMERA BAĞLANTISI',title:'Kamera hazır değil.',copy:`<p>${message}</p><p>Klavye ile hemen devam edebilirsin.</p>`,primary:'KLAVYEYLE DEVAM ET',secondary:'TEKRAR DENE',action:()=>{setSource('keyboard');closeModal();},secondaryAction:()=>{closeModal();tracker.start();}});
    }
  }
});

function showModal({kicker,title,copy,primary='DEVAM ET',secondary='YENİDEN BAŞLA',action=closeModal,secondaryAction=reset}){
  clearInput();paused=true;sound.sync(run,false);
  $('modal-kicker').textContent=kicker;$('modal-title').textContent=title;$('modal-copy').innerHTML=copy;
  $('modal-primary').textContent=primary+'  →';$('modal-secondary').textContent=secondary;
  $('modal-secondary').hidden=!secondary;$('modal').hidden=false;
  modalAction={primary:action,secondary:secondaryAction};$('modal-primary').focus();
}
function closeModal(){clearInput();paused=false;$('modal').hidden=true;}
function pause(){
  if(online()||intro||run.mode!=='playing')return;
  if(paused){closeModal();return;}
  showModal({kicker:'BİR NEFES AL.',title:'Duraklatıldı.',copy:'<p>Odalar bekleyebilir. Kovalamaca ve tüm sesler durduruldu.</p><p><em>Esc</em> ile uçuşa dön.</p>',secondary:'ANA EKRAN',secondaryAction:menu});
}
function help(){
  if(online()||intro){
    showModal({kicker:'DUCKROOMS / OYUN REHBERİ',title:'Kaç ya da yakala.',copy:
      '<p><em>Duck</em> ilk giren oyuncudur. B veya Boşluk ile havalan ve hızlan. A ve D ile dön. Kamera kullanırken iki kolunu çırp, dönmek için bir kolunu indir. Okları izleyerek yeşil çıkışa ulaş.</p>'+
      '<p><em>Canavar</em> ikinci oyuncudur. W ve S ile yürü, A ve D ile dön, Q ve E ile yana kay. Kamerada kollarını açıp birini indirerek yönel. Duck’a 1 metre yaklaşırsan kazanırsın.</p>'+
      '<p>Yardımcı canavarlar Duck’ı 2 saniye bayıltır. Her iki takipten sonra bir yardımcı daha gelir.</p>'+
      '<p><em>Sabitleme</em> için havadaki mavi kutuyu kap. Rakibine dön ve F tuşuna veya Sabitle düğmesine bas. Açık görüşte, en fazla 24 metreden rakibini 5 saniye durdurabilirsin. Her kutu tek kullanımlık.</p>'+
      '<p>Çevrimiçi maç duraklatılamaz. Tek oyunculu modda Esc ile duraklatabilir, R ile yeniden başlayabilirsin.</p>',
      primary:'ANLADIM',secondary:''});
    return;
  }
  showModal({kicker:'ÇIKIŞ REHBERİ / DENEK 001',title:'Okları izle. Kurtul.',copy:'<ul><li><em>B / Boşluk:</em> İlk çırpışla kalk. Sonrasında yere inmezsin; hızlanmak istersen tekrar çırp.</li><li><em>← / → veya A / D:</em> Kolay dönüş. Tuşu bırakınca dönüş durur ve o yönde uçmaya devam edersin.</li><li><em>↑ / W:</em> Yavaşla. <em>↓ / S:</em> Alçal; havada kalma desteği yere inmene izin vermez.</li><li><em>Kamerayla:</em> İki kolunu kaldırıp birlikte aşağı çırparak kalk. Dönmek istediğin kolunu indir; eşitleyince düz devam et.</li><li><em>Çıkmaz oda yok.</em> Her odanın en az iki geçidi var. Geçitler geniş, duvar ve sütun teması ölümcül değil; çarpınca geri dönersin.</li><li><em>Yeşil ÇIKIŞ oklarını izle.</em> Uzak çıkışa birkaç dönüşten sonra varırsın. Yeşil çıkış kapısından geçince kazanırsın.</li><li>Canavar başlangıçta hemen görünmez. Sonrasında onunla <em>1 m</em> aranı koru; her takip <em>15 saniye</em> sürer. Her kurtuluşta canavarlar <em>%10 hızlanır</em>; her iki kurtuluşta sayıları bir artar. Doğuşların %60’ı ön taraftadır.</li><li><em>Her 10 odadan birinde havada bir güç kutusu var.</em> İçinden geçerek al; rastgele güç 15 saniye sürer. Canavar varken dondurma, yavaşlatma veya kalkan verir. Sakin bölümde hız ya da kalkan çıkabilir.</li></ul>',primary:'ANLADIM',secondary:''});
}
function finish(){
  const won=run.mode==='won';document.body.classList.toggle('won',won);
  const reason=won?'Duvarlardaki okları izledin ve çıkış kapısına ulaştın. Labirentten kurtuldun!':'Canavar bir metrelik güvenli alanına girdi. Çırpışlarla hız kazan, geniş geçitleri kullan ve çıkış oklarını izle.';
  showModal({kicker:won?'ÇIKIŞ BULUNDU / GÖREV TAMAM':'SİNYAL KESİLDİ / LABİRENT',title:won?'Kurtuldun.':'Fazla yakındı.',copy:`<p>${reason}</p><p><em>${Math.floor(run.travelled)} metre</em> · ${run.roomsEntered} oda geçişi · ${run.escaped} takip atlatıldı · ${Math.floor(run.elapsed)} saniye</p>`,primary:won?'YENİDEN OYNA':'YENİDEN DENE',secondary:'ANA EKRAN',action:reset,secondaryAction:menu});
}
$('start-keyboard').onclick=()=>selectSource('keyboard');
$('start-camera').onclick=()=>selectSource('camera');
$('start-solo').onclick=()=>start(preferred);
$('choose-online').onclick=startOnline;
$('cancel-online').onclick=$('leave').onclick=menu;
$('switch-source').addEventListener('click',async()=>{
  sound.unlock();setSource(source==='camera'?'keyboard':'camera');
  if(source==='camera')await tracker.start();else toast(monster()?'W S ile yürü, A D ile dön.':'Klavye kontrolü açık. B ile kanat çırp.');
});
$('pause').addEventListener('click',pause);$('help').addEventListener('click',help);$('help-intro').addEventListener('click',help);
$('modal-primary').addEventListener('click',()=>modalAction?.primary());$('modal-secondary').addEventListener('click',()=>modalAction?.secondary());
$('sound').addEventListener('click',()=>{
  sound.muted=!sound.muted;sound.failed.clear();sound.unlock();
  $('sound').textContent=sound.muted?'♫̸':'♪';$('sound').setAttribute('aria-pressed',String(sound.muted));$('sound').setAttribute('aria-label',sound.muted?'Sesi aç':'Sesi kapat');
});
$('fullscreen').addEventListener('click',async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await $('game').requestFullscreen();}
  catch{toast('Bu tarayıcı tam ekranı desteklemiyor.');}
});
function requestCast(){
  if(phase!=='playing'||paused||document.hidden)return;
  casting=true;
  if(!match.charges[match.role])toast('Önce havadaki mavi kutuyu al.',1.6);
}
$('cast').onclick=requestCast;
addEventListener('keydown',event=>{
  const controls=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','KeyB','Space','Escape','KeyR','KeyF','KeyQ','KeyE'];
  if(!controls.includes(event.code)||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.code==='Escape'){
    event.preventDefault();
    if(event.repeat)return;
    if(!$('modal').hidden&&(!online()||phase==='playing'||intro)&&run.mode==='playing'&&phase!=='error')closeModal();
    else if(online()&&intro)menu();
    else pause();
    return;
  }
  if(intro||event.repeat)return;
  if(event.code==='KeyR'&&!online()){event.preventDefault();reset();return;}
  if(!$('modal').hidden)return;
  event.preventDefault();
  if(online()&&phase!=='playing'&&phase!=='countdown')return;
  if(event.code==='KeyF'){requestCast();return;}
  if(paused||source!=='keyboard'||run.mode!=='playing')return;
  held.add(event.code);
  if(phase!=='countdown'&&!monster()&&(event.code==='KeyB'||event.code==='Space'))flap=true;
});
addEventListener('keyup',e=>held.delete(e.code));
function blurInput(){
  clearInput();
  if(!online()&&!intro&&!paused&&run.mode==='playing')pause();
}
addEventListener('blur',blurInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)blurInput();});
addEventListener('pagehide',()=>{connection?.close();tracker.dispose();sound.reset();});
document.querySelectorAll('[data-hold]').forEach(button=>{
  button.addEventListener('pointerdown',event=>{event.preventDefault();if(source!=='keyboard'||paused)return;held.add(button.dataset.hold);button.setPointerCapture(event.pointerId);});
  for(const type of['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>held.delete(button.dataset.hold));
});
$('touch-flap').addEventListener('pointerdown',event=>{event.preventDefault();if(source==='keyboard'&&!paused)flap=true;});

function input(){
  if(source==='camera')return pose?{...pose,active:true,paused}:{active:false};
  const left=held.has('ArrowLeft')||held.has('KeyA'),right=held.has('ArrowRight')||held.has('KeyD');
  const up=held.has('ArrowUp')||held.has('KeyW'),down=held.has('ArrowDown')||held.has('KeyS');
  const bank=Number(right)-Number(left),angle=up?140:down?40:90;
  return {active:true,paused,angle,leftAngle:angle+bank*16,rightAngle:angle-bank*16,bank,flap};
}
function netInput(control){
  if(paused||document.hidden)return {};
  if(!monster())return {...control,cast:casting};
  const axis=(a,b)=>Number(held.has(a))-Number(held.has(b));
  if(source==='camera'){
    return {forward:!pose?0:pose.angle>=78?1:pose.angle<25?-1:0,turn:pose?.bank??0,cast:casting};
  }
  return {forward:axis('KeyW','KeyS')||axis('ArrowUp','ArrowDown'),
    turn:axis('KeyD','KeyA')||axis('ArrowRight','ArrowLeft'),strafe:axis('KeyE','KeyQ'),cast:casting};
}
function feedback(){
  for(const event of run.events){
    if(event==='pickup')toast(touch?'Rakibine dön ve Sabitle’ye dokun.':'Sabitleme hazır · Rakibine dön ve F’ye bas.',2.6);
    if(event==='cast')toast('Rakibin 5 saniye sabitlendi.',1.8);
    if(event==='invalid-cast'&&match.charges[match.role])toast('Rakibine yaklaş ve doğrudan ona bak.',1.6);
    if(event==='stun'&&monster())toast('Yardımcı Duck’ı bayılttı. Yakala!',2);
    if(event==='wall'&&!monster())toast('Duvara çarptın. Yönün değişti.',1.5);
    if(event==='emerge')toast('Yardımcı canavarlar yaklaşıyor.',1.8);
  }
}
// Route the human monster to the next actual doorway, even when the duck is
// around a corner. The server still checks line of sight before every cast.
let routeKey='',waypoint=null;
function direction(){
  const p=match.monster,from=cellAt(p),to=cellAt(run.player);
  const key=[from.x,from.z,to.x,to.z].join(',');
  if(key!==routeKey){
    routeKey=key;
    const path=run.maze.path(from,to);
    waypoint=path[1]?cellCenter(path[1]):null;
  }
  const target=waypoint??run.player;
  const a=(Math.atan2(target.x-p.x,p.z-target.z)*180/Math.PI-p.heading+540)%360-180;
  return Math.abs(a)<15?'↑ İLERİ':Math.abs(a)>160?'↶ GERİ DÖN':a<0?'← SOLA DÖN':'SAĞA DÖN →';
}
function onlineHud(){
  const {role,charges,canCast,range,frozen,stun}=match;
  const mine=frozen[role],other=frozen[opponent()],dazed=!monster()&&stun>0;
  const stopped=mine>0||dazed,remaining=mine||(dazed?stun:0);
  const charged=!!charges[role];
  document.body.classList.toggle('frozen',!!mine);
  document.body.classList.toggle('stunned',dazed);
  document.body.classList.toggle('locked',canCast);
  $('cast').classList.toggle('charged',charged);
  $('cast').disabled=stopped||phase!=='playing';
  $('cast-hint').textContent=!charged?'Mavi kutuyu al':canCast?'Hedefte · Şimdi kullan':other?'Rakip sabit':range>24?'24 m içine yaklaş':'Rakibini karşına al';
  $('immobile').hidden=!stopped||phase!=='playing';
  if(stopped){
    $('immobile-label').textContent=mine?'SABİTLENDİN':'BAYILDIN';
    $('freeze-seconds').textContent=remaining.toFixed(1)+' sn';
    $('freeze-progress').style.width=100*remaining/(mine?5:2)+'%';
    $('toast').classList.remove('visible');
  }
  $('threat-count').textContent=run.monsters.filter(m=>m.stage!=='retreating').length+' YARDIMCI · '+(monster()?'DUCK':'CANAVAR')+' '+range.toFixed(1)+' m';
  $('status-label').textContent=stopped?(mine?'SABİTLENDİN':'BAYILDIN'):other?'RAKİP SABİT':monster()&&stun?'DUCK BAYILDI':canCast?(touch?'HEDEFTE':'HEDEFTE · F'):monster()?direction():!run.flight.flying?'KANAT ÇIRP · KALKIŞ':range<10?'CANAVAR YAKIN':'YEŞİL OKLARI İZLE';
  $('chase-status').classList.toggle('chasing',!other&&range<10);
  $('chase-clock').textContent=other?other.toFixed(1)+'s':monster()&&stun?stun.toFixed(1)+'s':'';
  $('monster-distance').textContent='';
  $('danger').style.boxShadow=monster()||other?'none':'inset 0 0 100px rgba(214,48,15,'+Math.max(0,(1-range/10)*.72)+')';
  if(monster()){
    $('speed').textContent=match.monster.speed.toFixed(1);
    $('altitude').textContent=range.toFixed(1);
    $('bearing').textContent='YÖN '+Math.round(match.monster.heading)%360+'°';
    $('flight-mode').textContent=source==='camera'?'KOLLARINI AÇ · İLERLE':touch?'OKLARLA DÖN':'W S · YÜRÜ  /  A D · DÖN';
  }
  if(stopped)$('speed').textContent='0.0';
  if(source==='camera'&&!pose)$('flight-mode').textContent='TAKİP YOK · KLAVYEYE GEÇ';
}
let uiClock=0;
function updateHud(dt,active){
  uiClock-=dt;if(uiClock>0)return;uiClock=.08;
  $('speed').textContent=(worldSpeed(run.flight)*playerPowerFactor(run)).toFixed(1);$('altitude').textContent=run.player.y.toFixed(1);
  $('height-fill').style.width=(run.player.y/ROOMS.ceiling*100)+'%';
  const remaining=run.mode==='won'?0:(run.remainingDistance??run.maze.layout.remainingDistance);
  $('exit-distance').textContent=Number.isFinite(remaining)?`ÇIKIŞA ${Math.ceil(remaining)} m`:'ÇIKIŞ OKLARINI İZLE';
  const initial=run.initialExitDistance??remaining;
  const progress=Number.isFinite(remaining)&&Number.isFinite(initial)?Math.max(0,Math.min(100,(1-remaining/Math.max(1,initial))*100)):0;
  $('route-fill').style.width=(run.mode==='won'?100:progress)+'%';
  $('distance').textContent=String(Math.floor(run.travelled)).padStart(3,'0');
  $('encounters-label').textContent=`${run.escaped} TAKİP · ${run.roomsEntered} ODA`;
  const heading=run.flight.heading;
  $('bearing').textContent=['K','KD','D','GD','G','GB','B','KB'][Math.round(heading/45)%8]+' · '+String(Math.round(heading)%360).padStart(3,'0')+'°';
  const monsters=(run.monsters??(run.monster?[run.monster]:[])).filter(monster=>monster.stage!=='retreating');
  const chasing=monsters.some(monster=>monster.stage==='chasing');
  const count=monsters.length||1+Math.floor(run.escaped/2),multiplier=monsters[0]?.speedMultiplier??1.1**run.escaped;
  $('threat-count').textContent=`${monsters.length?'DALGA':'SONRAKİ DALGA'} · ${count} CANAVAR · HIZ ×${multiplier.toFixed(2)}`;
  const power=run.power;
  $('power-status').hidden=!power;
  $('power-status').dataset.power=power?.type??'';
  if(power){
    $('power-name').textContent=power.label;
    $('power-time').textContent=power.remaining.toFixed(1)+' sn';
    $('power-fill').style.width=(Math.max(0,Math.min(1,power.remaining/power.duration))*100)+'%';
  }
  $('chase-status').classList.toggle('chasing',chasing);
  $('status-label').textContent=run.mode==='won'?'ÇIKIŞ BULUNDU':source==='camera'&&!pose?'TAKİP BEKLENİYOR · OYUN BEKLİYOR':chasing?'ARKANA BAKMA. UÇ.':run.safeUntil>0?'İZİNİ KAYBETTİRDİN':'OKLARI İZLE · ÇIKIŞI BUL';
  $('chase-clock').textContent=chasing?run.chaseRemaining.toFixed(1)+'s':'';
  const range=monsterDistance(run);
  $('monster-distance').textContent=chasing?`MESAFE ${range.toFixed(1)} m`:'';
  const danger=chasing&&power?.type!=='shield'?Math.max(0,1-(range-1)/9):0;
  $('danger').style.boxShadow=`inset 0 0 150px 15px rgba(207,36,16,${danger*.65})`;
  $('flight-mode').textContent=run.mode==='won'?'ÇIKIŞA ULAŞTIN':!run.flight.flying?'İLK KANADINI ÇIRP':({flap:'KANAT ÇIRP · HIZLAN',glide:'HAVADA KAL · OKLARI İZLE',brake:'YAVAŞ VE KONTROLLÜ',dive:'YERE İNMEDEN ALÇAL'})[run.flight.band];
  $('touch-flap').textContent=run.flight.flying?'HIZLAN':'KALKIŞ';
  if(source==='camera'&&!active)$('flight-mode').textContent='VÜCUT TAKİBİ BEKLENİYOR';
  if(performance.now()>toastUntil)$('toast').classList.remove('visible');
  if(match)onlineHud();
}
function drawState(now){
  if(!prior||!match)return run;
  const t=Math.max(0,(now-prior.at)/50);
  if(t>=1)return run;
  const lerp=(a,b)=>a+(b-a)*t;
  const heading=(a,b)=>a+((b-a+540)%360-180)*t;
  const move=(a,b)=>({...b,x:lerp(a.x,b.x),y:lerp(a.y,b.y),z:lerp(a.z,b.z)});
  return {...run,player:move(prior.player,run.player),flight:{...run.flight,heading:heading(prior.heading,run.flight.heading)},
    online:{...match,monster:{...move(prior.monster,match.monster),heading:heading(prior.monster.heading,match.monster.heading)}}};
}
let previous=performance.now();
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(.05,Math.max(0,(now-previous)/1000));previous=now;
  if(!scene)return;
  const control=input(),active=!intro&&!paused&&control.active&&!document.hidden&&run.mode==='playing';
  if(online()){
    if(phase==='playing')connection.input(netInput(control));
    flap=casting=false;
    if(match){
      feedback();
      sound.sync(run,phase==='playing'&&!paused&&!document.hidden);
      updateHud(dt,active);
    }
  }else if(!intro){
    const wasPlaying=run.mode==='playing';stepRun(run,{...control,active},dt);flap=false;
    if(run.events.includes('wall'))toast('Duvara çarptın · Geri dönüp devam ediyorsun.',2.2);
    if(run.events.includes('sighting'))toast('ONU GÖRDÜN. Kanat çırp ve 15 saniye uzak kal!',5);
    if(run.events.includes('escaped'))toast(`${run.escaped}. takip atlatıldı · Sonraki dalga: ${1+Math.floor(run.escaped/2)} canavar, hız ×${(1.1**run.escaped).toFixed(2)}.`,5);
    if(run.events.includes('power-collected'))toast(`${run.power.label} · 15 saniye aktif!`,4);
    else if(run.events.includes('power-ended'))toast('Özel gücün süresi doldu.',2.5);
    sound.sync(run,active&&run.mode==='playing');
    if(wasPlaying&&run.mode!=='playing')finish();
    updateHud(dt,active);
  }
  const impact=intro?0:(run.impact?.remaining??0)/(run.impact?.duration||.55);
  $('wall-impact').style.opacity=String(Math.max(0,impact)*.6);
  scene.render(drawState(now),intro,dt,now/1000);
  if(match)run.events=[];
}
$('intro-exit-distance').innerHTML=Math.ceil(run.initialExitDistance??run.maze.layout.remainingDistance??600)+'<span>m</span>';
requestAnimationFrame(frame);
// Read-only telemetry is convenient for local diagnostics without bypassing
// the gesture input or changing a run from the developer console.
Object.defineProperty(window,'duckrooms',{value:{get state(){return {
    phase,role:match?.role??(phase==='waiting'?'duck':null),elapsed:run.elapsed,
    monster:match?{...match.monster}:null,charges:{...match?.charges},frozen:{...match?.frozen},stun:match?.stun,
    range:match?.range,canCast:match?.canCast,winner:match?.winner,reason:match?.reason,
    mode:run.mode,source,paused,distance:run.travelled,x:run.player.x,z:run.player.z,heading:run.flight.heading,altitude:run.player.y,flaps:run.flight.flapCount,escaped:run.escaped,chaseRemaining:run.chaseRemaining,rooms:run.roomsEntered,duckScale:ROOMS.duckScale,wallHits:run.wallHits,impactRemaining:run.impact?.remaining??0,monsterDistance:monsterDistance(run),monsterSpeed:ROOMS.monsterSpeed*(run.monsters?.find(monster=>monster.stage!=='retreating')?.speedMultiplier??1.1**run.escaped)*monsterPowerFactor(run),monsters:run.monsters?.map(monster=>({x:monster.x,z:monster.z,stage:monster.stage,speedMultiplier:monster.speedMultiplier})),boxes:run.boxes?.map(box=>({id:box.id,x:box.x,y:box.y,z:box.z})),boxesCollected:run.boxesCollected,power:run.power?{...run.power}:null,exit:run.exit,exitRemaining:run.remainingDistance,airborneLocked:run.flight.airborneLocked,layout:run.maze.layout.id,cachedChunks:run.maze.chunks.size};}}});
