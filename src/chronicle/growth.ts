import {randomSource} from '../run.ts';
import type {Action} from '../content.ts';
import type {State} from './story.ts';

export const paths = {
  blade: {name:'검투사', symbol:'⚔︎', action:'q'},
  guard: {name:'수호기사', symbol:'⛨', action:'e'},
  flame: {name:'마검사', symbol:'✧', action:'f'},
} as const;

export type Path = keyof typeof paths;
type Technique = Extract<Action,'q'|'e'|'f'|'r'>;
type Effect = 'damage'|'posture'|'stamina'|'mana'|'armor'|'technique'|'ultimate'|'ward'|'parry'|'salvage'|'supply'|'mend';
type Reward = {title:string; description:string; symbol:string; effect:Effect; amount:number; rarity?:'일반'|'고급'|'희귀'|'영웅'|'전설'; cap?:number};

const decks: Record<Path, readonly Reward[]> = {
  blade: [
    {title:'날을 세우다', description:'검격과 강공격 피해가 6 증가합니다.', symbol:'⚔︎', effect:'damage', amount:6},
    {title:'넓어지는 초승달', description:'초승달 베기 피해가 10 증가합니다.', symbol:'☾', effect:'technique', amount:10},
    {title:'가벼운 발놀림', description:'회피를 포함한 행동의 기력 소모가 3 감소합니다.', symbol:'»', effect:'stamina', amount:3},
    {title:'갑옷의 틈', description:'공격으로 깎는 적의 자세가 8 증가합니다.', symbol:'◇', effect:'posture', amount:8},
  ],
  guard: [
    {title:'굳건한 방패', description:'방어 자세로 받는 피해가 5 감소합니다.', symbol:'⛨', effect:'armor', amount:5},
    {title:'무너뜨리는 방패', description:'방패 강타 피해가 10 증가합니다.', symbol:'◈', effect:'technique', amount:10},
    {title:'지치지 않는 수비', description:'회피를 포함한 행동의 기력 소모가 3 감소합니다.', symbol:'»', effect:'stamina', amount:3},
    {title:'압도하는 무게', description:'공격으로 깎는 적의 자세가 8 증가합니다.', symbol:'◇', effect:'posture', amount:8},
  ],
  flame: [
    {title:'타오르는 잔불', description:'수비대의 화톳불 피해가 10 증가합니다.', symbol:'✧', effect:'technique', amount:10},
    {title:'마력 절제', description:'특수 기술의 마나 소모가 3 감소합니다.', symbol:'✦', effect:'mana', amount:3},
    {title:'잿빛 갑옷', description:'방어 자세로 받는 피해가 5 감소합니다.', symbol:'⛨', effect:'armor', amount:5},
    {title:'뜨거워지는 칼날', description:'검격과 강공격 피해가 6 증가합니다.', symbol:'⚔︎', effect:'damage', amount:6},
  ],
};
const firstChoice = {
  blade: {title:'초승달 베기', description:'앞쪽의 적 여럿을 넓게 벱니다. 검격과 회피를 강화하는 길입니다.'},
  guard: {title:'방패 강타', description:'방패로 적의 자세를 크게 무너뜨립니다. 방어와 제압을 강화하는 길입니다.'},
  flame: {title:'수비대의 화톳불', description:'주변 적을 불길로 공격합니다. 마나와 화염을 강화하는 길입니다.'},
};
const ultimate: Reward = {title:'새벽의 맹세', description:'궁극기가 열립니다. 전투에서 충전해 주변의 적에게 큰 피해를 줍니다.', symbol:'✦', effect:'ultimate', amount:1};

const common:Record<string,Reward> = {
  ward:{title:'굳건한 전열',description:'동료가 받는 피해가 7% 감소합니다.',symbol:'⛨',effect:'ward',amount:7,rarity:'희귀',cap:3},
  parry:{title:'흔들리지 않는 의지',description:'패링 성공 시 기력을 12 회복합니다.',symbol:'◈',effect:'parry',amount:12,rarity:'고급',cap:2},
  salvage:{title:'전장의 보급금',description:'골드 30 G를 획득합니다.',symbol:'◇',effect:'salvage',amount:30},
  supply:{title:'비상 배낭',description:'회복 물약 1개를 획득합니다.',symbol:'✚',effect:'supply',amount:1},
  mend:{title:'응급 붕대',description:'기사의 체력을 35 회복합니다.',symbol:'✦',effect:'mend',amount:35},
};
const weights = {'일반':45,'고급':30,'희귀':17,'영웅':7,'전설':1};

export const startingTraits = {
  veteran:{name:'노련한 손',description:'검격과 강공격 피해 +3'},
  stride:{name:'갈대처럼',description:'행동 기력 소모 -2'},
  ward:{name:'앞에 서는 사람',description:'동료 피해 감소 8%'},
  medicine:{name:'비상 붕대',description:'회복 물약 1개 추가'},
  scavenger:{name:'낡은 주머니',description:'시작 골드 25 G 추가'},
  resolve:{name:'철의 호흡',description:'패링 성공 시 기력 8 회복'},
} as const;
export type Trait = keyof typeof startingTraits;

export function traitOffers(seed:number) {
  const random=randomSource(seed^0x27d4eb2d);
  const pool=Object.keys(startingTraits) as Trait[];
  return Array.from({length:3},()=>pool.splice(Math.floor(random()*pool.length),1)[0]);
}

export function applyTrait(state:State,trait:Trait) {
  if(state.trait||!traitOffers(state.seed).includes(trait))return false;
  state.trait=trait;
  if(trait==='medicine')state.potions=(state.potions??2)+1;
  if(trait==='scavenger')state.gold+=25;
  return true;
}

export type Growth = {xp:number; path?:Path; rewards:string[]; earned:string[]};

export function initGrowth(state: State): Growth {
  if (state.growth) return state.growth;
  // Saves made before cards retain their story progress and can spend its earned XP.
  const previousRanks = Number(state.flags.some(flag => ['rescue','guard','slain','banish','purify'].includes(flag)))
    + Number(state.proof.length >= 4) + Number(state.proof.length >= 8) + Number(Boolean(state.boss));
  const xp = previousRanks * 40 + 10 * previousRanks * Math.max(0, previousRanks-1);
  return state.growth = {xp,rewards:[],earned:[]};
}

export function earnGrowth(state: State, source:string, xp:number) {
  if (xp <= 0) return;
  const growth = initGrowth(state);
  if (growth.earned.includes(source)) return;
  growth.earned.push(source);
  growth.xp += xp;
}

export function growthCost(growth: Growth) {
  return 40 + (growth.path ? growth.rewards.length + 1 : 0) * 20;
}

export const growthLevel = (growth:Growth) => 1 + Number(Boolean(growth.path)) + growth.rewards.length;

export function growthOffers(state: State) {
  const growth = initGrowth(state);
  if (growthLevel(growth)>=30 || growth.xp < growthCost(growth)) return [];
  if (!growth.path) {
    return (Object.keys(paths) as Path[]).map(path => ({
      rarity:'전문화',stacks:0,cap:1,effect:undefined,amount:0,
      id:path, path, category:paths[path].name, symbol:paths[path].symbol, ...firstChoice[path],
    }));
  }
  const path = growth.path;
  const deck = decks[path].map((reward,index) => ({...reward,id:path+'-'+index,cap:3,rarity:reward.rarity??'고급' as const}));
  const roleCards = Object.entries(common).filter(([id])=>id!=='ward'||state.party.length>0)
    .map(([id,reward])=>({...reward,id}));
  const primary = [...deck,...roleCards];
  if (growth.rewards.length >= 2 && !growth.rewards.includes('ultimate')) {
    primary.push({...ultimate,id:'ultimate',cap:1,rarity:'전설'});
  }
  const pool=primary.map(reward=>({...reward,stacks:growth.rewards.filter(id=>id===reward.id).length}))
    .filter(reward=>reward.stacks<(reward.cap??Infinity));
  const random=randomSource(state.seed^Math.imul(growthLevel(growth),0x85ebca6b));
  return Array.from({length:3},()=>{
    let weight=random()*pool.reduce((sum,reward)=>sum+weights[reward.rarity??'일반'],0);
    const index=pool.findIndex(reward=>(weight-=weights[reward.rarity??'일반'])<0);
    const [reward]=pool.splice(Math.max(0,index),1);
    return {...reward,path,rarity:reward.rarity??'일반',category:reward.id==='ultimate'?'궁극기':paths[path].name};
  });

}

export function takeGrowth(state: State, id:string) {
  const choice = growthOffers(state).find(offer => offer.id===id);
  if (!choice) return false;
  const growth = initGrowth(state);
  growth.xp -= growthCost(growth);
  if (growth.path) growth.rewards.push(id);
  else growth.path = choice.path;
  if(choice.effect==='salvage')state.gold+=choice.amount;
  if(choice.effect==='supply')state.potions=(state.potions??2)+choice.amount;
  if(choice.effect==='mend')state.hp=Math.min(200,state.hp+choice.amount);
  return true;
}

export function combatGrowth(state: State) {
  const growth = initGrowth(state);
  const actions:Technique[] = growth.path ? [paths[growth.path].action] : [];
  const modifiers = {damage:0,posture:0,stamina:0,mana:0,armor:0,technique:0,ward:0,parry:0};
  const path = growth.path;
  if (path) for (const id of growth.rewards) {
    if (id==='ultimate') {
      actions.push('r');
      continue;
    }
    const reward = common[id]??decks[path][Number(id.split('-')[1])];
    if (reward && Object.hasOwn(modifiers,reward.effect)) modifiers[reward.effect as keyof typeof modifiers] += reward.amount;
  }
  if(state.trait==='veteran')modifiers.damage+=3;
  if(state.trait==='stride')modifiers.stamina+=2;
  if(state.trait==='ward')modifiers.ward+=8;
  if(state.trait==='resolve')modifiers.parry+=8;
  modifiers.armor=Math.min(10,modifiers.armor);
  modifiers.stamina=Math.min(9,modifiers.stamina);
  modifiers.mana=Math.min(9,modifiers.mana);
  return {actions,modifiers};
}
