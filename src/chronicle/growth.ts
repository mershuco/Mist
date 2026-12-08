import type {Action} from '../content.ts';
import type {State} from './story.ts';

export const paths = {
  blade: {name:'검투사', symbol:'⚔︎', action:'q'},
  guard: {name:'수호기사', symbol:'⛨', action:'e'},
  flame: {name:'마검사', symbol:'✧', action:'f'},
} as const;

export type Path = keyof typeof paths;
type Technique = Extract<Action,'q'|'e'|'f'|'r'>;
type Effect = 'damage'|'posture'|'stamina'|'mana'|'armor'|'technique'|'ultimate';
type Reward = {title:string; description:string; symbol:string; effect:Effect; amount:number};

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

export function growthOffers(state: State) {
  const growth = initGrowth(state);
  if (growth.xp < growthCost(growth)) return [];
  if (!growth.path) {
    return (Object.keys(paths) as Path[]).map(path => ({
      id:path, path, category:paths[path].name, symbol:paths[path].symbol, ...firstChoice[path],
    }));
  }
  const path = growth.path;
  const primary = decks[path].map((reward,index) => ({...reward,id:path+'-'+index}));
  if (growth.rewards.length >= 2 && !growth.rewards.includes('ultimate')) primary.push({...ultimate,id:'ultimate'});
  const offset = (state.seed + growth.rewards.length * 31) % primary.length;
  return primary.map((_,index) => primary[(index+offset)%primary.length]).slice(0,3)
    .map(reward => ({...reward,path,category:reward.id==='ultimate'?'궁극기':paths[path].name}));
}

export function takeGrowth(state: State, id:string) {
  const choice = growthOffers(state).find(offer => offer.id===id);
  if (!choice) return false;
  const growth = initGrowth(state);
  growth.xp -= growthCost(growth);
  if (growth.path) growth.rewards.push(id);
  else growth.path = choice.path;
  return true;
}

export function combatGrowth(state: State) {
  const growth = initGrowth(state);
  const actions:Technique[] = growth.path ? [paths[growth.path].action] : [];
  const modifiers = {damage:0,posture:0,stamina:0,mana:0,armor:0,technique:0};
  const path = growth.path;
  if (path) for (const id of growth.rewards) {
    if (id==='ultimate') {
      actions.push('r');
      continue;
    }
    const reward = decks[path][Number(id.split('-')[1])];
    if (reward && reward.effect!=='ultimate') modifiers[reward.effect] += reward.amount;
  }
  return {actions,modifiers};
}
