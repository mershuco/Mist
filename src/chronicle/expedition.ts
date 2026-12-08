import {randomSource} from '../run.ts';
import type {AreaId, EnemyKind} from '../content.ts';

export const roomNames = {
  start:'진입 지점', battle:'교전', elite:'정예', companion:'동료 조우',
  event:'미확인 사건', rest:'휴식', shop:'상점', treasure:'보물', boss:'봉쇄선',
} as const;
export type RoomKind = keyof typeof roomNames;
export type Room = {
  id:string; depth:number; lane:number; kind:RoomKind; links:string[];
  terrain:AreaId; pack:EnemyKind[]; layout:number; companion:number; loot:number;
};
export type Route = {region:number; rooms:Room[]; current:string; entered?:string; history:string[]; completed:boolean};

const regions: {terrain:AreaId; pack:EnemyKind[]}[] = [
  {terrain:'fort',pack:['guard','wolf','knight']},
  {terrain:'forest',pack:['wolf','boar','vine']},
  {terrain:'den',pack:['guard','boar','knight']},
  {terrain:'trade',pack:['wolf','guard','boar']},
  {terrain:'sanctuary',pack:['vine','guard','knight']},
];
const chance: [RoomKind,number][] = [
  ['battle',40],['event',15],['elite',12],['companion',10],['rest',10],['shop',8],['treasure',5],
];

export const roomLayouts = [
  {start:{x:545,y:385}, enemies:[{x:620,y:350},{x:666,y:410},{x:770,y:355}]},
  {start:{x:520,y:400}, enemies:[{x:609,y:391},{x:696,y:328},{x:772,y:447}]},
  {start:{x:555,y:380}, enemies:[{x:640,y:412},{x:684,y:347},{x:789,y:419}]},
];

export function buildRoute(seed:number,region:number):Route {
  const rng=randomSource(seed^Math.imul(region+1,0x9e3779b1));
  const setting=regions[region];
  const roll=(max:number)=>Math.floor(rng()*max);
  const room=(depth:number,lane:number,kind:RoomKind):Room=>{
    const pack:EnemyKind[]=[];
    if(['battle','elite','boss'].includes(kind)){
      pack.push(setting.pack[roll(setting.pack.length)]);
      pack.push(kind==='battle'?setting.pack[roll(2)]:'knight');
      if(kind==='boss')pack.push('knight');
    }
    return {id:depth+'-'+lane,depth,lane,kind,links:[],terrain:setting.terrain,pack,layout:roll(roomLayouts.length),companion:roll(100),loot:roll(100)};
  };
  const pick=():RoomKind=>{
    let value=roll(100);
    for(const [kind,weight] of chance){
      if(value<weight)return kind;
      value-=weight;
    }
    return 'battle';
  };
  const layers:Room[][]=[[room(0,1,'start')]];
  for(let depth=1;depth<=4+(region>=2?1:0);depth++){
    const mandatory=depth===1?'companion':depth===2?'battle':depth===3?'shop':'treasure';
    const guaranteed=roll(3);
    layers.push([0,1,2].map(lane=>room(depth,lane,lane===guaranteed?mandatory:pick())));
  }
  const restDepth=layers.length;
  layers.push([room(restDepth,1,'rest')],[room(restDepth+1,1,'boss')]);
  layers.forEach((layer,depth)=>{
    const next=layers[depth+1]??[];
    for(const from of layer){
      const exits=next.filter(to=>Math.abs(to.lane-from.lane)<=1&&!(from.kind==='elite'&&to.kind==='elite'));
      from.links=(exits.length?exits:next.filter(to=>to.kind!=='elite')).map(to=>to.id);
    }
    // Every room has an entrance, and every nonterminal room has an exit.
    for(const to of next)if(!layer.some(from=>from.links.includes(to.id))){
      const source=layer.find(from=>from.kind!=='elite'||to.kind!=='elite');
      if(source)source.links.push(to.id);
    }
    for(const from of layer)if(!from.links.length&&next.length)from.links.push(next[0].id);
  });
  return {region,rooms:layers.flat(),current:'0-1',history:[],completed:false};
}

export function enterRoom(route:Route,id:string) {
  const from=route.rooms.find(room=>room.id===route.current);
  if(route.completed||route.entered||!from?.links.includes(id)||route.history.includes(id))return false;
  route.entered=id;
  return true;
}

export function clearRoom(route:Route,id:string) {
  if(route.completed||route.entered!==id||route.history.includes(id))return false;
  const room=route.rooms.find(room=>room.id===id);
  if(!room)return false;
  route.history.push(id);
  route.current=id;
  delete route.entered;
  route.completed=room.kind==='boss';
  return true;
}

export const relics: Record<string,{name:string;description:string}> = {
  order:{name:'부서진 기사단의 문장',description:'동료가 받는 피해를 18% 줄입니다.'},
  scabbard:{name:'전우의 검집',description:'동행 중인 전투 역할 하나당 기사 검격 피해가 2 증가합니다.'},
  ember:{name:'마지막 모닥불',description:'봉쇄선에 진입할 때 기사 체력이 25 회복됩니다.'},
  crystal:{name:'공명의 수정',description:'동료 연계 피해가 25% 증가합니다.'},
  crown:{name:'잊혀진 왕관',description:'동료 지휘 게이지가 20% 더 빨리 찹니다.'},
  chalice:{name:'치유의 성배',description:'동료에게 받은 회복이 기사 체력을 초과하면 3초간 보호 효과를 얻습니다.'},
};

export const expeditionGear = {
  coat:{name:'변경의 사슬옷',slot:'armor',price:75,description:'기사의 받는 피해가 12% 감소합니다.'},
  mail:{name:'백은 기사단 흉갑',slot:'armor',price:115,description:'기사의 받는 피해가 18% 감소합니다.'},
  ribbon:{name:'바람매듭',slot:'charm',price:60,description:'행동 기력 소모가 2 감소합니다.'},
  seal:{name:'군기의 인장',slot:'charm',price:80,description:'공격의 자세 피해가 6 증가합니다.'},
} as const;
export type GearId=keyof typeof expeditionGear;
export type GearSet={owned:GearId[]; armor?:GearId; charms:GearId[]};

export function equipGear(set:GearSet,id:GearId){
  if(!set.owned.includes(id))return false;
  if(expeditionGear[id].slot==='armor'){
    set.armor=set.armor===id?undefined:id;
  }else if(set.charms.includes(id))set.charms=set.charms.filter(charm=>charm!==id);
  else if(set.charms.length<2)set.charms.push(id);
  else return false;
  return true;
}
