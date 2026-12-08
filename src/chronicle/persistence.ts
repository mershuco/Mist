import {companions} from '../content.ts';
import {chapters,type State} from './story.ts';
import {roomLayouts,roomNames,type Route} from './expedition.ts';
import type {Legacy} from './party.ts';
import {startingTraits} from './growth.ts';

const nodes=new Set([...chapters.flat(),'ellen','trait','hub','fallen']);
const obj=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const bounded=(number:unknown,min:number,max:number):number is number=>typeof number==='number'&&Number.isFinite(number)&&number>=min&&number<=max;
const strings=(value:unknown):value is string[]=>Array.isArray(value)&&value.every(item=>typeof item==='string');
const allyIds=(value:unknown):value is string[]=>strings(value)&&value.every(id=>Object.hasOwn(companions,id))&&new Set(value).size===value.length;

export function validRoute(value:unknown):value is Route {
  if(!obj(value)||!Number.isInteger(value.region)||!bounded(value.region,0,4)||!Array.isArray(value.rooms)||
      typeof value.current!=='string'||!strings(value.history)||typeof value.completed!=='boolean')return false;
  const rooms=value.rooms;
  if(rooms.length<6||rooms.length>20||rooms.some(room=>!obj(room)||typeof room.id!=='string'||
      !strings(room.links)||typeof room.kind!=='string'||!Object.hasOwn(roomNames,room.kind)||
      !Number.isInteger(room.layout)||!bounded(room.layout,0,roomLayouts.length-1)||!strings(room.pack)||
      !room.pack.every(kind=>['guard','wolf','knight','boar','vine'].includes(kind))))return false;
  const ids=new Set(rooms.map(room=>room.id));
  return ids.size===rooms.length&&ids.has(value.current)&&value.history.every(id=>ids.has(id))&&
    rooms.every(room=>room.links.every((id:string)=>ids.has(id)))&&
    (value.entered===undefined||(typeof value.entered==='string'&&ids.has(value.entered)));
}

export function validChronicle(value:unknown):value is State {
  if(!obj(value)||value.version!==1||typeof value.node!=='string'||!nodes.has(value.node)||
      !Number.isInteger(value.seed)||!bounded(value.seed,0,4294967295)||!bounded(value.hp,0,200)||
      !bounded(value.gold,0,Number.MAX_SAFE_INTEGER)||!bounded(value.power,0,Number.MAX_SAFE_INTEGER)||
      !allyIds(value.party)||value.party.length>5||!allyIds(value.departed)||!strings(value.seen)||
      !strings(value.flags)||!strings(value.modules)||!obj(value.quests)||!obj(value.awaken)||
      !Array.isArray(value.proof)||value.proof.some(id=>!Number.isInteger(id)||!bounded(id,1,12))||
      !Number.isInteger(value.region)||!bounded(value.region,0,4)||typeof value.site!=='string'||
      typeof value.boss!=='string'||typeof value.company!=='string'||!bounded(value.ending,0,16)||
      !bounded(value.losses,0,Number.MAX_SAFE_INTEGER))return false;
  if(value.node==='end'&&!bounded(value.ending,1,16))return false;
  if(value.node==='modules'&&value.modules.length>=4)return false;
  if(value.trait!==undefined&&(typeof value.trait!=='string'||!Object.hasOwn(startingTraits,value.trait)))return false;
  if(value.growth!==undefined&&(!obj(value.growth)||!bounded(value.growth.xp,0,Number.MAX_SAFE_INTEGER)||
    !strings(value.growth.rewards)||!strings(value.growth.earned)||
    (value.growth.path!==undefined&&!['blade','guard','flame'].includes(String(value.growth.path)))))return false;
  if(value.routes!==undefined&&(!obj(value.routes)||!Object.values(value.routes).every(validRoute)))return false;
  if(value.partyProgress!==undefined&&(!obj(value.partyProgress)||!obj(value.partyProgress.members)||
    !bounded(value.partyProgress.bond,0,100)||!bounded(value.partyProgress.links,0,Number.MAX_SAFE_INTEGER)||
    !bounded(value.partyProgress.rescues,0,Number.MAX_SAFE_INTEGER)))return false;
  return value.potions===undefined||bounded(value.potions,0,Number.MAX_SAFE_INTEGER);
}

export function validLegacy(value:unknown):value is Legacy {
  return obj(value)&&value.version===1&&bounded(value.shards,0,Number.MAX_SAFE_INTEGER)&&
    typeof value.unlocked==='boolean'&&strings(value.events)&&obj(value.recruits)&&obj(value.pairs)&&
    Object.entries(value.recruits).every(([id,bond])=>Object.hasOwn(companions,id)&&bounded(bond,0,100))&&
    Object.values(value.pairs).every(bond=>bounded(bond,0,100));
}

export function readCheckpoint<T>(key:string,validate:(data:unknown)=>data is T):T|undefined {
  try{
    for(const slot of [key,key+'-backup']){
      try{
        const raw=localStorage.getItem(slot);
        const value:unknown=raw===null?null:JSON.parse(raw);
        if(validate(value))return value;
      }catch{}
    }
  }catch{}
}

export function writeCheckpoint<T>(key:string,data:T,validate:(value:unknown)=>value is T) {
  const before=localStorage.getItem(key);
  const next=JSON.stringify(data);
  if(before===next)return;
  if(before!==null){
    let previous: unknown;
    try{previous=JSON.parse(before);}catch{}
    if(validate(previous))localStorage.setItem(key+'-backup',before);
  }
  localStorage.setItem(key,next);
}
