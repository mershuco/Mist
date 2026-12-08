import {drawPortrait} from '../art';
import {makeGame,type Encounter} from '../world';
import {GameInput,bindJoystick,spaceKeys} from '../input';
import {createRun,recruit,type Settings,consume} from '../run';
import {companions,type AreaId,type CompanionId,type Action} from '../content';
import {combatGrowth,growthCost,initGrowth} from './growth';
import type {State} from './story';

const actionButtons = [
 ['attack','검격','J','⚔'], ['guard','방어','K','⛨'], ['dodge','회피','␣','»'],
 ['q','초승달','Q','☾'], ['e','방패 강타','E','◈'], ['f','화톳불','F','✧'],
 ['r','새벽의 맹세','R','✦'], ['potion','물약','Z','✚'], ['interact','조사','G','◇']
] as const;

export function fight(root:HTMLElement,s:State,area:AreaId,encounter:Encounter,settings:Settings,finish:(won:boolean,fallen:string[],point?:string,xp?:number)=>void){
 const run=createRun('변경의 기사','#73899b',s.seed+s.seen.length*293+s.losses);
 run.area=area;run.x=encounter.start?.x??545;run.y=encounter.start?.y??385;run.player.hp=s.hp;run.upgrade=s.power;
 for(const id of s.party){recruit(run,id as CompanionId);}
 const input=new GameInput(), events=new AbortController(),opts={signal:events.signal};
 const {actions:learned,modifiers}=combatGrowth(s);
 const growth=initGrowth(s);
 let earnedXp=0;
 const combat=encounter.opponents.length>0;
 const actions=new Set<string>(['interact',...(combat?['attack','heavy','guard','dodge','potion',...learned]:[])]);
 const buttons=actionButtons.filter(([action])=>actions.has(action)).map(([action,label,key,icon])=>
   `<button type="button" data-act="${action}" aria-label="${label} ${key}" title="${label} ${key}"><i aria-hidden="true">${icon}</i><small>${label}</small></button>`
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
 </section>`;
 const resetJoystick=bindJoystick(root.querySelector<HTMLElement>('.chron-stick')!,input,events.signal);
 const growthMeter=root.querySelector('.growth-meter')!;
 growthMeter.textContent='성장 '+growth.xp+' / '+growthCost(growth);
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
 encounter:{...encounter,modifiers},
 experience:xp=>{earnedXp+=xp;growthMeter.textContent='성장 '+(growth.xp+earnedXp)+' / '+growthCost(growth);},
 sync:()=>{
 if(field&&radar){const ctx=radar;ctx.fillStyle='#201e23';ctx.fillRect(0,0,140,80);
 for(const m of field){ctx.fillStyle=m.type==='person'?'#b5c5c2':'#c49e67';ctx.fillRect(m.x/1320*140-2,m.y/770*80-2,4,4);}
 ctx.fillStyle='#fff3cb';ctx.fillRect(run.x/1320*140-2,run.y/770*80-2,5,5);
 const near=world.scene.getNearby();status.textContent=near?'G · '+near.label:'이동 WASD / 방향키 · 지도에 표시된 흔적에 다가가 조사';
 if(Date.now()-lastSave>1000){encounter.checkpoint?.(run.x,run.y);lastSave=Date.now();}}
 meter.value=world.scene.encounterHealth()??0;hpFill.style.width=100*run.player.hp/run.player.maxHp+'%';hpLabel.textContent=Math.ceil(run.player.hp)+' / '+run.player.maxHp;vitals.textContent=combat?['기력 '+Math.ceil(run.player.stamina),...(learned.length?['마나 '+Math.floor(run.player.mana)]:[]),'물약 '+(run.bag.potion??0)].join('　'):'';},notice:m=>{status.textContent=m;},save:()=>{},interaction:id=>{if(field?.some(m=>m.id===id))complete(true,id);else if(id==='survey')complete(true);},result:r=>complete(r==='slain')});
 function complete(won:boolean,point?:string){
 if(done)return;done=true;events.abort();world.scene.paused=true;
 s.hp=Math.max(1,Math.ceil(run.player.hp));if(won)s.gold+=run.gold-150;
 const fallen=run.allies.filter(a=>a.state==='dead').map(a=>a.id);
 setTimeout(()=>{world.game.destroy(true);finish(won,fallen,point,earnedXp);},0);
 }
 let attackPointer:number|null=null;
 let guardPointer:number|null=null;
 const resetInput=()=>{resetJoystick();input.reset();attackPointer=null;guardPointer=null;};
 const pauseButton=root.querySelector<HTMLButtonElement>('.field-pause')!;
 const pause=(paused:boolean)=>{
   world.scene.paused=paused;
   resetInput();
   pauseButton.setAttribute('aria-label',paused?'계속하기':'일시정지');
   pauseButton.textContent=paused?'▶':'Ⅱ';
   status.textContent=paused?'일시정지 · ▶ 또는 Esc로 계속':'';
 };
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
   if(action==='attack'||action==='guard'){
     bindCombatPointer(button,action);
     button.onclick=event=>{
       if(event.detail===0&&action==='attack')act(action);
     };
   }else button.onclick=()=>act(action);
 }
 if(combat&&s.party.length){
 const rail=document.createElement('nav');rail.className='companion-rail';rail.ariaLabel='동료 궁극기';
 s.party.forEach((id,index)=>{const ally=companions[id as CompanionId],button=document.createElement('button');button.textContent=ally.name;button.title=ally.ult+' · '+(index+1);button.setAttribute('aria-label',ally.name+' '+ally.ult);button.onclick=()=>{if(!world.scene.paused)world.scene.companionUltimate(index);};rail.append(button);});
 root.querySelector('.chron-fight')!.append(rail);
 }
 const canvas=root.querySelector<HTMLElement>('.chron-arena')!;
 bindCombatPointer(canvas);
 canvas.addEventListener('contextmenu',event=>event.preventDefault(),opts);
 window.addEventListener('blur',()=>pause(true),opts);
 window.addEventListener('keydown',event=>{
   if(event.ctrlKey||event.metaKey||event.altKey)return;
   const key=event.code;
   if(key.startsWith('Arrow')||key==='Space')event.preventDefault();
   if(key==='Escape'&&!event.repeat){pause(!world.scene.paused);return;}
   if(world.scene.paused)return;
   input.keys.add(key);
   if(event.repeat)return;
   if(key==='KeyJ'&&combat&&attackPointer===null)input.press=performance.now();
   if(key==='KeyK'&&combat)input.guard=true;
   if(key==='KeyG')act('interact');
   if(key==='KeyZ')act('potion');
   if(spaceKeys[key])act(spaceKeys[key]);
   if(combat&&/^Digit[1-5]$/.test(key))world.scene.companionUltimate(+key.slice(-1)-1);
 },opts);
 window.addEventListener('keyup',event=>{
   input.keys.delete(event.code);
   if(event.code==='KeyK')input.guard=guardPointer!==null;
   if(event.code==='KeyJ'&&attackPointer===null)input.release();
 },opts);
}
