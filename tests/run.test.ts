import test from 'node:test';
import assert from 'node:assert/strict';
import {buy, canPurify, createRun, craft, finish, mark, newSave, obtainEvidence, randomSource, recruit, sell, travel, upgrade, validSave} from '../src/run.ts';

test('시드는 동일한 배치를 재현하고 에버린의 구조 신호가 숲 경로를 연다',()=>{
  const a=randomSource(412),b=randomSource(412);
  assert.deepEqual(Array.from({length:20},a),Array.from({length:20},b));
  const r=createRun('기사','#698484',412);
  assert.equal(travel(r,'den'),false);
  assert.equal(travel(r,'forest'),false);
  mark(r,'bell');
  assert.equal(travel(r,'forest'),true);
  assert.equal(travel(r,'den'),true);
});

test('실비아의 신뢰와 비문이 정화를 해금하고 기록이 중복되지 않는다',()=>{
  const s=newSave(),r=createRun('순례자','#698484',1);
  s.run=r;
  r.area='den';
  assert.equal(obtainEvidence(r,'ribbon'),false);
  assert.equal(finish(s,'purified'),false);
  assert.equal(recruit(r,'C11'),true);
  assert.equal(recruit(r,'C11'),false);
  assert.equal(obtainEvidence(r,'ribbon'),true);
  assert.equal(obtainEvidence(r,'ribbon'),false);
  assert.equal(canPurify(r),false);
  mark(r,'shrine');
  assert.equal(canPurify(r),true);
  assert.equal(finish(s,'purified'),true);
  assert.equal(finish(s,'slain'),false);
  assert.equal(s.history.length,1);
  assert.equal(r.bag.moon,1);
  assert.equal(r.bag.fang,undefined);
  assert.equal(validSave(JSON.parse(JSON.stringify(s))),true);
});

test('재고와 재료가 있는 거래만 장부에 반영된다',()=>{
  const r=createRun('기사','#698484',90);
  const before=structuredClone(r);
  assert.equal(buy(r,'fang'),false);
  assert.equal(sell(r,'sword'),false);
  assert.equal(craft(r,'blade'),false);
  assert.equal(upgrade(r),false);
  assert.deepEqual(r,before);
  assert.equal(buy(r,'iron'),true);
  assert.equal(r.stock.iron,5);
  assert.equal(r.gold,138);
  r.bag.iron=5;
  assert.equal(craft(r,'blade'),true);
  assert.equal(craft(r,'blade'),false);
  assert.equal(upgrade(r),true);
  assert.equal(r.gold,58);
  assert.equal(r.bag.iron,undefined);
});

test('잘못된 저장을 거부하고 영구 기록은 새 원정에서 유지된다',()=>{
  const s=newSave();
  s.run=createRun('기사','#698484',90);
  finish(s,'lost');
  const previous=s.run.id;
  s.run=createRun('기사','#698484',91);
  assert.equal(s.history[0].id,previous);
  assert.equal(s.run.result,null);
  const invalid=structuredClone(s);
  invalid.run!.player.mana=999;
  assert.equal(validSave(invalid),false);
});
