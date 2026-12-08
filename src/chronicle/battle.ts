import {drawPortrait} from '../art';
import {makeGame,type Encounter,type PartyCombat} from '../world';
import {GameInput,bindJoystick,spaceKeys} from '../input';
import {createRun,recruit,type Settings,consume} from '../run';
import {companions,tactics,type Tactic,type AreaId,type CompanionId,type Action} from '../content';
import {combatGrowth,earnGrowth,growthCost,growthLevel,growthOffers,initGrowth} from './growth';
import type {State} from './story';
import {showGrowth} from './cards';
import {newParty} from './party';

const actionButtons = [
 ['attack','검격','J','⚔'], ['guard','방어','K','⛨'], ['dodge','회피','␣','»'],
 ['q','초승달','Q','☾'], ['e','방패 강타','E','◈'], ['f','화톳불','F','✧'],
 ['r','새벽의 맹세','R','✦'], ['potion','물약','Z','✚'], ['interact','조사','G','◇']
] as const;

export function fight(root:HTMLElement,s:State,area:AreaId,encounter:Encounter,settings:Settings,finish:(won:boolean,fallen:string[],point?:string)=>void){
 const progress=s.partyProgress??=newParty();
 const region=s.node==='route'?('region/'+s.region):s.node==='trail'||s.node==='meeting'||s.node==='den'||s.node==='bell'?'R01':s.node==='site'||s.node==='region'||s.node==='pact'?'region/'+s.region:area;
 const party:PartyCombat={bond:progress.bond,links:0,rescues:0,ward:s.relics?.includes('order')?.18:0,pair:encounter.party?.pair??(()=>0),
   heroWard:s.gear?.armor==='mail'?.18:s.gear?.armor==='coat'?.12:0,
   linkBoost:s.relics?.includes('crystal')?1.25:1,
   chargeBoost:s.relics?.includes('crown')?1.2:1,
   overflow:s.relics?.includes('chalice')
 };
 const contributions:NonNullable<typeof progress.contributions>={};
 party.credit=(id,kind,amount)=>{
   const entry=contributions[id]??={damage:0,healing:0,protection:0};
   entry[kind]+=amount;
 };
 const run=createRun('변경의 기사','#73899b',s.seed+s.seen.length*293+s.losses);
 run.area=area;run.x=encounter.start?.x??545;run.y=encounter.start?.y??385;run.player.hp=s.hp;run.upgrade=s.power;run.tactic=progress.tactic;
 run.weapon=s.weapon??'sword';run.bag.potion=s.potions??2;
 for(const id of s.party)recruit(run,id as CompanionId);
 const growth=initGrowth(s);
 for(const member of run.allies){
   const known=progress.members[member.id],base=companions[member.id].hp;
   member.maxHp=base+3*growth.rewards.length+(growth.path?3:0);
   member.hp=Math.min(member.maxHp,known?.hp??member.maxHp);
   member.ult=known?.charge??70;
   member.rescues=progress.region===region?known?.rescues??0:0;
 }
 const input=new GameInput(), events=new AbortController(),opts={signal:events.signal};
 const {actions:learned,modifiers}=combatGrowth(s);
 party.ward=Math.min(.45,party.ward+modifiers.ward/100);

 const combat=encounter.opponents.length>0;
 const actions=new Set<string>(['interact',...(combat?['attack','heavy','guard','dodge','potion',...learned]:[])]);
 const equipModifiers=()=>{
   if(s.relics?.includes('scabbard'))modifiers.damage+=new Set(run.allies.map(ally=>companions[ally.id].style)).size*2;
   if(s.gear?.charms.includes('ribbon'))modifiers.stamina+=2;
   if(s.gear?.charms.includes('seal'))modifiers.posture+=6;
 };
 equipModifiers();
 const buttons=actionButtons.filter(([action])=>combat||action==='interact').map(([action,label,key,icon])=>
   `<button type="button"${actions.has(action)?'':' hidden'} data-act="${action}" aria-label="${label} ${key}" title="${label} ${key}"><i aria-hidden="true">${icon}</i><small>${label}</small></button>`
 ).join('');
 root.innerHTML=`<section class="chron-fight">
   <div class="chron-arena"></div>
   <header>
     <canvas class="knight-face" width="48" height="48"></canvas>
     <div class="health-gauge"><b></b><span></span></div>
     <strong></strong><span class="vitals"></span><span class="growth-meter"></span>
     <meter class="enemy-meter" aria-label="적 잔여 체력" min="0" max="100" value="100"></meter>
   </header>
   <aside role="status"></aside>
   <button type="button" class="field-pause" data-act="pause" aria-label="일시정지" title="일시정지 · Esc">Ⅱ</button>
   <footer>
     <div class="joystick chron-stick" role="group" aria-label="이동 조이스틱"><span></span></div>
     <div class="combat-wheel" data-count="${combat?learned.length:'peace'}">${buttons}</div>
   </footer>
   <div class="battle-reward" hidden></div>
 </section>`;
 const partyButtons:HTMLButtonElement[]=[];
 const rallyHud=document.createElement('div');
 rallyHud.className='party-field-controls';
 const orderButton=document.createElement('button');
 orderButton.textContent='파티 명령 T';
 const bondButton=document.createElement('button');
 bondButton.textContent='결속 0 / 100';
 const menu=document.createElement('section');
 menu.className='party-field-menu';
 menu.hidden=true;
 menu.ariaLabel='파티 명령';
 if(s.party.length&&combat){
   rallyHud.append(orderButton,bondButton,menu);
   root.querySelector('.chron-fight')!.append(rallyHud);
 }
 const resetJoystick=bindJoystick(root.querySelector<HTMLElement>('.chron-stick')!,input,events.signal);
 const growthMeter=root.querySelector('.growth-meter')!;
 const updateGrowth=()=>{growthMeter.textContent='Lv. '+growthLevel(growth)+' · 성장 '+growth.xp+' / '+growthCost(growth);};
 updateGrowth();
 root.querySelector('strong')!.textContent=encounter.title;
 drawPortrait(root.querySelector<HTMLCanvasElement>('.knight-face')!.getContext('2d')!,'#73899b');
 const hpFill=root.querySelector<HTMLElement>('.health-gauge b')!,hpLabel=root.querySelector<HTMLElement>('.health-gauge span')!;
 const status=root.querySelector('aside')!,vitals=root.querySelector('.vitals')!;
 status.textContent=encounter.objective?'오른쪽 표식으로 이동한 뒤 G 또는 조사를 누르세요.':'이동 WASD / 방향키 · J 검격 · K 방어 · G 동료 구조';
 const meter=root.querySelector<HTMLMeterElement>('.enemy-meter')!;meter.hidden=!combat;
 const field=encounter.markers;
 let radar:CanvasRenderingContext2D|null=null;
 if(field){const map=document.createElement('canvas');map.width=140;map.height=80;map.className='field-map';map.setAttribute('aria-label','주변 흔적과 현재 위치');root.querySelector('.chron-fight')!.append(map);radar=map.getContext('2d');}
 let lastSave=0;
 let done=false;
 const world=makeGame(root.querySelector('.chron-arena')!,run,input,settings,{
 encounter:{...encounter,modifiers,party},
 experience:(xp,foe)=>{
   if(!encounter.rewardKey)return;
   earnGrowth(s,encounter.rewardKey+'/'+foe,xp);
   encounter.persist?.();
   updateGrowth();
   if(growthOffers(s).length)queueMicrotask(()=>{
     if(!done&&rewardLayer.hidden&&world.scene.encounterHealth())openGrowth();
   });
 },
 sync:()=>{
 if(field&&radar){const ctx=radar;ctx.fillStyle='#201e23';ctx.fillRect(0,0,140,80);
 for(const m of field){ctx.fillStyle=m.type==='person'?'#b5c5c2':'#c49e67';ctx.fillRect(m.x/1320*140-2,m.y/770*80-2,4,4);}
 ctx.fillStyle='#fff3cb';ctx.fillRect(run.x/1320*140-2,run.y/770*80-2,5,5);
 const near=world.scene.getNearby();status.textContent=near?'G · '+near.label:'이동 WASD / 방향키 · 지도에 표시된 흔적에 다가가 조사';
 if(Date.now()-lastSave>1000){encounter.checkpoint?.(run.x,run.y);lastSave=Date.now();}}
 if(combat){
   bondButton.textContent='결속 '+party.bond+' / 100';
   bondButton.disabled=party.bond<100;
   for(const [index,member] of run.allies.entries()){
     const button=partyButtons[index];
     if(!button)continue;
     const name=companions[member.id].name;
     const text=member.state==='dead'?'이탈':member.state==='down'?'구조 '+Math.ceil(member.down/1000)+'초':Math.ceil(member.hp)+' / '+world.scene.memberMax(member)+'　'+Math.floor(member.ult)+'%';
     button.textContent=(index+1)+' '+name+' · '+text;
     button.disabled=member.state!=='active';
   }
   const rescue=world.scene.getRescueProgress();
   if(rescue)status.textContent='동료 구조 중 '+rescue+'%';
 }
 meter.value=world.scene.encounterHealth()??0;hpFill.style.width=100*run.player.hp/run.player.maxHp+'%';hpLabel.textContent=Math.ceil(run.player.hp)+' / '+run.player.maxHp;vitals.textContent=combat?['기력 '+Math.ceil(run.player.stamina),...(learned.length?['마나 '+Math.floor(run.player.mana)]:[]),'물약 '+(run.bag.potion??0)].join('　'):'';},notice:m=>{status.textContent=m;},save:()=>{},interaction:id=>{if(field?.some(m=>m.id===id))complete(true,id);else if(id==='survey')complete(true);},result:r=>complete(r==='slain')});
 function complete(won:boolean,point?:string){
 if(done)return;done=true;events.abort();world.scene.paused=true;
 s.hp=Math.max(1,Math.ceil(run.player.hp));if(won)s.gold+=run.gold-150;
 s.potions=run.bag.potion??0;
 if(combat){
   progress.region=region;
   progress.bond=party.bond;
   progress.links+=party.links;
   progress.rescues+=party.rescues;
   progress.tactic=run.tactic;
   progress.seconds=(progress.seconds??0)+run.elapsed/1000;
   progress.kills=(progress.kills??0)+run.defeated.length;
   const record=progress.contributions??={};
   for(const [id,delta] of Object.entries(contributions)){
     const entry=record[id]??={damage:0,healing:0,protection:0};
     entry.damage+=delta.damage;entry.healing+=delta.healing;entry.protection+=delta.protection;
   }
   for(const member of run.allies){
     progress.members[member.id]={hp:Math.max(1,Math.ceil(member.hp)),charge:member.ult,rescues:member.rescues??0};
   }
 }
 const fallen=run.allies.filter(a=>a.state==='dead'||a.state==='down').map(a=>a.id);
 setTimeout(()=>{world.game.destroy(true);finish(won,fallen,point);},0);
 }
 let attackPointer:number|null=null;
 let guardPointer:number|null=null;
 const resetInput=()=>{resetJoystick();input.reset();attackPointer=null;guardPointer=null;};
 const rewardLayer=root.querySelector<HTMLElement>('.battle-reward')!;
 function openGrowth(){
   if(done)return;
   pause(true);
   rewardLayer.hidden=false;
   s.hp=run.player.hp;
   s.potions=run.bag.potion??0;
   showGrowth(rewardLayer,s,()=>{
     const updated=combatGrowth(s);
     Object.assign(modifiers,updated.modifiers);
     equipModifiers();
     party.ward=Math.min(.45,(s.relics?.includes('order')?.18:0)+modifiers.ward/100);
     learned.splice(0,learned.length,...updated.actions);
     for(const action of learned){
       actions.add(action);
       root.querySelector<HTMLButtonElement>('footer [data-act="'+action+'"]')!.hidden=false;
     }
     run.player.hp=s.hp;
     run.bag.potion=s.potions??0;
     for(const member of run.allies)member.maxHp=companions[member.id].hp+3*(growthLevel(growth)-1);
     updateGrowth();
     encounter.persist?.();
     if(growthOffers(s).length)openGrowth();
     else{rewardLayer.hidden=true;rewardLayer.replaceChildren();pause(false);}
   });
 }
 const pauseButton=root.querySelector<HTMLButtonElement>('.field-pause')!;
 const pause=(paused:boolean)=>{
   world.scene.paused=paused;
   resetInput();
   pauseButton.setAttribute('aria-label',paused?'계속하기':'일시정지');
   pauseButton.textContent=paused?'▶':'Ⅱ';
   status.textContent=paused?'일시정지 · ▶ 또는 Esc로 계속':'';
 };
 const setOrder=(tactic:Tactic)=>{
   world.scene.setTactic(tactic);
   progress.tactic=tactic;
   orderButton.textContent=tactics[tactic]+' · T';
   menu.hidden=true;
   pause(false);
   status.textContent='대형 · '+tactics[tactic];
 };
 const toggleOrders=()=>{
   if(!s.party.length||!combat)return;
   menu.hidden=!menu.hidden;
   pause(!menu.hidden);
 };
 for(const [id,label] of Object.entries(tactics)){
   const button=document.createElement('button');
   button.textContent=label;
   button.onclick=()=>setOrder(id as Tactic);
   menu.append(button);
 }
 orderButton.onclick=toggleOrders;
 bondButton.onclick=()=>{if(!world.scene.paused)world.scene.partyFinish();};
 const act=(action:string)=>{
   if(world.scene.paused||!actions.has(action))return;
   if(action==='interact')world.scene.interact();
   else if(action==='potion')consume(run,'potion');
   else input.pending.push(action as Action);
 };
 pauseButton.onclick=()=>pause(!world.scene.paused);
 if(field){
   const home=document.createElement('button');
   home.className='field-home';
   home.textContent='타이틀';
   home.onclick=()=>{encounter.checkpoint?.(run.x,run.y);complete(true,'home');};
   root.querySelector('.chron-fight')!.append(home);
 }
 function bindCombatPointer(element:HTMLElement,button?:'attack'|'guard'){
   element.addEventListener('pointerdown',event=>{
     if(!combat||world.scene.paused||event.button===1)return;
     const action=button??(event.button===2?'guard':'attack');
     if(action==='attack'&&attackPointer===null&&!input.keys.has('KeyJ')){
       attackPointer=event.pointerId;
       input.press=performance.now();
     }else if(action==='guard'&&guardPointer===null){
       guardPointer=event.pointerId;
       input.guard=true;
     }else return;
     event.preventDefault();
     input.aim=button?null:world.scene.screenAim(event.clientX,event.clientY);
     element.setPointerCapture(event.pointerId);
   },opts);
   function release(event:PointerEvent){
     if(attackPointer===event.pointerId){
       attackPointer=null;
       if(event.type==='pointerup')input.release();
       else input.press=null;
     }
     if(guardPointer===event.pointerId){
       guardPointer=null;
       input.guard=input.keys.has('KeyK');
     }
   }
   element.addEventListener('pointerup',release,opts);
   element.addEventListener('pointercancel',release,opts);
   element.addEventListener('lostpointercapture',release,opts);
 }
 for(const button of root.querySelectorAll<HTMLButtonElement>('footer [data-act]')){
   const action=button.dataset.act!;
   if(action==='interact'){
     button.onpointerdown=()=>{if(!world.scene.paused&&world.scene.getNearby()?.id.startsWith('rescue:'))input.rescue=true;};
     button.onpointerup=button.onpointerleave=button.onpointercancel=()=>{input.rescue=false;};
     button.onclick=()=>act('interact');
   }else if(action==='attack'||action==='guard'){
     bindCombatPointer(button,action);
     button.onclick=event=>{
       if(event.detail===0&&action==='attack')act(action);
     };
   }else button.onclick=()=>act(action);
 }
 if(combat&&s.party.length){
 const rail=document.createElement('nav');rail.className='companion-rail';rail.ariaLabel='동료 궁극기';
 s.party.forEach((id,index)=>{const ally=companions[id as CompanionId],button=document.createElement('button');button.textContent=ally.name;button.title=ally.ult+' · '+(index+1);button.setAttribute('aria-label',ally.name+' '+ally.ult);button.onclick=()=>{if(!world.scene.paused)world.scene.companionUltimate(index);};partyButtons.push(button);rail.append(button);});
 root.querySelector('.chron-fight')!.append(rail);
 }
 const canvas=root.querySelector<HTMLElement>('.chron-arena')!;
 bindCombatPointer(canvas);
 canvas.addEventListener('contextmenu',event=>event.preventDefault(),opts);
 window.addEventListener('blur',()=>pause(true),opts);
 window.addEventListener('keydown',event=>{
   if(!rewardLayer.hidden||event.ctrlKey||event.metaKey||event.altKey)return;
   const key=event.code;
   if(key.startsWith('Arrow')||key==='Space')event.preventDefault();
   if(key==='Escape'&&!event.repeat){menu.hidden=true;pause(!world.scene.paused);return;}
   if(key==='KeyT'&&!event.repeat){toggleOrders();return;}
   if(world.scene.paused)return;
   input.keys.add(key);
   if(event.repeat)return;
   if(key==='KeyJ'&&combat&&attackPointer===null)input.press=performance.now();
   if(key==='KeyK'&&combat)input.guard=true;
   if(key==='KeyG'&&!world.scene.partyFinish())act('interact');
   if(key==='KeyC'&&combat&&s.party.length)setOrder('rally');
   if(key==='KeyX'&&combat&&s.party.length){world.scene.lockTarget();setOrder('focus');}
   if(key==='KeyF'&&world.scene.getNearby()?.id.startsWith('rescue:')){input.rescue=true;return;}
   if(key==='KeyF'&&!learned.includes('f'))act('interact');
   if(key==='KeyZ')act('potion');
   if(spaceKeys[key])act(spaceKeys[key]);
   if(combat&&/^Digit[1-5]$/.test(key))world.scene.companionUltimate(+key.slice(-1)-1);
 },opts);
 window.addEventListener('keyup',event=>{
   input.keys.delete(event.code);
   if(event.code==='KeyF')input.rescue=false;
   if(event.code==='KeyK')input.guard=guardPointer!==null;
   if(event.code==='KeyJ'&&attackPointer===null)input.release();
 },opts);
}
