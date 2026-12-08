import {showGrowth} from './cards';
import './style.css';
import {lore,regions,starters,cid,character,chapter,fresh,flag,proof,join,boss,endings,type State} from './story';
import {newLegacy,recordExpedition,recordRecruit,pairKey} from './party';
import {readCheckpoint,writeCheckpoint,validChronicle,validLegacy} from './persistence';
import {buildRoute,enterRoom,clearRoom,roomNames,roomLayouts,relics,expeditionGear,equipGear,type Route,type GearId} from './expedition';
import {companions,type CompanionId} from '../content';
import {combatGrowth,earnGrowth,growthCost,initGrowth,paths,takeGrowth,traitOffers,applyTrait,startingTraits} from './growth';
import {attacks,type AreaId,type EnemyKind} from '../content';
import type {Settings} from '../run';
import type {Encounter} from '../world';
import framing from './framing.json';
import cast from '../../art/story-pixels/manifest.json';
import camp from '../../art/story-pixels/forest-camp.png';
import titleArt from '../assets/TITLE_arkel.png';
import village from '../../art/first-pass/backgrounds/R01-01_everlin_ruins.png';
import woods from '../../art/first-pass/backgrounds/R01-02_forgotten_woods.png';
import den from '../../art/first-pass/backgrounds/R01-04_mist_wolves_den.png';
const sheets=import.meta.glob('../../art/story-pixels/lineups/*.png',{eager:true,import:'default'}) as Record<string,string>;
const slot='btm-chronicle-1';
const legacySlot=slot+'-legacy';
type ChronicleRecord={instance?:string;seed:number;company:string;outcome:string};
function previous():ChronicleRecord[]{try{const v=JSON.parse(localStorage.getItem(slot+'-records')??'[]');return Array.isArray(v)?v:[];}catch{return [];}}
const questBosses:Record<string,string>={C01:'S01',C06:'S02',C21:'S03',C16:'S04',C11:'S05',C13:'S06',C10:'S07',C20:'S08',C25:'S09',C28:'S10',C24:'S11',C30:'S12'};
const esc=(t:string)=>t.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const nameOf=(id:string)=>lore.atlas.bosses.find(b=>b.id===id)?.name??id;
const moduleLabels=[['기억 저장','자발적 해방','지난 기억 반복'],['마력 분배','대체 공급망 가동','왕도 중앙 분배'],['생명 유지','외부 치료소 이전','부담을 설명하고 임시 봉인','기존 장치 유지'],['안개 제어','오염 분리와 정화','위험 구역 봉인']];
const moduleCodes=[['free','loop'],['renew','central'],['transfer','seal','keep'],['clean','seal']];
const roads=['붉은 천막의 피난민','붉은 리본이 걸린 덤불','불이 켜진 진료소','교역소 용병의 계약','약초를 말리는 치료소','핏자국이 남은 늑대 굴'];
const routeNames=['왕국의 재건','철의 질서와 시민의 자유','자연의 회복','연구와 진실','신앙과 영혼의 해방','죽음 너머의 존재','국경 너머의 세계','최초의 왕국과 영원의 심장'];
function portrait(id:string){
 const sheet=cast.lineups.find(x=>x.cast.some(c=>c.id===id));if(!sheet)return '';
 const [x,y,w,h,sw,sh]=framing[id as keyof typeof framing];
 const url=sheets['../../art/story-pixels/'+sheet.path];
 return '<div class="chron-person" aria-hidden="true" style="--shape:'+w/h+';background-image:url('+url+');background-size:'+100*sw/w+'% '+100*sh/h+'%;background-position:'+100*x/Math.max(1,sw-w)+'% '+100*y/Math.max(1,sh-h)+'%"></div>';
}
export function campaign(root:HTMLElement,exit:()=>void,settings:Settings){
 let s=readCheckpoint(slot,validChronicle)??fresh();
 const legacy=readCheckpoint(legacySlot,validLegacy)??newLegacy();
 for(const id of [...s.party,...s.departed].filter(id=>Object.hasOwn(companions,id)))recordRecruit(legacy,id);
 if(previous().length)legacy.unlocked=true;
 initGrowth(s);
 let scene='',copy='',art=titleArt,actor='',actions:{label:string;fn:()=>void}[]=[],extra='',page='',who='',selection='',busy=false;
 let storageError=false;
 const save=()=>{try{
   writeCheckpoint(legacySlot,legacy,validLegacy);
   writeCheckpoint(slot,s,validChronicle);
 }catch{storageError=true;}};
 const pair=(a:string,b:string)=>legacy.pairs[pairKey(a,b)]??0;
 const recruitMember=(id:string)=>{
   if(!join(s,id))return false;
   recordRecruit(legacy,id);
   return true;
 };

 const route=()=>s.routes?.[s.region];
 const has=(k:string)=>s.flags.includes(k);
 const go=(node:string)=>{s.node=node;page='';
 if(node==='fallen'||node==='end'){
   recordExpedition(legacy,(s.instance??s.seed)+'/result',[...s.party,...s.departed],s.partyProgress?.links??0,
     1+Math.floor(s.proof.length/3)+(node==='end'?3:0));
   try{const records=previous().filter(r=>(r.instance??String(r.seed))!==(s.instance??String(s.seed)));records.unshift({instance:s.instance,seed:s.seed,company:s.company,outcome:node==='fallen'?'꺼진 불씨':lore.endings[s.ending-1].name});localStorage.setItem(slot+'-records',JSON.stringify(records.slice(0,100)));}catch{storageError=true;}}
 save();render();};
 const choose=(label:string,fn:()=>void)=>actions.push({label,fn});
 const step=(label:string,node:string,effect?:()=>void)=>choose(label,()=>{effect?.();go(node);});
 const book=(p:string)=>{page=p;render();};
 const find=(id:string)=>lore.atlas.locations.find(x=>x.id===id)!;
 const fight=(label:string,area:AreaId,opponents:EnemyKind[],win:()=>void,details:Partial<Encounter>={})=>choose(label,async()=>{
 if(busy)return;busy=true;save();
 const source=['battle',s.node,s.node==='site'?s.site:'',s.node==='pact'?s.region:'',page==='survey'?selection:'',s.node==='route'?route()?.entered:'',label].join('/');
 try{const battle=await import('./battle');
 const encountered=[...s.party];
 const linksBefore=s.partyProgress?.links??0;
 battle.fight(root,s,area,{opponents,title:label,...details,rewardKey:opponents.length?source:undefined,persist:save,party:{bond:0,links:0,rescues:0,ward:0,pair}},settings,(won,fallen)=>{
 busy=false;for(const id of fallen){s.party=s.party.filter(x=>x!==id);s.departed.push(id);flag(s,'wounded'+id);}
 if(!won){s.losses++;s.fallAt=s.node;go('fallen');return;}
 if(opponents.length){
   earnGrowth(s,source,25);
   if(encountered.length)recordExpedition(legacy,(s.instance??s.seed)+'/'+source,encountered,(s.partyProgress?.links??0)-linksBefore);
 }
 save();
 win();
 });}catch{busy=false;page='error';render();}
 });
 const fieldAreas:Record<string,AreaId>={hub:'trade',morning:'village',bell:'village',trail:'forest',roads:'trade',region:'forest',site:'forest',capital:'fort',mirror:'sanctuary'};
 async function roam(area:AreaId,key:string,options:typeof actions){
 if(busy)return;busy=true;save();
 try{
 const {fight:enter}=await import('./battle');
 const places=[[690,385],[430,300],[820,488],[309,450],[1020,345],[550,510],[930,235],[240,265],[1100,505],[780,225],[400,550],[580,222],[1150,270],[200,520],[800,605],[200,385],[1030,600],[480,625]];
 const markers=options.map((o,i)=>{const stable=s.node==='trail'?roads.indexOf(o.label):-1;const [x,y]=places[s.node==='trail'?(stable>=0?stable:6):i%places.length];return {x,y,id:'field-'+i,type:/이야기|천막|진료소|엘렌/.test(o.label)?'person':/야영|모닥불/.test(o.label)?'camp':'exit',label:o.label};});
 const prior=s.fieldPosition;
 enter(root,s,area,{title:scene,opponents:[],markers,start:prior?.key===key?prior:undefined,checkpoint:(x,y)=>{s.fieldPosition={key,x,y};save();}},settings,(_won,_fallen,id)=>{
 busy=false;if(id==='home'){exit();return;}
 const index=markers.findIndex(m=>m.id===id);
 if(index>=0){s.fieldPosition={key,x:markers[index].x,y:markers[index].y};save();options[index].fn();}
 });
 }catch{busy=false;book('error');}
 }
 function offer(ids:string[],next:string){
 for(const id of ids.filter(id=>!s.party.includes(id)&&!s.departed.includes(id)))choose(character(id).name+'의 이야기를 듣는다',()=>{who=id;selection=next;book('recruit');});
 }
 function panel(title:string,text:string,picture=titleArt,person=''){scene=title;copy=text;art=picture;actor=person;}
 function recover(amount:number){
   s.hp=Math.min(200,s.hp+amount);
   for(const id of s.party as CompanionId[]){
     const member=s.partyProgress?.members[id];
     if(member){
       const maxHp=companions[id].hp+3*(initGrowth(s).rewards.length+Number(Boolean(initGrowth(s).path)));
       member.hp=Math.min(maxHp,member.hp+Math.ceil(maxHp*amount/200));
     }
   }
 }
 function rest(){recover(60);s.gold-=12;save();render();}
 const contributionReport=()=>{
   const party=s.partyProgress;
   const totals='<p>전투 '+Math.round(party?.seconds??0)+'초 · 처치 '+(party?.kills??0)+' · 연계 '+(party?.links??0)+' · 구조 '+(party?.rescues??0)+'</p>';
   const crew=Object.entries(party?.contributions??{}).map(([id,entry])=>{
     const name=id==='P00'?'변경 기사':character(id).name;
     return '<p>'+esc(name)+' · 피해 '+Math.round(entry.damage)+' · 치유 '+Math.round(entry.healing)+' · 보호 '+Math.round(entry.protection)+'</p>';
   }).join('');
   return totals+crew;
 };
 function resolveRoom(current:Route,id:string,callback?:()=>void){
   if(!clearRoom(current,id))return;
   callback?.();
   save();render();
 }
 function render(){
 if(!['fallen','end','hub'].includes(s.node)&&showGrowth(root,s,()=>{save();render();},art))return;
 actions=[];extra='';const n=s.node,r=regions[s.region],ch=chapter(s);
 if(page==='error'){panel('전장을 열 수 없습니다','게임 파일을 다시 불러온 뒤 전투를 이어갈 수 있습니다.');choose('원정으로',()=>book(''));}
 else if(page==='recruit'){
 const c=character(who);panel(c.name,c.meet,woods,who);
 if(!has('aided'+who)){
 const task=character(who).quests[0];
 fight(task.name+' · 현장을 조사한다',fieldAreas[selection]??'forest',[],()=>{flag(s,'aided'+who);earnGrowth(s,'quest/'+who,24);save();book('recruit');},{objective:task.name});
 }else if(s.party.length<5)step('동행을 제안한다',selection,()=>recruitMember(who));
 else {
   copy+='\n\n동행 정원은 다섯 명입니다.';
   for(const id of s.party)step(character(id).name+'와 동행을 교대한다',selection,()=>{
     s.party=s.party.filter(member=>member!==id);s.departed.push(id);recruitMember(who);
   });
   step(c.name+'에게 교역소에서 기다려 달라고 부탁한다',selection,()=>recordRecruit(legacy,who));
 }
 choose('돌아간다',()=>book(''));
 }else if(page==='journal'){
 panel('원정 기록',s.company+' · 확보한 증거 '+s.proof.length+' / 12');
 const routes=[has('crown'),has('iron')||has('council')||has('dissolve'),has('roots'),has('clinic'),has('souls'),has('rights'),has('trade'),s.proof.includes(11)];
 extra='<h3>원정의 발자취</h3><p>'+esc(routeNames.filter((_,i)=>routes[i]).join(' · ')||'에버린의 생존자를 찾고 있다.')+'</p><h3>확보한 기록</h3>'+s.proof.map(i=>'<p>'+esc(lore.evidence[i-1])+'</p>').join('')+'<h3>동행과 이별</h3><p>'+esc([...s.party.map(id=>character(id).name),...s.departed.map(id=>character(id).name+(has('dead'+id)?' †':has('wounded'+id)?' · 부상':' · 이별'))].join(' / ')||'홀로 걷는 중')+'</p>';
 const growth=initGrowth(s);
 extra+='<h3>전투 기술</h3><p>'+(growth.path?paths[growth.path].name:'전문화 전')+' · 성장 '+growth.xp+' / '+growthCost(growth)+'</p><p>검격 · 방어 · 회피'+combatGrowth(s).actions.map(key=>' · '+esc(attacks[key].name)+' '+key.toUpperCase()).join('')+'</p>';
  extra+='<h3>원정 장비</h3><p>'+esc(s.weapon==='blade'?'월은 장검':'낡은 철검')+' · 물약 '+(s.potions??2)+'</p>'+
 (s.relics??[]).map(id=>'<p>'+esc(relics[id]?.name??id)+'</p>').join('');
 extra+='<h3>지난 원정</h3>'+previous().map(r=>'<p>'+esc(r.company)+' · '+esc(r.outcome)+'</p>').join('');
 choose('원정으로',()=>book(''));
 }else if(page==='atlas'){
 panel('에르델 탐사 지도','도착한 권역에서 자유 탐사를 떠날 수 있습니다. 현지 위협을 해결하면 유물을 회수하고 전투 보상을 받습니다.',woods);
 const open=['R01',...(ch>=2||has('witness')?regions.flatMap(r=>r.zones):[]),...(ch>=4||has('witness')?['R08']:[]),...(ch>=6||s.proof.includes(11)?['R09']:[])];
 for(const r of lore.atlas.regions.filter(r=>open.includes(r.id)))choose(r.name,()=>{selection=r.id;book('atlasRegion');});
 choose('원정으로',()=>book(''));
 }else if(page==='atlasRegion'){
 panel(lore.atlas.regions.find(r=>r.id===selection)!.name,'탐사할 목적지를 고릅니다.',woods);
 for(const loc of lore.atlas.locations.filter(l=>l.id.startsWith(selection)))choose(loc.name+(has('survey'+loc.id)?' · 확보':''),()=>{selection=loc.id;book('survey');});
 choose('전체 지도로',()=>book('atlas'));
 }else if(page==='survey'){
 const loc=find(selection),zone=+loc.id.slice(1,3)-1,site=+loc.id.slice(4)-1;
 const pool=lore.atlas.monsters.slice(zone*11,zone*11+11),foe=pool[(site*2+s.seed%11)%11];
 const bosses=lore.atlas.bosses.slice(zone*2,zone*2+2),enemy=bosses[site%2];
 panel(loc.name,loc.text+'\n\n'+foe.name+'　'+foe.text,woods);
 const archetype=(text:string):EnemyKind=>/기사|병사|기병|대장|집행/.test(text)?'knight':/늑대|매|까마귀|거미/.test(text)?'wolf':/정령|뿌리|식물|버섯/.test(text)?'vine':/곰|멧돼지|거인|골렘/.test(text)?'boar':'guard';
 const area=(['village','fort','den','forest','den','trade','sanctuary','fort','sanctuary'] as AreaId[])[zone];
 if(!has('survey'+loc.id))fight(foe.name+'의 흔적을 뒤쫓는다',area,[archetype(foe.name),archetype(pool[(site+3)%11].name)],()=>{flag(s,'survey'+loc.id);save();book('survey');});
 if(has('survey'+loc.id)&&!has('trophy'+enemy.id))fight(enemy.name+' 토벌',area,[archetype(enemy.name),'guard'],()=>{flag(s,'trophy'+enemy.id);s.power++;save();book('survey');},{health:1.7,patterns:['strike','charge','ring']});
 choose('지도로',()=>{selection=loc.id.slice(0,3);book('atlasRegion');});
 }else if(page==='gear'){
 panel('원정 장비','무기 '+(s.weapon==='blade'?'월은 장검':'낡은 철검')+' · 장신구 '+(s.gear?.charms.length??0)+' / 2',camp);
 for(const id of s.gear?.owned??[]){
   const item=expeditionGear[id];
   const worn=s.gear?.armor===id||s.gear?.charms.includes(id);
   choose((worn?'해제 · ':'착용 · ')+item.name+' · '+item.description,()=>{
     if(!s.gear||!equipGear(s.gear,id))return;
     save();render();
   });
 }
 extra=(s.relics??[]).map(id=>'<p>'+esc(relics[id]?.name??id)+' · '+esc(relics[id]?.description??'')+'</p>').join('');
 choose('원정으로',()=>book(''));
 }else if(page==='party'){
 panel('모닥불 곁의 사람들','동료의 이야기는 함께 지나온 장에 따라 열립니다. 다섯 번째 사건을 마치면 개인 결말을 정할 수 있습니다.',camp);
 for(const id of s.party)choose(character(id).name+' · '+(s.awaken[id]??((s.quests[id]??0)+'/5')),()=>{who=id;book('quest');});
 for(const [i,b] of lore.bonds.entries())if(b.names.every(name=>s.party.some(id=>character(id).name===name)))choose(b.names.join(' · '),()=>{selection=String(i);book('bond');});
 choose('돌아간다',()=>book(''));
 }else if(page==='bond'){
 const b=lore.bonds[+selection];panel(b.names.join(' · '),b.text.filter(t=>!t.endsWith(':')).join('\n\n'),camp);
 step(has('bond'+selection)?'모닥불로':'서로의 증언을 기록한다',n,()=>{if(!has('bond'+selection)){s.power++;flag(s,'bond'+selection);}});
 }else if(page==='quest'){
 const c=character(who),i=s.quests[who]??0,q=c.quests[i];panel(c.name+' · '+(q?.name??s.awaken[who]??'갈림길'),q&&i<Math.min(5,ch)?q.text:s.awaken[who]??(i===5?'어떤 삶을 이어갈지 이야기한다.':'다음 장에서 이야기가 이어집니다.'),camp,who);
 if(i===4&&q&&questBosses[who]&&!has('personal'+who)&&ch>=5){
 const adversary=questBosses[who];fight(nameOf(adversary)+'의 방어선을 돌파한다','fort',['knight'],()=>{flag(s,'personal'+who);s.quests[who]++;save();book('quest');},{health:1.6,patterns:['strike','ring','charge']});
 }
 if(q&&i<Math.min(5,ch))choose('함께한 일을 수첩에 남긴다',()=>{s.quests[who]++;save();render();});
 if(i===5&&!s.awaken[who])for(const a of c.awaken)choose(a,()=>{s.awaken[who]=a;s.power++;save();render();});
 choose('앞으로의 길을 따로 걷는다',()=>book('leave'));choose('동료 수첩으로',()=>book('party'));
 }else if(page==='leave'){
 panel('갈림길',character(who).name+'은 이번 원정에서 떠납니다. 작별을 전할까요?',camp,who);
 choose('작별한다',()=>{s.party=s.party.filter(id=>id!==who);s.departed.push(who);save();book('party');});choose('함께 남는다',()=>book('party'));
 }else if(n==='fallen'){
 panel('꺼진 불씨','변경 기사의 발자국이 안개 속에서 끊겼다. 남은 기록은 다음 원정에서 다시 읽을 수 있다.',den);
 extra='<p>최종 장 '+chapter({...s,node:s.fallAt??'morning'})+' · 탐사 '+s.seen.length+'곳 · 통과한 방 '+Object.values(s.routes??{}).reduce((n,r)=>n+r.history.length,0)+'</p>'+
 contributionReport()+'<p>기억의 파편 '+legacy.shards+'개</p>';
 choose('마지막 기록을 읽는다',()=>book('journal'));step('황혼의 교역소로 귀환한다','hub');
 }else if(page==='prepare'){
 panel('원정 준비','기억의 파편 '+legacy.shards+'개 · 해금한 동료 '+Object.keys(legacy.recruits).length+'명',camp);
 const unlocked=Object.keys(legacy.recruits).filter(id=>Object.hasOwn(companions,id));
 extra='<div class="prepare-fields"><label>시드 <input id="route-seed" type="number" min="0" max="4294967295" placeholder="무작위"></label>'+
 '<label>시작 동료 <select id="starting-member"><option value="">홀로 출발</option>'+unlocked.map(id=>'<option value="'+id+'">'+esc(character(id).name)+'</option>').join('')+'</select></label>'+
 (legacy.blueprint?'<label>시작 무기 <select id="starting-weapon"><option value="sword">낡은 철검</option><option value="blade">월은 장검</option></select></label>':'')+'</div>';
 choose('다음 원정으로 출발한다',()=>{
   const startSeed=root.querySelector<HTMLInputElement>('#route-seed')!.value;
   const startCompanion=root.querySelector<HTMLSelectElement>('#starting-member')!.value;
   const startingWeapon=root.querySelector<HTMLSelectElement>('#starting-weapon')?.value??'sword';
   const next=fresh();
   if(startSeed&&Number.isInteger(+startSeed)&&+startSeed>=0&&+startSeed<=4294967295)next.seed=+startSeed;
   next.weapon=startingWeapon==='blade'?'blade':'sword';
   s=next;
   if(legacy.unlocked&&unlocked.includes(startCompanion))recruitMember(startCompanion);
   go('trait');
 });
 choose('거점으로',()=>book(''));
 }else if(page==='legacy'){
 panel('전우의 기록',Object.entries(legacy.recruits).map(([id,bond])=>character(id).name+' · 유대 '+bond).join('\n')||'아직 기록된 동료가 없습니다.',camp);
 choose('거점으로',()=>book(''));
 }else if(n==='hub'){
 panel('황혼의 교역소','교역소의 모닥불에는 돌아온 사람들의 이름이 남아 있다.',camp,'N11');
 choose('작전실 · 다음 원정 준비',()=>book('prepare'));
 choose('모닥불 · 전우의 기록',()=>book('legacy'));
 if(!legacy.blueprint&&legacy.shards>=3)choose('대장간 · 월은 장검 시작 장비 해금 (기억의 파편 3개)',()=>{
   legacy.shards-=3;legacy.blueprint=true;save();book('prepare');
 });
 }else if(n==='trait'){
 panel('시작 특성','이번 원정에서 사용할 시작 특성 하나를 고릅니다.',camp);
 for(const id of traitOffers(s.seed))step(startingTraits[id].name+' · '+startingTraits[id].description,'morning',()=>applyTrait(s,id));
 }else if(n==='morning'){panel('에버린 마을','',village);step('엘렌 · 빈 손수레','ellen');
 }else if(n==='ellen'){
 panel('에버린의 아침','광장에서 아이들이 쇠테를 굴린다. 대장장이가 기사의 방패 끈을 한 칸 조여 준다. 장터 끝에서 엘렌이 빈 손수레를 붙들고 있다.\n\n“해 뜨기 전에 돌아온댔어요. 외곽 초소까지 한번 가 주실래요?”',woods,'N12');fight('엘렌의 부탁을 받고 초소로 간다','trade',[],()=>go('tracks'),{objective:'외곽 초소 · 발자국 조사'});
 }else if(n==='tracks'){
 panel('돌아오는 발자국','수레 자국은 여기서 끝난다. 그 옆에 늑대 발자국이 있다. 마을을 향한 자국만 유난히 깊다. 등 뒤에서 종이 세 번 울린다.',woods,'P00');step('광장으로 달려간다','bell');
 }else if(n==='bell'){
 panel('세 번째 종','광장에는 수레 밑에 깔린 주민이 있다. 외곽에서는 무너지는 목책을 수비병 둘이 붙들고 있다. 안개 속에서 발톱이 돌길을 긁는다.',village);
 for(const [k,label] of [['rescue','광장 주민의 퇴로를 연다'],['guard','외곽 방어선을 지탱한다']])fight(label,'village',['wolf'],()=>{flag(s,k);if(k==='guard')s.power++;else s.gold+=20;proof(s,1);go('letter');});
 }else if(n==='letter'){
 panel('봉쇄 명령서',(has('rescue')?'엘렌이 남긴 쪽지에는 구조한 주민들의 이름이 적혀 있다.':'살아남은 수비병이 방패를 건넨다. 광장의 종은 더 울리지 않는다.')+'\n\n“중앙의 별도 명령이 있기 전까지 구조대를 파견하지 않는다.”\n\n진흙 묻은 왕실 인장이 아직 선명하다.',village,'P00');step('낡은 검과 방패를 챙겨 성문을 나선다','trail');
 }else if(n==='trail'){
 panel('홀로 걷는 길','성문 너머에서 여러 흔적이 갈라진다. 가장 먼저 응답할 사람을 찾아간다.',woods);
 starters.forEach((id,i)=>{if(!s.party.includes(id)&&!s.departed.includes(id))step(roads[i],'meeting',()=>{s.site=id;});});
 step('늑대 발자국을 따라 굴로 간다','den');
 }else if(n==='meeting'){
 const c=character(s.site);panel(c.name,c.meet,woods,c.id);
 const tasks:Record<string,[string,AreaId,EnemyKind[],string]>={C01:['피난민을 덮친 늑대를 막는다','fort',['wolf','wolf'],''],C11:['리본이 걸린 곳의 포위망을 뚫는다','forest',['wolf'],''],C21:['치료소에서 부상자의 들것을 찾는다','village',[],'부서진 수레 아래의 들것'],C19:['짐마차가 지나갈 길을 확보한다','trade',['guard'],''],C09:['습지 가장자리에서 해독초를 채집한다','sanctuary',[],'마른 갈대 아래 해독초'],C13:['올무에 걸린 늑대를 찾아 풀어준다','forest',[],'쓰러진 나무 아래 올무']};
 const [label,area,foes,objective]=tasks[c.id];
 if(!has('aided'+c.id))fight(label,area,foes,()=>{flag(s,'aided'+c.id);if(!foes.length)earnGrowth(s,'quest/'+c.id,24);go('meeting');},{objective,guest:foes.length?c.id as CompanionId:undefined});
 else if(s.party.length<5)step('이 길을 함께 걷는다','trail',()=>{recruitMember(c.id);flag(s,'first-'+c.id);});
 step('변경 길로 돌아간다','trail');
 }else if(n==='den'){
 panel('월식의 늑대','은빛 늑대가 굴 입구를 막는다. 숨을 들이쉴 때마다 목덜미의 결정이 살 속을 파고든다.',den);
 if(!has('research'))step('굴 벽의 정화 기록을 조사한다','den',()=>flag(s,'research'));
 fight('아르갈의 돌진을 막는다','den',['argal'],()=>go('wolf'),{health:.66});
 }else if(n==='wolf'){
 panel('늑대의 숨','아르갈이 무릎을 꺾는다. 목덜미의 결정은 여전히 뛰고 있다.',den);
 for(const [key,label] of [['slain','마지막 일격을 가한다'],['banish','숲 밖으로 몰아낸다'],['purify','결정을 분리하고 상처를 돌본다']])if(key!=='purify'||has('research')||s.party.some(id=>['C09','C13','C21'].includes(id)))step(label,'fire',()=>flag(s,key));
 }else if(n==='fire'){
 panel('첫 번째 모닥불',has('purify')?'아르갈의 울음이 산 너머에서 들린다. 이번에는 짧고 맑다.':'숲이 조용해진다. 기사는 흙 위에 에버린의 지도를 그린다.',camp,s.party[0]??'P00');
 extra='<label>원정대 이름 <input id="company" maxlength="24" value="'+esc(s.company)+'"></label>';
 step('황혼의 교역소로 향한다','roads',()=>{s.company=root.querySelector<HTMLInputElement>('#company')?.value.trim().slice(0,24)||'변경 원정대';s.hp=200;});
 }else if(n==='roads'){
 panel('헬가의 지도','헬가가 숯으로 다섯 길에 동그라미를 친다. “전부 구하겠다면 어디부터 갈지부터 정해. 사람들이 기다리고 있어.”',camp,'N11');
 regions.forEach((r,i)=>step(r.name+(has(r.flag)?' · 협약 체결':''),'region',()=>{s.region=i;}));
 if(regions.some(r=>has(r.flag)))step('증거를 모아 왕도로 간다',has('witness')?'lastfire':'witness');
 }else if(n==='region'){
 panel(r.name,'길을 조사해 증거와 동행자를 찾습니다. 한 곳 이상을 확보하면 지역의 핵심 사건에 개입할 수 있습니다.',woods);
 for(const loc of lore.atlas.locations.filter(l=>r.zones.includes(l.id.slice(0,3))))step(loc.name+(s.seen.includes(loc.id)?' · 탐사 완료':''),'site',()=>{s.site=loc.id;});
 if(!route()?.completed)step('안개 속 분기 경로를 탐사한다','route',()=>{(s.routes??={})[s.region]??=buildRoute(s.seed,s.region);});
 if((route()?.completed||s.seen.some(id=>r.zones.includes(id.slice(0,3))))&&!has(r.flag))step('지역의 위기에 개입한다','pact');
 step('교역소로 돌아간다','roads');
 }else if(n==='route'){
 const current=route()??((s.routes??={})[s.region]=buildRoute(s.seed,s.region));
 const here=current.rooms.find(room=>room.id===current.current)!;
 const entered=current.rooms.find(room=>room.id===current.entered);
 panel(r.name+' · '+(entered?roomNames[entered.kind]:'분기 지도'),
   entered?'현재 위치 '+(entered.depth+1)+'구간':'시드 '+s.seed+' · 통과 '+current.history.length+'구간',woods);
 extra='<div class="route-diagram" aria-label="분기 지도">'+current.rooms.map(room=>{
   const state=room.id===current.entered||room.id===current.current?'지금':current.history.includes(room.id)?'통과':here.links.includes(room.id)?'연결':'';
   return '<div data-state="'+state+'" style="grid-row:'+ (room.depth+1) +';grid-column:'+(room.lane+1)+'">'+roomNames[room.kind]+(state?' · '+state:'')+'</div>';
 }).join('')+'</div>';
 if(current.completed)step('지역의 갈림길로 간다',has(r.flag)?'region':'pact');
 else if(!entered){
   for(const id of here.links){
     const target=current.rooms.find(room=>room.id===id)!;
     choose(['왼쪽','가운데','오른쪽'][target.lane]+' · '+roomNames[target.kind],()=>{
       if(enterRoom(current,id)){
         if(target.kind==='boss'&&s.relics?.includes('ember'))s.hp=Math.min(200,s.hp+25);
         save();render();
       }
     });
   }
   step('권역 탐험으로 돌아간다','region');
 }else{
   const id=entered.id, layout=roomLayouts[entered.layout];
   const finish=()=>resolveRoom(current,id,()=>earnGrowth(s,'room/'+s.region+'/'+id,entered.pack.length?0:18));
   if(entered.pack.length){
     const allies=s.party.length;
     fight(entered.kind==='boss'?'안개 봉쇄선을 돌파한다':roomNames[entered.kind]+' · 적과 맞선다',
       entered.terrain,entered.pack,finish,{...layout,positions:layout.enemies,health:(1+allies*.15)*(entered.kind==='elite'?1.23:1),
         damageScale:1+allies*.03,patterns:entered.kind==='boss'?['strike','charge','ring']:entered.kind==='elite'?['charge','strike']:undefined});
   }else if(entered.kind==='rest'){
     choose('화톳불에서 쉬어 체력을 30% 회복한다',()=>{recover(60);finish();});
     choose('보급을 챙긴다 · 물약 1개',()=>{s.potions=(s.potions??2)+1;finish();});
   }else if(entered.kind==='shop'){
     if(s.gold>=45)choose('회복 물약 구매 · 45 G',()=>{s.gold-=45;s.potions=(s.potions??2)+1;finish();});
     if(s.gold>=100&&s.weapon!=='blade')choose('월은 장검 구매 · 100 G',()=>{s.gold-=100;s.weapon='blade';finish();});
     const gear=s.gear??={owned:[],charms:[]};
     const stock=Object.keys(expeditionGear).filter(id=>!gear.owned.includes(id as GearId)) as GearId[];
     const item=stock[entered.loot%stock.length];
     if(item&&s.gold>=expeditionGear[item].price)choose(expeditionGear[item].name+' 구매 · '+expeditionGear[item].price+' G · '+expeditionGear[item].description,()=>{
       s.gold-=expeditionGear[item].price;
       gear.owned.push(item);
       if(expeditionGear[item].slot==='armor'?!gear.armor:gear.charms.length<2)equipGear(gear,item);
       finish();
     });
     choose('상점을 지나간다',finish);
   }else if(entered.kind==='treasure'){
     const stock=Object.keys(relics).filter(id=>!s.relics?.includes(id));
     const relic=stock[entered.loot%stock.length];
     if(relic)choose(relics[relic].name+' · '+relics[relic].description,()=>{(s.relics??=[]).push(relic);finish();});
     choose('보물함의 골드 40 G를 챙긴다',()=>{s.gold+=40;finish();});
   }else if(entered.kind==='companion'){
     const candidates=r.party.map(cid).filter(id=>!s.party.includes(id)&&!s.departed.includes(id));
     const person=candidates[entered.companion%candidates.length];
     if(person){
       panel(character(person).name,character(person).meet,woods,person);
       const needsHelp=/싸우|갇힌|쓰러|위협/.test(character(person).meet);
       if(needsHelp&&!has('aided'+person)){
         fight('동료를 도와 주변 적을 물리친다',entered.terrain,['wolf','guard'],()=>{
           flag(s,'aided'+person);save();render();
         },{start:layout.start,positions:layout.enemies,guest:person as CompanionId});
       }else if(s.party.length<5)choose('동행을 제안한다',()=>{recruitMember(person);finish();});
       else for(const id of s.party)choose(character(id).name+'에게 교역소로 돌아가 달라고 부탁한다',()=>{
         s.party=s.party.filter(member=>member!==id);s.departed.push(id);recruitMember(person);finish();
       });
       if(!needsHelp||has('aided'+person))choose('교역소에서 기다려 달라고 부탁한다',()=>{recordRecruit(legacy,person);finish();});
     }
     choose('인사를 나누고 길을 떠난다',finish);
   }else{
     panel('버려진 보급 상자','안개 아래 낡은 보급 상자가 있다. 봉인은 뒤틀렸고 상자 옆에 날카로운 철사가 걸려 있다.',woods);
     if(s.hp>15)choose('철사를 끊고 보급을 챙긴다 · 체력 15 소모, 45 G 획득',()=>{s.hp-=15;s.gold+=45;finish();});
     choose('상자를 건드리지 않고 돌아간다',finish);
   }
 }
 }else if(n==='site'){
 const loc=find(s.site),i=lore.atlas.locations.filter(l=>r.zones.includes(l.id.slice(0,3))).findIndex(l=>l.id===loc.id);
 panel(loc.name,loc.text,woods);
 if(!s.seen.includes(loc.id))fight('현장에 진입한다',(['fort','forest','den','trade','sanctuary'] as AreaId[])[s.region],[[ 'guard','knight'],['wolf','vine'],['boar','guard'],['guard','wolf'],['knight','vine']][s.region] as EnemyKind[],()=>{s.seen.push(loc.id);proof(s,r.evidence[i%r.evidence.length]);go('site');});
 else offer([cid(r.party[i%r.party.length])],'site');
 step('권역 지도로','region');
 }else if(n==='pact'){
 panel(r.name+'의 갈림길',r.act+' 위해서는 '+nameOf(r.boss)+'의 경계를 지나야 한다.',woods);
 const resolve=()=>{earnGrowth(s,'pact/'+r.flag,35);flag(s,r.flag);proof(s,...r.evidence);s.hp=Math.min(200,s.hp+40);go('roads');};
 fight(nameOf(r.boss)+'에 맞선다','fort',['knight','guard'],resolve,{patterns:[['strike','charge'],['ring','strike'],['charge','ring'],['ring','charge'],['strike','ring']][s.region] as Encounter['patterns']});
 if(s.party.some(id=>r.party.includes(+id.slice(1))))choose(r.act,resolve);step('더 준비한다','region');
 }else if(n==='witness'){
 panel('죽은 자들이 남긴 진실','기록을 날짜 순서로 펴자 징발과 치료, 마력 부족이 같은 날에 겹친다. 증언을 부탁한 사람들이 장막 밖에 기다리고 있다.',camp);
 step('증인들의 동의를 얻어 명부를 보관한다','capital',()=>flag(s,'witness'));
 }else if(n==='capital'){
 panel('왕도의 봉쇄선','백은 기사단이 빗장을 건다. 안쪽에서 방패를 두드리는 소리에 바깥의 시민들이 같은 박자로 답한다. 누가 성문을 맡을 것인가?',titleArt,'N03');
 offer([2,4,16,17,18].map(cid),'capital');
 for(const [k,t] of [['crown','개혁을 약속받고 왕실과 성문을 연다'],['iron','발테르에게 방위를 맡긴다'],['council','시민 대표와 성문을 지킨다'],['dissolve','왕권 해체와 임시 평의회를 제안한다']])step(t,'lab',()=>{flag(s,k);if(k!=='iron')flag(s,'rescue');if(k==='council')flag(s,'siege');});
 }else if(n==='lab'){
 panel('왕립 지하 연구소','실험대 너머로 노크가 세 번 들린다. 피해자 명부에는 이름 대신 번호가 적혔다. 배전반을 내리면 격리문도 열린다.',den,'N06');
 step('전력을 차단하고 갇힌 사람들을 구한다','archives',()=>{flag(s,'clinic');proof(s,5,6);});
 fight('키메라의 저지선을 돌파한다','fort',['boar','knight'],()=>{proof(s,5,6);flag(s,'burn');go('archives');},{patterns:['charge','ring','strike']});
 }else if(n==='archives'){
 panel('에드문트의 기록실','재상은 명부를 밀어 놓는다. “내일도 병원에는 불이 켜져야 하오.” 창밖에서는 유족들이 이름을 읽어 달라고 한다.',titleArt,'N04');
 step('피해자와 확인한 기록을 공개한다','queen',()=>flag(s,'open'));step('왕도 안정 협정에 서명하고 기록을 봉인한다','queen',()=>flag(s,'hidden'));
 }else if(n==='queen'){
 panel('돌아오지 못한 사람들','식탁에서 같은 찻잔이 세 번 깨진다. 네 번째에 이사벨은 잔을 붙든다. “오늘은 저 문을 열고 싶어요.” 알베리크가 기억 장치에 손을 얹는다.',titleArt,'N02');
 for(const [k,label] of [['rights','이사벨이 직접 문을 열도록 연결을 분리한다'],['bound','왕과의 연결을 그대로 둔다'],['fusion','심연 연구자에게 기억 결합을 맡긴다']])step(label,'mirror',()=>{proof(s,7,10);earnGrowth(s,'quest/queen',35);flag(s,k);});
 }else if(n==='mirror'){
 panel('거울의 회랑','원정대가 멈추자 거울 속 일행이 한 걸음 더 걷는다. '+(s.party.length?character(s.party[0]).name+'의 그림자가 먼저 검을 든다.':'기사의 그림자가 혼자 검을 든다.'),den);
 offer([10,24,30].map(cid),'mirror');fight('거울 속 원정대와 맞선다','sanctuary',['knight',...s.party.slice(0,2).map(()=>'guard' as const)],()=>{proof(s,11,12);go('contract');});
 }else if(n==='contract'){
 panel('최초의 계약','돌벽에서 육백 년 동안 지워졌던 이름이 드러난다. 에델하르트가 묻는다. “심장이 멎으면 그 위에 사는 사람들은 어떻게 할 텐가?”',den,'N09');
 step('첫 희생자들의 이름을 새기고 계약 변경을 요구한다','lastfire',()=>flag(s,'covenant'));step('네 기능의 회로를 나누어 새 설계를 준비한다','lastfire',()=>flag(s,'design'));
 }else if(n==='lastfire'){
 const lines:Record<string,string>={C01:'이제는 우리가 그 이후의 일을 결정해야 하는군.',C11:'그저 내일도 소중한 사람이 살아 있었으면 좋겠어.',C30:'내일이라는 것은 아직 기억이 없는 시간이지? 그렇다면 나는 내일을 보고 싶어.',C26:'적어도 여기까지 함께 걸었다는 사실은 사라지지 않을 거야.'};
 panel('마지막 모닥불','“처음에는 내 마을에 무슨 일이 있었는지만 알고 싶었다.”'+s.party.filter(id=>lines[id]).map(id=>'\n\n'+character(id).name+'　“'+lines[id]+'”').join('')+'\n\n'+(has('trade')||has('roots')?'대체 마력 공급망이 준비됐다.':'대체 공급망을 준비하려면 숲이나 해안으로 돌아갈 수 있다.'),camp);
 if(has('souls')&&!has('secular'))step('성역과 독립 치료 협약을 맺는다','lastfire',()=>flag(s,'secular'));
 step('헬가의 지도로 돌아간다','roads');step('영원의 심장으로 내려간다','heart',()=>{s.boss=boss(s);s.hp=200;});
 }else if(n==='heart'){
 const id=s.boss;panel(nameOf(id),'심장실 문이 열린다. '+({F01:'왕이 왕비의 기억에 이어진 관을 움켜쥔다.',F02:'섭정이 군기를 세우고 병사들에게 봉쇄를 명한다.',F03:'하나의 몸에서 여러 사람이 다른 이름을 외친다.',F04:'최초의 왕이 여전히 유효한 계약을 펼친다.',F05:'사라진 사람들의 목소리가 뒤엉켜 밀려온다.',F06:'장치가 마지막 명령을 반복한다. “에르델을 유지하라.”'}[id]??''),den,({F01:'N01',F02:'N03',F03:'N08',F04:'N09'} as Record<string,string>)[id]);
 const patterns:Encounter['patterns'][]=[['strike','ring'],['strike','charge','strike'],['ring','howl'],['charge','ring','strike'],['howl','ring','charge'],['ring','charge','ring','strike']];
 fight(nameOf(id)+'의 방어를 무너뜨린다','fort',['knight'],()=>go('modules'),{patterns:patterns[+id.slice(1)-1],health:1.45,final:id,tint:[0xb1a079,0x939eac,0x986f99,0xb6ad8a,0x696979,0x7ab9bf][+id.slice(1)-1]});
 if((id==='F02'&&s.proof.includes(3))||(id==='F01'&&s.party.includes('C02'))||(id==='F04'&&s.party.includes('C24'))||(id==='F03'&&s.party.includes('C30')))step('증언을 전하고 강제 연결을 해제한다','modules',()=>flag(s,'accord'));
 }else if(n==='modules'){
 const i=s.modules.length;panel(moduleLabels[i][0],'설계도 위에서 '+['보라색 기억 회로가 한 사람씩 서로 다른 박자로 뛴다.','금빛 배전선이 왕도와 변경으로 갈라진다.','청록색 관을 따라 환자들의 호흡이 들린다.','청백색 빛이 안개의 흐름을 비춘다.'][i],den);
 moduleCodes[i].forEach((k,j)=>{if(k==='renew'&&!has('trade')&&!has('roots')||k==='transfer'&&!has('clinic')&&!has('souls'))return;step(moduleLabels[i][j+1],i===3?'future':'modules',()=>s.modules.push(k));});
 }else if(n==='future'){
 panel('심장 이후의 세계','심장이 새 박자로 뛰기 시작한다. 이번 원정이 연 미래 가운데 무엇을 첫 기록으로 남길까?',titleArt);
 for(const e of endings(s))step(lore.endings[e-1].name,'end',()=>{s.ending=e;});
 }else if(n==='end'){
 const e=lore.endings[s.ending-1];panel(e.name,e.text+'\n\n'+e.last,titleArt);
 extra='<h3>'+esc(s.company)+'의 후일담</h3><p>'+esc(has('rescue')?'구조된 주민들이 에버린 광장을 다시 연다.':'외곽 수비병들이 에버린의 무너진 목책을 세운다.')+'</p><p>'+esc(has('purify')?'숲의 초소에서 은빛 늑대를 다시 보았다는 소식이 왔다.':has('banish')?'숲 경계에 결정이 박힌 발자국이 다시 나타났다.':'늑대 굴의 입구는 이끼에 덮였다.')+'</p>'+regions.filter(r=>has(r.flag)).map(r=>'<p>'+esc(r.name)+' · '+esc(r.act)+'</p>').join('')+s.modules.map((k,i)=>'<p>'+moduleLabels[i][0]+' · '+moduleLabels[i][moduleCodes[i].indexOf(k)+1]+'</p>').join('')+
 [...s.party,...s.departed].map(id=>'<p>'+character(id).name+' · '+esc(has('dead'+id)?'유품이 원정대에 돌아왔다.':has('wounded'+id)?'부상을 입고 교역소로 먼저 돌아갔다.':s.departed.includes(id)?'갈림길에서 자신의 길을 택했다.':s.awaken[id]??'살아서 다음 길을 맞았다.')+'</p>').join('');
 extra+=contributionReport();
 step('황혼의 교역소로 귀환한다','hub');
 }
 if(!page&&['fire','roads','region','capital','mirror','lastfire'].includes(n)){
 choose('모닥불 · 동료 수첩',()=>book('party'));if(s.gear?.owned.length||s.relics?.length)choose('원정 장비 확인',()=>book('gear'));choose('에르델 자유 탐사',()=>book('atlas'));
 if(s.hp<200&&s.gold>=12)choose('야영 치료 · 12 G',rest);
 if(s.gold>=50)step('야영지에서 검을 벼린다 · 50 G',n,()=>{s.gold-=50;s.power++;});
 }
 if(!page&&fieldAreas[n]){
 const area=(n==='region'||n==='site')?(['fort','forest','den','trade','sanctuary'] as AreaId[])[s.region]:fieldAreas[n];
 void roam(area,[n,n==='region'||n==='site'?s.region:'',n==='site'?s.site:''].join('-'),actions.slice());return;
 }
 const speaker=cast.lineups.flatMap(sheet=>sheet.cast).find(person=>person.id===actor)?.name;
 const buttons=actions.map((a,i)=>'<button data-choice="'+i+'">'+esc(a.label)+'<span>›</span></button>').join('');
 root.innerHTML='<main class="chron '+(speaker?'conversation':'chron-reader')+'"><div class="chron-scenery" style="background-image:url('+art+')"></div><header><button data-home>‹ 타이틀</button><span>'+esc(s.company)+'</span><button data-journal>원정 기록</button></header><section class="chron-layout"><div class="chron-figure">'+portrait(actor)+'</div><article>'+(speaker?'<div class="speaker-seal">'+esc(speaker)+'</div>':'')+'<small>'+(ch?'제'+ch+'장':'프롤로그')+'　·　'+lore.chapters[ch]+'</small><h1'+(speaker===scene?' class="sr-only"':'')+'>'+esc(scene)+'</h1><p class="chron-copy">'+esc(copy)+'</p>'+extra+'<nav>'+buttons+'</nav><footer>체력 '+s.hp+' / 200　·　'+s.gold+' G　·　동행 '+s.party.length+' / 5'+(storageError?'　·　저장 공간 사용 불가':'')+'</footer></article></section></main>';
 root.querySelectorAll<HTMLElement>('[data-choice]').forEach((b,i)=>b.onclick=actions[i].fn);
 root.querySelector<HTMLElement>('[data-home]')!.onclick=()=>{save();exit();};root.querySelector<HTMLElement>('[data-journal]')!.onclick=()=>book('journal');
 }
 render();
}
