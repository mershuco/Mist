import type {CompanionId, Tactic} from '../content.ts';

export type PartyProgress = {
  members: Partial<Record<CompanionId,{hp:number; charge:number; rescues:number}>>;
  region?: string;
  tactic: Tactic;
  bond: number;
  links: number;
  rescues: number;
  seconds?:number;
  kills?:number;
  contributions?:Record<string,{damage:number;healing:number;protection:number}>;
};
export const newParty = (): PartyProgress => ({members:{},tactic:'balanced',bond:0,links:0,rescues:0});

export type Legacy = {
  version: 1;
  shards: number;
  recruits: Record<string,number>;
  pairs: Record<string,number>;
  events: string[];
  unlocked: boolean;
  blueprint?:boolean;
};
export const newLegacy = (): Legacy => ({version:1,shards:0,recruits:{},pairs:{},events:[],unlocked:false});
export const pairKey = (a:string,b:string) => [a,b].sort().join('+');

export function recordRecruit(profile:Legacy,id:string) {
  profile.recruits[id] = Math.max(20,profile.recruits[id]??0);
}

export function recordExpedition(profile:Legacy,key:string,party:string[],links:number,shards?:number) {
  if(profile.events.includes(key))return false;
  profile.events.push(key);
  if(shards!==undefined){
    profile.shards+=shards;
    profile.unlocked=true;
  }
  party.forEach((id,index)=>{
    recordRecruit(profile,id);
    profile.recruits[id]=Math.min(100,profile.recruits[id]+(shards===undefined?2:5));
    for(const partner of party.slice(index+1)){
      const key=pairKey(id,partner);
      profile.pairs[key]=Math.min(100,(profile.pairs[key]??0)+2+Math.min(3,links));
    }
  });
  return true;
}
