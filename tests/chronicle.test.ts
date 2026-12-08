import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,endings,boss,join,proof,lore,starters} from '../src/chronicle/story.ts';
test('장편 원정은 홀로 시작하며 첫 동료와 최대 다섯 명의 동행을 구분한다',()=>{
 const s=fresh();assert.deepEqual(s.party,[]);assert.equal(starters.length,6);
 for(const id of starters.slice(0,5))assert.ok(join(s,id));
 assert.equal(join(s,starters[5]),false);
 proof(s,1,1,2);assert.deepEqual(s.proof,[1,2]);
});
test('시나리오 인물과 개인 사건, 최종 보스와 결말 데이터가 연결된다',()=>{
 assert.equal(lore.chars.length,30);assert.ok(lore.chars.every(c=>c.quests.length===5&&c.awaken.length===3));assert.equal(lore.bonds.length,28);
 const ids=['bound','siege','fusion','covenant','burn','design'].map(f=>{const s=fresh();s.flags.push(f,'banish');return boss(s);});
 assert.equal(new Set(ids).size,6);
});
test('네 회로의 조합마다 결말이 있으며 열여섯 결말이 모두 후보가 된다',()=>{
 const covered=new Set<number>();
 for(const flags of [[],['open','rights','roots','trade','souls','crown','rescue'],['dissolve','open','rescue','secular','clinic','souls'],['council','open','rescue'],['iron']]){
 const s=fresh();s.departed=['C01'];s.proof=[11];s.flags=flags;
 for(const a of ['free','loop'])for(const b of ['renew','central'])for(const c of ['transfer','keep','seal'])for(const d of ['clean','seal']){
 s.modules=[a,b,c,d];const list=endings(s);assert.ok(list.length);list.forEach(e=>covered.add(e));
 }}
 assert.equal(covered.size,16);
});

test('성장 카드는 원정마다 한 길을 선택하고 보상을 한 번만 계산한다',async()=>{
 const {earnGrowth,growthOffers,takeGrowth,combatGrowth}=await import('../src/chronicle/growth.ts');
 const state=fresh();
 assert.deepEqual(growthOffers(state),[]);
 earnGrowth(state,'rescue',42);
 earnGrowth(state,'rescue',42);
 assert.deepEqual(growthOffers(state).map(card=>card.id),['blade','guard','flame']);
 assert.equal(takeGrowth(state,'guard'),true);
 assert.equal(state.growth?.xp,2);
 assert.deepEqual(combatGrowth(state).actions,['e']);
 earnGrowth(state,'pact',60);

 const offers=growthOffers(state);
 assert.equal(offers.length,3);
 assert.equal(new Set(offers.map(card=>card.id)).size,3);
 assert.ok(offers.every(card=>card.path==='guard'));
 const restored=JSON.parse(JSON.stringify(state));
 assert.deepEqual(growthOffers(restored),offers);
 assert.equal(takeGrowth(restored,'blade'),false);
 assert.equal(takeGrowth(restored,offers[0].id),true);
 assert.deepEqual(growthOffers(restored),[]);
 assert.deepEqual(restored.growth.rewards,[offers[0].id]);
 assert.deepEqual(combatGrowth(fresh()).actions,[]);
});

test('권역별 분기 시드 1280개에서 모든 방이 연결되고 정비 경로를 거쳐 봉쇄선에 도달한다',async()=>{
 const {buildRoute,enterRoom,clearRoom}=await import('../src/chronicle/expedition.ts');
 const {validRoute}=await import('../src/chronicle/persistence.ts');
 for(let seed=0;seed<256;seed++)for(let region=0;region<5;region++){
   const route=buildRoute(seed,region);
   assert.ok(validRoute(route));
   assert.deepEqual(route,buildRoute(seed,region));
   const rooms=new Map(route.rooms.map(room=>[room.id,room]));
   const reached=new Set<string>();
   const visit=(id:string)=>{
     if(reached.has(id))return;
     reached.add(id);
     const from=rooms.get(id)!;
     for(const link of from.links){
       const to=rooms.get(link)!;
       assert.equal(to.depth,from.depth+1);
       assert.ok(from.kind!=='elite'||to.kind!=='elite');
       if(to.kind==='boss')assert.equal(from.kind,'rest');
       visit(link);
     }
   };
   visit(route.current);
   assert.equal(reached.size,route.rooms.length);
   while(!route.completed){
     const next=rooms.get(route.current)!.links[0];
     assert.ok(enterRoom(route,next));
     assert.equal(enterRoom(route,next),false);
     assert.ok(clearRoom(route,next));
     assert.equal(clearRoom(route,next),false);
   }
 }
 assert.notDeepEqual(buildRoute(45,0).rooms,buildRoute(46,0).rooms);
});

test('동일 원정 보상은 한 번만 받고 시작 특성은 같은 시드에서 재현된다',async()=>{
 const {newLegacy,recordExpedition,pairKey}=await import('../src/chronicle/party.ts');
 const {traitOffers,applyTrait}=await import('../src/chronicle/growth.ts');
 const profile=newLegacy();
 assert.ok(recordExpedition(profile,'first/result',['C01','C21'],2,3));
 assert.equal(recordExpedition(profile,'first/result',['C01','C21'],2,3),false);
 assert.equal(profile.shards,3);
 assert.ok(profile.unlocked);
 assert.equal(profile.pairs[pairKey('C21','C01')],4);
 const s=fresh();
 const choices=traitOffers(s.seed);
 assert.equal(new Set(choices).size,3);
 assert.deepEqual(choices,traitOffers(s.seed));
 assert.ok(applyTrait(s,choices[0]));
 assert.equal(applyTrait(s,choices[1]),false);
});

test('장편 원정은 손상된 현재 저장에서 이전 정상 체크포인트로 복구한다',async()=>{
 const {validChronicle,readCheckpoint,writeCheckpoint}=await import('../src/chronicle/persistence.ts');
 const map=new Map<string,string>();
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(id:string)=>map.get(id)??null,setItem:(id:string,value:string)=>map.set(id,value)}});
 try{
   const state=fresh();
   writeCheckpoint('test',state,validChronicle);
   state.hp=100;
   writeCheckpoint('test',state,validChronicle);
   map.set('test',JSON.stringify({...state,party:['unknown']}));
   assert.equal(readCheckpoint('test',validChronicle)?.hp,200);
   assert.ok(validChronicle(fresh()));
 }finally{
   if(previous)Object.defineProperty(globalThis,'localStorage',previous);
   else Reflect.deleteProperty(globalThis,'localStorage');
 }
});

test('원정 장비는 소유 여부와 한 벌의 방어구, 두 개의 장신구 슬롯을 검증한다',async()=>{
 const {equipGear}=await import('../src/chronicle/expedition.ts');
 const gear:{owned:('coat'|'mail'|'ribbon'|'seal')[];armor?:'coat'|'mail';charms:('ribbon'|'seal')[]}={owned:['coat','mail','ribbon'],charms:[]};
 assert.equal(equipGear(gear,'seal'),false);
 assert.ok(equipGear(gear,'coat'));
 assert.ok(equipGear(gear,'mail'));
 assert.equal(gear.armor,'mail');
 assert.ok(equipGear(gear,'ribbon'));
 gear.owned.push('seal');
 assert.ok(equipGear(gear,'seal'));
 assert.deepEqual(gear.charms,['ribbon','seal']);
 assert.ok(equipGear(gear,'ribbon'));
 assert.deepEqual(gear.charms,['seal']);
});
