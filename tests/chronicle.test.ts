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
 assert.notDeepEqual(combatGrowth(restored).modifiers,combatGrowth(state).modifiers);
 assert.deepEqual(combatGrowth(fresh()).actions,[]);
});
