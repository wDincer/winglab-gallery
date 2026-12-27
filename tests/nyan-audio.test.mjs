import test from 'node:test';
import assert from 'node:assert/strict';
import {heartState,heartLabel,HEARTS,MAX_HEALTH} from '../public/oyunlar/nyan-duello/hearts.js';
import {NyanAudio,NYAN_AUDIO_URLS,HURT_SECONDS} from '../public/oyunlar/nyan-duello/audio.js';

const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};
function setup({duration=.4,fetchAudio=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),deferMedia=false}={}){
  const sources=[],media=[],errors=[],plays=[],lossVideos=[];
  const context={state:'suspended',currentTime:11,destination:{},
    resume(){this.state='running';return Promise.resolve();},
    suspend(){this.state='suspended';return Promise.resolve();},
    close(){this.state='closed';return Promise.resolve();},
    decodeAudioData:async()=>({duration}),
    createGain:()=>({gain:{value:0},connect(){},disconnect(){this.disconnected=true;}}),
    createBufferSource(){
      const source={ended:false,connect(){},disconnect(){this.disconnected=true;},
        start(...args){this.started=args;},
        stop(when){this.stopCalls??=[];this.stopCalls.push(when);this.stopAt=when??context.currentTime;if(this.stopAt<=context.currentTime)this.end();},
        end(){if(this.ended)return;this.ended=true;this.onended?.();}
      };sources.push(source);return source;
    },
    tick(seconds){if(this.state!=='running')return;this.currentTime+=seconds;for(const source of sources)if(!source.ended&&source.stopAt<=this.currentTime)source.end();}
  };
  const createMedia=url=>{
    const listeners=new Set();let src=url;
    const element={paused:true,ended:false,currentTime:0,pending:[],
      get src(){return src;},set src(value){src=value;this.currentTime=0;this.ended=false;},
      play(){this.paused=false;this.ended=false;plays.push({element:this,src:this.src,muted:this.muted});return deferMedia?new Promise((resolve,reject)=>this.pending.push({resolve,reject})):Promise.resolve();},
      pause(){this.paused=true;},
      addEventListener(name,listener){if(name==='ended')listeners.add(listener);},
      removeEventListener(name,listener){if(name==='ended')listeners.delete(listener);},
      end(){this.ended=true;this.paused=true;for(const listener of [...listeners])listener();},
      listeners(){return [...listeners];}
    };media.push(element);return element;
  };
  const audio=new NyanAudio({createContext:()=>context,createMedia,fetchAudio,onError:error=>errors.push(error),onLossVideo:()=>lossVideos.push(audio.getState())});
  return {audio,context,sources,media,errors,plays,lossVideos};
}
async function start(options){const result=setup(options);result.audio.unlock();result.audio.setRunning(true);await flush();return result;}
function audiblePlays(plays){return plays.filter(play=>!play.muted).map(play=>play.src);}

test('Nyan uses local supplied result recordings and existing gameplay recordings',()=>{
  assert.deepEqual(NYAN_AUDIO_URLS,{
    music:'./assets/audio/background.mp3',hurt:'./assets/audio/hurt.mp3',hit:'./assets/audio/hit.mp3',
    heart:'./assets/audio/shadow-duktur.mp3',
    won:'./assets/audio/victory-tamek.mp3',lost:'./assets/audio/defeat-cokokrem.mp3',lostExtra:'./assets/audio/defeat-fah.mp3'
  });
  assert.equal(HURT_SECONDS,3);
});

test('five hearts lose half a heart on each of ten hits and label fractional values in Turkish',()=>{
  assert.equal(HEARTS,5);assert.equal(MAX_HEALTH,10);
  for(let hp=10;hp>=0;hp--){
    const icons=Array.from({length:HEARTS},(_,i)=>heartState(hp,i));
    assert.equal(icons.filter(icon=>icon==='full').length,Math.floor(hp/2));
    assert.equal(icons.filter(icon=>icon==='half').length,hp%2);
    assert.equal(icons.filter(icon=>icon==='empty').length,5-Math.ceil(hp/2));
    assert.equal(heartLabel(hp),String(hp/2).replace('.',','));
  }
});

test('a full heart loss on either side restarts the clip, once per threshold even with repeated frames',async()=>{
  for(const player of [true,false]){
    const {audio,sources}=await start();
    for(let hp=9;hp>=0;hp--){
      const pair=player?[hp,10]:[10,hp];
      assert.equal(await audio.updateHealth(...pair),hp%2===0);
      assert.equal(await audio.updateHealth(...pair),false);
      assert.equal(sources.length,Math.floor((10-hp)/2));
      assert.ok(sources.slice(0,-1).every(source=>source.ended));
      if(sources.length)assert.equal(sources.at(-1).ended,false);
    }
    audio.reset();audio.setRunning(true);
    assert.equal(sources.at(-1).ended,true);
    assert.equal(await audio.updateHealth(8,10),true);
  }
});

test('the two health bars are independent and skipped network frames still play the cue',async()=>{
  const {audio,sources}=await start();
  for(const [mine,other,expected] of [[9,10,0],[9,9,0],[9,8,1],[8,8,2],[5,8,3],[5,7,3],[4,7,4],[4,6,5],[0,0,6]]){
    await audio.updateHealth(mine,other);
    assert.equal(sources.length,expected);
  }
});

test('the voice is louder than both new and existing hits and restores the mix when it ends',async()=>{
  const {audio,media}=await start();
  await audio.playHit();
  assert.equal(await audio.updateHealth(10,8),true);
  await audio.playHurt();
  assert.equal(audio.cue.gain.gain.value,1);
  assert.ok(media[0].volume<.1);
  for(const voice of audio.voices)assert.ok(voice.gain.gain.value<.1);
  audio.cue.source.end();
  assert.equal(media[0].volume,.24);
  for(const voice of audio.voices)assert.equal(voice.gain.gain.value,voice.volume);
});

test('both online players hear the last heart clip before the result track, even with a delayed decode',async()=>{
  for(const outcome of ['won','lost','draw']){
    let resolve;
    const download=new Promise(res=>{resolve=res;});
    const {audio,context,sources,media}=await start({fetchAudio:()=>download});
    const final=audio.updateHealth(...(outcome==='draw'?[0,0]:outcome==='won'?[10,0]:[0,10]));
    if(outcome==='draw')audio.setRunning(false);else audio.finish(outcome,'nyan');
    assert.equal(media[1].paused,true);
    resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
    assert.equal(await final,true);
    assert.equal(context.state,'running');
    assert.equal(media[1].paused,true);
    audio.setEnabled(false);assert.equal(context.state,'suspended');
    audio.setEnabled(true);assert.equal(context.state,'running');
    sources[0].end();
    assert.equal(context.state,'suspended');
    assert.equal(media[1].paused,outcome==='draw');
    if(outcome!=='draw')assert.equal(media[1].src,NYAN_AUDIO_URLS.won);
  }
});

test('native MP3 playback covers suspended Web Audio and failed downloads, including the final heart',async()=>{
  for(const failure of ['fetch','suspend']){
    const {audio,media,context,errors}=await start(failure==='fetch'?{fetchAudio:async url=>({ok:url!==NYAN_AUDIO_URLS.heart,arrayBuffer:async()=>new ArrayBuffer(8)})}:{});
    if(failure==='suspend')await context.suspend();
    assert.equal(await audio.updateHealth(0,10),true);
    audio.finish('lost','shadow');
    assert.equal(media[2].src,NYAN_AUDIO_URLS.heart);
    assert.deepEqual(errors,[]);
    assert.equal(media[2].paused,false);assert.equal(media[2].muted,false);
    assert.equal(media[1].paused,true);
    audio.setEnabled(false);assert.equal(media[2].paused,true);
    audio.setEnabled(true);assert.equal(media[2].paused,false);
    media[2].end();assert.equal(media[1].paused,false);
  }
});

test('a rematch cancels a pending heart clip and mute is respected without replaying old hits',async()=>{
  let resolve;
  const download=new Promise(res=>{resolve=res;});
  const {audio,sources}=await start({fetchAudio:()=>download});
  const old=audio.updateHealth(10,0);
  audio.reset();audio.setRunning(true);
  resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  assert.equal(await old,false);
  audio.setEnabled(false);assert.equal(await audio.updateHealth(10,8),false);
  audio.setEnabled(true);assert.equal(await audio.updateHealth(10,8),false);
  assert.equal(sources.length,0);
  assert.equal(await audio.updateHealth(10,6),true);
});

test('every hurt loops a short sample and stops at exactly three audio-clock seconds',async()=>{
  const {audio,context,sources,media}=await start({duration:.23});
  assert.equal(await audio.playHurt(),true);
  const hurt=sources[0];assert.equal(hurt.loop,true);assert.equal(hurt.loopEnd,.23);
  assert.deepEqual(hurt.started,[11]);assert.deepEqual(hurt.stopCalls,[14]);
  assert.equal(media[0].loop,true);assert.equal(media[0].src,NYAN_AUDIO_URLS.music);
  context.tick(1);audio.setRunning(false);context.tick(50);
  assert.equal(context.currentTime,12);assert.equal(audio.getState().hurtVoices,1);
  audio.setRunning(true);context.tick(1.99);assert.equal(audio.getState().hurtVoices,1);
  context.tick(.02);assert.equal(audio.getState().hurtVoices,0);
});

test('effects need a gesture and an active duel, and both kinds have bounded overlap',async()=>{
  const {audio,sources}=setup();audio.setRunning(true);
  assert.equal(await audio.playHurt(),false);assert.equal(await audio.playHit(),false);
  audio.unlock();await flush();
  for(let i=0;i<8;i++){assert.equal(await audio.playHurt(),true);assert.equal(await audio.playHit(),true);}
  assert.equal(audio.getState().hurtVoices,3);assert.equal(audio.getState().voices,7);
  assert.equal(sources[0].ended,true);assert.equal(sources[1].ended,true);
  const hit=sources.findLast(source=>!source.loop);assert.equal(hit.stopCalls,undefined);
  audio.setRunning(false);assert.equal(await audio.playHurt(),false);
});

test('loss plays Cokokrem then Fah and requests the video only after their natural ends',async()=>{
  const {audio,media,plays,lossVideos}=await start();audio.finish('lost');
  const result=media[1];assert.equal(result.src,NYAN_AUDIO_URLS.lost);assert.equal(result.paused,false);
  assert.deepEqual(audiblePlays(plays),[NYAN_AUDIO_URLS.music,NYAN_AUDIO_URLS.lost]);
  // A dispatched event without an actually ended media element cannot advance.
  result.listeners()[0]();assert.equal(result.src,NYAN_AUDIO_URLS.lost);
  await flush();assert.equal(result.src,NYAN_AUDIO_URLS.lost);
  assert.equal(lossVideos.length,0);
  result.end();assert.equal(result.src,NYAN_AUDIO_URLS.lostExtra);assert.equal(result.paused,false);
  assert.deepEqual(audiblePlays(plays),[NYAN_AUDIO_URLS.music,NYAN_AUDIO_URLS.lost,NYAN_AUDIO_URLS.lostExtra]);
  assert.equal(lossVideos.length,0);
  const finalEnded=result.listeners()[0];finalEnded();assert.equal(lossVideos.length,0);
  result.end();assert.equal(audio.getState().outcome.completed,true);assert.equal(result.paused,true);
  assert.equal(lossVideos.length,1);assert.equal(lossVideos[0].outcome.completed,true);
  assert.equal(lossVideos[0].outcome.index,2);
  assert.equal(result.listeners().length,0);assert.equal(media[0].paused,true);
  finalEnded();result.end();audio.finish('lost');audio.setRunning(true);
  assert.equal(lossVideos.length,1);assert.equal(media[0].paused,true);
  assert.equal(plays.some(play=>play.src.includes('defeat-explosion')),false);
});

test('victory plays only the first supplied recording and stops gameplay effects',async()=>{
  const {audio,context,sources,media,plays,lossVideos}=await start();await audio.playHurt();await audio.playHit();
  audio.finish('won');audio.finish('won');
  assert.equal(audio.getState().voices,0);assert.equal(sources.every(source=>source.ended),true);
  assert.equal(context.state,'suspended');assert.equal(media[0].paused,true);
  assert.equal(media[1].src,NYAN_AUDIO_URLS.won);media[1].end();
  assert.deepEqual(audiblePlays(plays),[NYAN_AUDIO_URLS.music,NYAN_AUDIO_URLS.won]);
  assert.equal(audio.getState().outcome.completed,true);assert.equal(await audio.playHurt(),false);
  assert.equal(lossVideos.length,0);
});

test('online result music follows the winning cat and only losers get the extra track',async()=>{
  const winner=await start();
  winner.audio.finish('won','shadow');
  assert.equal(winner.media[1].src,NYAN_AUDIO_URLS.lost);
  winner.media[1].end();
  assert.equal(winner.audio.getState().outcome.completed,true);
  const loser=await start();
  loser.audio.finish('lost','nyan');
  assert.equal(loser.media[1].src,NYAN_AUDIO_URLS.won);
  loser.media[1].end();
  assert.equal(loser.media[1].src,NYAN_AUDIO_URLS.lostExtra);
});

test('the final player hit retains its full meow even if its download completes after loss',async()=>{
  let resolveDownload;
  const download=new Promise(resolve=>{resolveDownload=resolve;});
  const {audio,context,sources,media}=setup({fetchAudio:()=>download});
  audio.unlock();audio.setRunning(true);
  const hurt=audio.playHurt(),hit=audio.playHit();audio.finish('lost');
  resolveDownload({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  assert.equal(await hurt,true);assert.equal(await hit,false);
  assert.equal(sources.length,1);assert.deepEqual(sources[0].stopCalls,[14]);
  assert.equal(context.state,'running');assert.equal(media[0].paused,true);
  assert.equal(media[1].src,NYAN_AUDIO_URLS.lost);
  context.tick(3);assert.equal(audio.getState().hurtVoices,0);assert.equal(context.state,'suspended');
});

test('mute and page visibility freeze voices, music, and the current result clip',async()=>{
  const {audio,context,media}=await start();await audio.playHurt();context.tick(1);
  audio.setEnabled(false);context.tick(10);assert.equal(context.currentTime,12);
  assert.equal(media[0].paused,true);assert.equal(await audio.playHit(),false);
  audio.setEnabled(true);assert.equal(context.state,'running');
  audio.finish('lost');const result=media[1];result.currentTime=1.25;
  audio.setHidden(true);assert.equal(result.paused,true);assert.equal(context.state,'suspended');
  audio.setEnabled(false);audio.setEnabled(true);assert.equal(result.paused,true,'unmuting a hidden result cannot resume it');
  assert.equal(result.currentTime,1.25);audio.setHidden(false);assert.equal(result.paused,false);
  assert.equal(result.currentTime,1.25);assert.equal(context.state,'running');
  audio.setEnabled(false);result.end();assert.equal(result.src,NYAN_AUDIO_URLS.lost,'a muted ended event cannot queue the next clip');
  audio.setEnabled(true);assert.equal(result.src,NYAN_AUDIO_URLS.lost);result.end();
  assert.equal(result.src,NYAN_AUDIO_URLS.lostExtra);
});

test('mute and hiding require a resumed natural final end before requesting the video',async()=>{
  for(const gate of ['enabled','hidden']){
    const {audio,media,lossVideos}=await start();audio.finish('lost');
    const result=media[1];result.end();assert.equal(result.src,NYAN_AUDIO_URLS.lostExtra);
    const setPaused=paused=>gate==='enabled'?audio.setEnabled(!paused):audio.setHidden(paused);
    setPaused(true);assert.equal(result.paused,true);result.end();
    assert.equal(lossVideos.length,0);assert.equal(audio.getState().outcome.completed,false);
    setPaused(false);assert.equal(result.paused,false);assert.equal(lossVideos.length,0);
    result.listeners()[0]();assert.equal(lossVideos.length,0);
    result.end();assert.equal(lossVideos.length,1);assert.equal(media[0].paused,true);
  }
});

test('reset cancels pending effects and obsolete result-ended callbacks before a new duel',async()=>{
  let resolveDownload;const pending=new Promise(resolve=>{resolveDownload=resolve;});
  const {audio,sources,media,lossVideos}=setup({fetchAudio:()=>pending});audio.unlock();audio.setRunning(true);
  const oldHurt=audio.playHurt();audio.finish('lost');media[1].end();
  assert.equal(media[1].src,NYAN_AUDIO_URLS.lostExtra);const oldEnded=media[1].listeners()[0];
  audio.reset();audio.setRunning(true);resolveDownload({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  assert.equal(await oldHurt,false);assert.equal(sources.length,0);
  media[1].ended=true;oldEnded();assert.equal(audio.getState().outcome,null);
  assert.equal(lossVideos.length,0);
  assert.equal(media[1].paused,true);assert.equal(media[0].paused,false);
  assert.equal(await audio.playHurt(),true);assert.equal(audio.getState().voices,1);
  audio.reset();assert.equal(audio.getState().voices,0);assert.equal(sources[0].ended,true);
});

test('pause, mute and hiding cancel a download requested before that interruption',async()=>{
  for(const interrupt of [audio=>audio.setRunning(false),audio=>audio.setEnabled(false),audio=>audio.setHidden(true)]){
    let resolveDownload;const pending=new Promise(resolve=>{resolveDownload=resolve;});
    const {audio,sources}=setup({fetchAudio:()=>pending});audio.unlock();audio.setRunning(true);
    const oldHurt=audio.playHurt();interrupt(audio);audio.setRunning(true);audio.setEnabled(true);audio.setHidden(false);
    resolveDownload({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
    assert.equal(await oldHurt,false);assert.equal(sources.length,0);
  }
});

test('late media promises cannot resume audio after reset, hiding, or disposal',async()=>{
  const {audio,media,errors}=setup({deferMedia:true});audio.unlock();audio.setRunning(true);audio.finish('lost');
  audio.setHidden(true);for(const item of media)for(const pending of item.pending)pending.resolve();await flush();
  assert.equal(media.every(item=>item.paused),true);
  audio.setHidden(false);const result=media[1];const oldEnded=result.listeners()[0];audio.reset();
  for(const pending of result.pending)pending.resolve();await flush();assert.equal(result.paused,true);
  audio.dispose();result.ended=true;oldEnded();audio.unlock();audio.finish('lost');
  assert.equal(audio.getState().disposed,true);assert.equal(audio.getState().outcome,null);assert.equal(errors.length,0);
});

test('an outcome requested before unlock selects the right recording on the next gesture',async()=>{
  const {audio,media,plays}=setup();audio.finish('lost');audio.unlock();await flush();
  assert.equal(media[1].src,NYAN_AUDIO_URLS.lost);
  assert.deepEqual(audiblePlays(plays),[NYAN_AUDIO_URLS.lost]);
});
