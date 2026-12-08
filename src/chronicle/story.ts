import lore from './lore.json' with {type:'json'};
export {lore};
export const starters=['C01','C11','C21','C19','C09','C13'];
export const regions=[
 {name:'서부와 북부',zones:['R02','R03'],party:[3,5,15,19,29],evidence:[2,3],flag:'truce',act:'폐광 지도를 공개하고 휴전을 중재한다',boss:'B04'},
 {name:'동부 정령림',zones:['R04'],party:[11,12,13,9],evidence:[4],flag:'roots',act:'추출관을 닫고 리아에게 분리 의사를 묻는다',boss:'B08'},
 {name:'남서부 광산',zones:['R05'],party:[6,7,8,20,27],evidence:[5,6],flag:'clinic',act:'갱도 승강기를 복구해 환자를 지상으로 옮긴다',boss:'B09'},
 {name:'침몰 해안',zones:['R06'],party:[14,28,26],evidence:[9],flag:'trade',act:'항구 주민들과 관문을 열고 마력 교역을 약속한다',boss:'B12'},
 {name:'동부 성역',zones:['R07'],party:[21,22,23,25],evidence:[8],flag:'souls',act:'감옥을 열고 성녀들의 증언을 남긴다',boss:'B14'}
];
export const cid=(n:number)=>'C'+String(n).padStart(2,'0');
export const character=(id:string)=>lore.chars.find(c=>c.id===id)!;
export type State={version:1;fieldPosition?:{key:string;x:number;y:number};node:string;seed:number;hp:number;gold:number;power:number;party:string[];departed:string[];seen:string[];proof:number[];flags:string[];modules:string[];quests:Record<string,number>;awaken:Record<string,string>;region:number;site:string;boss:string;ending:number;company:string;losses:number};
export function fresh():State{return {version:1,node:'morning',seed:crypto.getRandomValues(new Uint32Array(1))[0],hp:200,gold:25,power:0,party:[],departed:[],seen:[],proof:[],flags:[],modules:[],quests:{},awaken:{},region:0,site:'',boss:'',ending:0,company:'변경 원정대',losses:0};}
export const chapters=[['morning','tracks','bell','letter'],['trail','meeting','den','wolf','fire'],['roads','region','site','pact'],['witness'],['capital','lab','archives'],['queen'],['mirror','contract'],['lastfire'],['heart','modules','future','end']];
export const chapter=(s:State)=>Math.max(0,chapters.findIndex(a=>a.includes(s.node)));
export function flag(s:State,key:string){if(!s.flags.includes(key))s.flags.push(key);}
export function proof(s:State,...ids:number[]){s.proof=[...new Set([...s.proof,...ids])];}
export function join(s:State,id:string){if(s.party.length>=5||s.party.includes(id)||s.departed.includes(id))return false;s.party.push(id);s.quests[id]=0;return true;}
export function boss(s:State){const has=(k:string)=>s.flags.includes(k);
 if(has('bound'))return 'F01';if(has('siege')&&!has('iron'))return 'F02';if(has('fusion'))return 'F03';if(has('covenant'))return 'F04';if(has('burn')&&has('banish'))return 'F05';return 'F06';}
export function endings(s:State){
 const h=(k:string)=>s.flags.includes(k),[memory,energy,life,mist]=s.modules;
 const safe=mist==='clean', independent=life==='transfer', open=h('open'),free=memory==='free', supply=energy==='renew';
 const conditions=[h('crown')&&open&&h('rescue')&&safe,h('dissolve')&&open,h('iron'),h('council')&&open&&h('rescue'),h('roots')&&supply,h('souls')&&independent&&free&&!h('secular'),h('secular')&&independent,h('rights')&&life!=='seal'&&free,h('rights')&&independent&&free,free&&s.proof.includes(11),memory==='loop',h('trade')&&supply,!open&&safe,life==='seal'||mist==='seal',s.party.length===0&&s.departed.length>0,open&&free&&supply&&independent&&safe&&h('rights')];
 return conditions.flatMap((yes,i)=>yes?[i+1]:[]);
}

export function learnedTechniques(state: State): ('q' | 'e' | 'f' | 'r')[] {
  const learned: ('q' | 'e' | 'f' | 'r')[] = [];
  if (state.flags.some(flag => ['slain', 'banish', 'purify'].includes(flag))) learned.push('q');
  if (regions.some(region => state.flags.includes(region.flag))) learned.push('e');
  if (state.flags.includes('design') || state.flags.includes('covenant')) learned.push('f');
  if (state.boss) learned.push('r');
  return learned;
}
