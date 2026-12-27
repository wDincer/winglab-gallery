import test from 'node:test';
import assert from 'node:assert/strict';
import {createDuelState,DUEL,ENEMY_MAX_HEALTH,PLAYER_MAX_HEALTH,firePlayer,stepDuel} from '../public/oyunlar/nyan-duello/duel.js';

const level={active:true,angle:90,leftAngle:90,rightAngle:90,bank:0};
const dt=1/60;

function airborne(){
  const state=createDuelState();
  state.status='playing';
  Object.assign(state.flight,{altitude:DUEL.launchHeight,speed:48,flying:true,launching:false});
  return state;
}

function tick(state,events=[],input=level,elapsed=dt){
  stepDuel(state,input,elapsed);
  events.push(...state.events);
}

function hitEnemy(state,events=[]){
  while(state.cooldown>0)tick(state,events);
  const before=state.hits;
  assert.equal(firePlayer(state),true,'an airborne player can fire after cooldown');
  events.push(...state.events);
  for(let frames=0;frames<120&&state.hits===before;frames++)tick(state,events);
  assert.equal(state.hits,before+1,'the fired projectile reaches the moving opponent');
}

function incomingHit(state,events=[]){
  const p=state.flight;
  // Cross the player in one frame to exercise swept projectile collision.
  state.projectiles.push({id:++state.id,owner:'enemy',x:p.x-20,y:p.altitude+2.15,z:-p.distance,vx:400,vy:0,vz:0,age:0});
  tick(state,events,level,.1);
}

test('nine projectile hits leave the opponent alive with one heart',()=>{
  const state=airborne(),events=[];
  for(let hit=1;hit<=9;hit++){
    hitEnemy(state,events);
    assert.equal(state.status,'playing');
    assert.equal(state.enemy.health,10-hit);
    assert.equal(state.health,10-events.filter(e=>e.type==='player-hit').length);
  }
  assert.equal(state.hits,9);
  assert.deepEqual(events.filter(e=>e.type==='enemy-hit').map(e=>e.hp),[9,8,7,6,5,4,3,2,1]);
  assert.equal(events.some(event=>event.type==='won'),false);
});

test('the tenth actual projectile hit wins once and ends further damage',()=>{
  const state=airborne(),events=[];
  for(let hit=0;hit<10;hit++)hitEnemy(state,events);
  assert.equal(state.enemy.health,0);
  assert.equal(state.status,'won');
  assert.equal(state.hits,10);
  assert.equal(events.filter(event=>event.type==='won').length,1);
  assert.equal(events.filter(event=>event.type==='explosion').length,1);
  assert.equal(firePlayer(state),false);
  for(let frame=0;frame<60;frame++)tick(state,events);
  assert.equal(state.hits,10);
  assert.equal(events.filter(event=>event.type==='won').length,1);
  assert.deepEqual(events.filter(e=>e.type==='enemy-hit').map(e=>e.hp),[9,8,7,6,5,4,3,2,1,0]);
});

test('each consecutive incoming shot costs one heart, even during the previous hit flash',()=>{
  const state=airborne(),events=[];
  for(let hit=1;hit<=10;hit++){
    incomingHit(state,events);
    assert.equal(state.health,10-hit);
    assert.equal(state.status,hit===10?'lost':'playing');
  }
  assert.equal(state.enemy.health,10);
  assert.equal(state.hits,0);
  assert.deepEqual(events.filter(e=>e.type==='player-hit').map(e=>e.hp),[9,8,7,6,5,4,3,2,1,0]);
  assert.equal(events.filter(event=>event.type==='lost').length,1);
});

test('a projectile is consumed on impact and cannot hit the opponent twice',()=>{
  const state=airborne(),events=[];
  hitEnemy(state,events);
  assert.equal(state.projectiles.filter(shot=>shot.owner==='player').length,0);
  for(let frame=0;frame<120;frame++)tick(state,events);
  assert.equal(state.hits,1);
  assert.equal(state.enemy.health,9);
  assert.equal(events.filter(event=>event.type==='enemy-hit').length,1);
});

test('paused or missing tracking freezes flight, projectiles and duel timers',()=>{
  for(const input of[{...level,paused:true},{...level,active:false}]){
    const state=airborne();
    assert.equal(firePlayer(state),true);
    tick(state);
    const frozen=structuredClone(state);
    for(let frame=0;frame<90;frame++)stepDuel(state,input,.1);
    assert.deepEqual(state,{...frozen,events:[]});
  }
});

test('a new duel resets both cats to ten hearts',()=>{
  const previous=airborne();
  hitEnemy(previous);
  incomingHit(previous);
  const reset=createDuelState();
  assert.equal(ENEMY_MAX_HEALTH,10);
  assert.equal(PLAYER_MAX_HEALTH,10);
  assert.equal(DUEL.enemyHealth,ENEMY_MAX_HEALTH);
  assert.equal(DUEL.health,PLAYER_MAX_HEALTH);
  assert.equal(reset.enemy.health,ENEMY_MAX_HEALTH);
  assert.equal(reset.health,PLAYER_MAX_HEALTH);
  assert.equal(reset.status,'ready');
  assert.equal(reset.hits,0);
  assert.equal(reset.shots,0);
  assert.equal(reset.time,0);
  assert.deepEqual(reset.projectiles,[]);
  assert.equal(previous.enemy.health,9);
  assert.equal(previous.health,9);
});

test('W launches from rest, S descends immediately, and releasing either holds height',()=>{
  const state=createDuelState();
  state.status='playing';
  const p=state.flight;
  for(let i=0;i<30;i++)tick(state,[],{...level,vertical:1});
  const raised=p.altitude;
  assert.ok(p.flying&&raised>0&&raised<DUEL.launchHeight);
  assert.equal(p.flapCount,0);
  for(let i=0;i<30;i++)tick(state);
  assert.equal(p.altitude,raised);
  assert.equal(p.verticalSpeed,0);
  for(let i=0;i<15;i++)tick(state,[],{...level,vertical:-1});
  const lowered=p.altitude;
  assert.ok(lowered>0&&lowered<raised);
  for(let i=0;i<30;i++)tick(state,[],{...level,vertical:0});
  assert.equal(p.altitude,lowered);
  assert.equal(p.verticalSpeed,0);
  for(let i=0;i<30;i++)tick(state,[],{...level,vertical:-1});
  assert.equal(p.altitude,0);
  assert.equal(p.flying,false);
  tick(state,[],{...level,vertical:1});
  assert.ok(p.flying&&p.altitude>0);
});

test('manual altitude overrides takeoff lift until a fresh flap and preserves wing controls',()=>{
  const state=createDuelState();
  state.status='playing';
  const p=state.flight;
  tick(state,[],{...level,flap:true});
  for(let i=0;i<12;i++)tick(state);
  assert.ok(p.launching&&p.verticalSpeed>0);
  const before=p.altitude;
  tick(state,[],{...level,vertical:-1});
  assert.ok(p.altitude<before&&!p.launching);
  const held=p.altitude;
  for(let i=0;i<50;i++)tick(state);
  assert.equal(p.altitude,held);
  tick(state,[],{...level,flap:true});
  assert.ok(p.altitude>held);
  assert.equal(p.flapCount,2);
  for(let i=0;i<60;i++)tick(state);
  tick(state,[],{active:true,angle:45});
  assert.equal(p.band,'dive');
  assert.ok(p.verticalSpeed<0);
  tick(state,[],{active:true,angle:140});
  assert.equal(p.band,'brake');
  assert.equal(p.verticalSpeed,0);
});

test('a camera downstroke restores lift after using keyboard altitude controls',()=>{
  const state=airborne();
  tick(state,[],{...level,vertical:1});
  const height=state.flight.altitude;
  for(let i=0;i<12;i++)tick(state,[],{active:true,leftAngle:145,rightAngle:145});
  assert.equal(state.flight.altitude,height);
  tick(state,[],{active:true,leftAngle:90,rightAngle:90});
  assert.equal(state.flight.flapCount,1);
  assert.ok(state.flight.altitude>height);
});
