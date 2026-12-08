import {areaIds, areas, companions, items, tactics, type AreaId, type CompanionId, type ItemId, type Tactic} from './content.ts';

export type Outcome = 'slain' | 'purified' | 'lost';
export type Ally = {id:CompanionId; hp:number; trust:number; ult:number; state:'active'|'down'|'dead'; down:number; maxHp?:number; rescues?:number};
export type Run = {
  id:string; seed:number; area:AreaId; x:number; y:number; elapsed:number;
  player:{name:string; tint:string; hp:number; maxHp:number; mana:number; stamina:number; ult:number; corruption:number; level:number; xp:number; points:number; mastery:number; specialization:''|'검투사'|'수호기사'};
  gold:number; supplies:number; allies:Ally[]; bag:Partial<Record<ItemId,number>>; stock:Partial<Record<ItemId,number>>; weapon:'sword'|'blade';
  upgrade:number; tactic:Tactic; flags:string[]; defeated:string[]; visited:AreaId[]; result:Outcome|null; reputation:number;
};
export type RecordEntry = {id:string; name:string; seed:number; outcome:Outcome; seconds:number; allies:CompanionId[]; date:string};
export type Settings = {scale:number; reducedMotion:boolean; aimAssist:boolean; touch:boolean; parryWindow:number};
export type Save = {version:1; run:Run|null; history:RecordEntry[]; journal:string[]; settings:Settings};
export const newSave = ():Save => ({version:1,run:null,history:[],journal:[],settings:{scale:100,reducedMotion:false,aimAssist:true,touch:false,parryWindow:200}});
export function createRun(name:string, tint:string, seed = crypto.getRandomValues(new Uint32Array(1))[0]):Run {
  return {
    id:crypto.randomUUID(),seed,area:'village',x:355,y:388,elapsed:0,
    player:{name:name.trim().slice(0,18)||'이름 없는 기사',tint,hp:200,maxHp:200,mana:60,stamina:100,ult:0,corruption:0,level:1,xp:0,points:0,mastery:0,specialization:''},
    gold:150,supplies:2,allies:[],bag:{sword:1,potion:3,tonic:1},stock:{potion:5,tonic:3,salt:3,iron:6,herb:5},weapon:'sword',
    upgrade:0,tactic:'balanced',flags:[],defeated:[],visited:['village'],result:null,reputation:0
  };
}
export function randomSource(seed:number) {
  let value = seed|0;
  return () => {
    value = (value + 0x6d2b79f5)|0;
    let t = Math.imul(value ^ value >>> 15, value | 1);
    t = (t + Math.imul(t ^ t >>> 7, t | 61)) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function mark(run:Run, flag:string) {
  if (run.flags.includes(flag)) return false;
  run.flags.push(flag);
  return true;
}
export function add(run:Run, item:ItemId, count:number) {
  const total = (run.bag[item] ?? 0) + count;
  if (total > 0) run.bag[item] = total;
  else delete run.bag[item];
}
export function recruit(run:Run, id:CompanionId) {
  if (run.allies.length >= 5 || run.allies.some(ally => ally.id === id)) return false;
  run.allies.push({id,hp:companions[id].hp,trust:35,ult:70,state:'active',down:0});
  return true;
}
export function travel(run:Run, next:AreaId) {
  const exits:readonly AreaId[] = areas[run.area].exits;
  if (!exits.includes(next) || run.result) return false;
  if (run.area === 'village' && next === 'forest' && !run.flags.includes('bell')) return false;
  run.area = next;
  run.x = 355;
  run.y = 388;
  if (!run.visited.includes(next)) run.visited.push(next);
  return true;
}
export function canPurify(run:Run) {
  return run.area === 'den' && !run.result && run.flags.includes('shrine') &&
    run.allies.some(ally => ally.id === 'C11' && ally.state === 'active' && ally.trust >= 55);
}
export function obtainEvidence(run:Run, point:string) {
  const owners:Record<string,CompanionId> = {ribbon:'C11',orders:'C01',research:'C06',ban:'C21'};
  const ally = run.allies.find(member => member.id === owners[point] && member.state === 'active');
  if (!ally || !mark(run,point)) return false;
  ally.trust = Math.min(100, ally.trust + 22);
  run.reputation += 1;
  return true;
}
export function finish(save:Save, outcome:Outcome) {
  const run = save.run;
  if (!run || run.result) return false;
  if (outcome === 'purified' && !canPurify(run)) return false;
  run.result = outcome;
  if (outcome !== 'lost') {
    add(run,outcome === 'slain' ? 'fang' : 'moon',1);
    mark(run,'B01');
  }
  if (!save.history.some(record => record.id === run.id)) {
    const allies = run.allies.filter(ally=>ally.state !== 'dead').map(ally=>ally.id);
    save.history.unshift({id:run.id, name:run.player.name, seed:run.seed, outcome, seconds:Math.floor(run.elapsed/1000), allies, date:new Date().toISOString()});
  }
  return true;
}
export function awardXp(run:Run, amount:number) {
  const p = run.player;
  p.xp += amount;
  while (p.xp >= p.level*55) {
    p.xp -= p.level*55;
    p.level += 1;
    p.points += 1;
    p.maxHp += 10;
    p.hp = Math.min(p.maxHp,p.hp + 25);
  }
}
export const getPrice = (run:Run,id:ItemId) => Math.max(1, Math.round(items[id].price * (1-Math.min(run.reputation,5)*0.03)));
export function buy(run:Run,id:ItemId) {
  const price = getPrice(run,id);
  const stock = run.stock[id] ?? 0;
  if (stock < 1 || run.gold < price || run.result) return false;
  run.gold -= price;
  run.stock[id] = stock-1;
  add(run,id,1);
  return true;
}
export function sell(run:Run,id:ItemId) {
  if (!run.bag[id] || !items[id].price || run.weapon === id || run.result) return false;
  add(run,id,-1);
  run.gold += Math.floor(getPrice(run,id)*0.42);
  return true;
}
export function craft(run:Run, target:'blade'|'potion') {
  const recipe = target === 'blade' ? {material:'iron' as const,count:3,gold:55} : {material:'herb' as const,count:2,gold:8};
  if ((target === 'blade' && run.bag.blade) || (run.bag[recipe.material] ?? 0) < recipe.count || run.gold < recipe.gold || run.result) return false;
  add(run,recipe.material,-recipe.count);
  run.gold -= recipe.gold;
  add(run,target,1);
  return true;
}
export function upgrade(run:Run) {
  const cost = 25 + run.upgrade*20;
  if (run.upgrade >= 3 || run.gold < cost || (run.bag.iron ?? 0) < 2 || run.result) return false;
  run.upgrade += 1;
  run.gold -= cost;
  add(run,'iron',-2);
  return true;
}
export function consume(run:Run,id:'potion'|'tonic'|'salt') {
  const p = run.player;
  if (!run.bag[id] || run.result) return false;
  if (id === 'potion' && p.hp < p.maxHp) p.hp = Math.min(p.maxHp,p.hp+65);
  else if (id === 'tonic' && (p.mana < 60 || p.stamina < 100)) {
    p.mana = Math.min(60,p.mana+35);
    p.stamina = Math.min(100,p.stamina+35);
  } else if (id === 'salt' && p.corruption > 0) p.corruption = Math.max(0,p.corruption-30);
  else return false;
  add(run,id,-1);
  return true;
}
export function rest(run:Run) {
  if (!run.supplies || run.result) return false;
  run.supplies--;
  Object.assign(run.player,{hp:run.player.maxHp,mana:60,stamina:100,corruption:Math.max(0,run.player.corruption-25)});
  for (const ally of run.allies) {
    if (ally.state !== 'dead') Object.assign(ally,{state:'active',hp:companions[ally.id].hp,down:0});
  }
  return true;
}

const number = (v:unknown,low=0,high=1e12) => typeof v==='number' && Number.isFinite(v) && v>=low && v<=high;
const obj = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v);
const string = (v:unknown, length=180):v is string => typeof v==='string' && v.length<=length;
const strings = (v:unknown) => Array.isArray(v) && v.length<=10000 && v.every(item=>string(item));
const has = (o:object,k:unknown) => typeof k==='string' && Object.hasOwn(o,k);
const area = (v:unknown) => typeof v==='string' && (areaIds as string[]).includes(v);
const outcome = (v:unknown) => v==='slain'||v==='purified'||v==='lost';
export function validSave(value:unknown):value is Save {
  if (!obj(value) || value.version!==1 || !strings(value.journal) || !Array.isArray(value.history) || value.history.length>10000) return false;
  if (!value.history.every(r => obj(r) && string(r.id) && string(r.name,18) && string(r.date) && number(r.seed,0,4294967295) && number(r.seconds) && outcome(r.outcome) && Array.isArray(r.allies) && r.allies.every(id=>has(companions,id)))) return false;
  const s=value.settings;
  if (!obj(s) || !number(s.scale,75,150) || !number(s.parryWindow,150,300) || [s.reducedMotion,s.aimAssist,s.touch].some(v=>typeof v!=='boolean')) return false;
  const r=value.run;
  if (r===null) return true;
  if (!obj(r) || !string(r.id) || !number(r.seed,0,4294967295) || !area(r.area) || !number(r.x,32,1288) || !number(r.y,32,738) || !number(r.elapsed) || !number(r.gold) || !number(r.supplies) || !number(r.upgrade,0,3) || !number(r.reputation,0,50) || !has(tactics,r.tactic) || (r.weapon!=='sword'&&r.weapon!=='blade') || !strings(r.flags) || !strings(r.defeated) || !Array.isArray(r.visited) || !r.visited.every(area) || (r.result!==null && !outcome(r.result))) return false;
  if (![r.stock,r.bag].every(v=>obj(v)&&Object.entries(v).every(([id,count])=>has(items,id)&&number(count,0,9999)&&Number.isInteger(count)))) return false;
  if (!obj(r.bag) || !r.bag[r.weapon] || !Array.isArray(r.allies) || r.allies.length>5) return false;
  const ids=new Set();
  for (const a of r.allies) {
    if (!obj(a)||!has(companions,a.id)||ids.has(a.id)||!number(a.hp,0,companions[a.id as CompanionId].hp)||!number(a.trust,0,100)||!number(a.ult,0,100)||!number(a.down,0,22000)||!['active','down','dead'].includes(String(a.state))) return false;
    ids.add(a.id);
  }
  const p=r.player;
  return obj(p) && string(p.name,18) && string(p.tint,7) && /^#[\da-f]{6}$/i.test(p.tint) &&
    number(p.maxHp,200,99000) && number(p.hp,0,p.maxHp as number) && number(p.mana,0,60) && number(p.stamina,0,100) && number(p.corruption,0,100) && number(p.ult,0,100) &&
    number(p.level,1,1000) && number(p.xp) && number(p.points) && number(p.mastery) && ['', '검투사','수호기사'].includes(String(p.specialization));
}
