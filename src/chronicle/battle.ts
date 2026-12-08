import {drawPortrait} from '../art';
import {makeGame,type Encounter} from '../world';
import {GameInput,spaceKeys} from '../input';
import {createRun,recruit,type Settings,consume} from '../run';
import {companions,type AreaId,type CompanionId,type Action} from '../content';
import type {State} from './story';

export function fight(root:HTMLElement,s:State,area:AreaId,encounter:Encounter,settings:Settings,finish:(won:boolean,fallen:string[],point?:string)=>void){
 const run=createRun('변경의 기사','#73899b',s.seed+s.seen.length*293+s.losses);
 run.area=area;run.x=encounter.start?.x??545;run.y=encounter.start?.y??385;run.player.hp=s.hp;run.upgrade=s.power;
 for(const id of s.party){recruit(run,id as CompanionId);}
 const input=new GameInput(), events=new AbortController(),opts={signal:events.signal};
 root.innerHTML='<section class="chron-fight"><div class="chron-arena"></div><header><canvas class="knight-face" width="48" height="48"></canvas><div class="health-gauge"><b></b><label></label></div><strong></strong><span class="vitals"></span><meter class="enemy-meter" aria-label="적 잔여 체력" min="0" max="100" value="100"></meter></header><aside role="status"></aside><footer><div class="dpad">'+['↑','←','↓','→'].map((k,i)=>'<button data-dir="'+i+'">'+k+'</button>').join('')+'</div><div class="combat-wheel">'+[['attack','검격','J','⚔'],['guard','방어','K','⛨'],['dodge','회피','␣','»'],['q','초승달','Q','☾'],['f','화톳불','F','✧'],['potion','물약','Z','✚'],['interact','조사','G','◇'],['pause','휴식','Ⅱ','Ⅱ']].map(([a,label,key,icon])=>'<button data-act="'+a+'" aria-label="'+label+' '+key+'" title="'+label+' '+key+'"><i aria-hidden="true">'+icon+'</i><small>'+label+'</small></button>').join('')+'</div></footer></section>';
 root.querySelector('strong')!.textContent=encounter.title;
 drawPortrait(root.querySelector<HTMLCanvasElement>('.knight-face')!.getContext('2d')!,'#73899b');
 const hpFill=root.querySelector<HTMLElement>('.health-gauge b')!,hpLabel=root.querySelector<HTMLElement>('.health-gauge label')!;
 const status=root.querySelector('aside')!,vitals=root.querySelector('.vitals')!;
 status.textContent=encounter.objective?'오른쪽 표식으로 이동한 뒤 G 또는 조사를 누르세요.':'이동 WASD / 방향키 · J 검격 · K 방어 · G 동료 구조';
 const meter=root.querySelector<HTMLMeterElement>('.enemy-meter')!;meter.hidden=!encounter.opponents.length;
 const field=encounter.markers;
 let radar:CanvasRenderingContext2D|null=null;
 if(field){const map=document.createElement('canvas');map.width=140;map.height=80;map.className='field-map';map.setAttribute('aria-label','주변 흔적과 현재 위치');root.querySelector('.chron-fight')!.append(map);radar=map.getContext('2d');}
 let lastSave=0;
 let done=false;
 const world=makeGame(root.querySelector('.chron-arena')!,run,input,settings,{encounter,sync:()=>{
 if(field&&radar){const ctx=radar;ctx.fillStyle='#201e23';ctx.fillRect(0,0,140,80);
 for(const m of field){ctx.fillStyle=m.type==='person'?'#b5c5c2':'#c49e67';ctx.fillRect(m.x/1320*140-2,m.y/770*80-2,4,4);}
 ctx.fillStyle='#fff3cb';ctx.fillRect(run.x/1320*140-2,run.y/770*80-2,5,5);
 const near=world.scene.getNearby();status.textContent=near?'G · '+near.label:'이동 WASD / 방향키 · 지도에 표시된 흔적에 다가가 조사';
 if(Date.now()-lastSave>1000){encounter.checkpoint?.(run.x,run.y);lastSave=Date.now();}}
 meter.value=world.scene.encounterHealth()??0;hpFill.style.width=100*run.player.hp/run.player.maxHp+'%';hpLabel.textContent=Math.ceil(run.player.hp)+' / '+run.player.maxHp;vitals.textContent='기력 '+Math.ceil(run.player.stamina)+'　마나 '+Math.floor(run.player.mana)+'　물약 '+(run.bag.potion??0);},notice:m=>{status.textContent=m;},save:()=>{},interaction:id=>{if(field?.some(m=>m.id===id))complete(true,id);else if(id==='survey')complete(true);},result:r=>complete(r==='slain')});
 function complete(won:boolean,point?:string){
 if(done)return;done=true;events.abort();world.scene.paused=true;
 s.hp=Math.max(1,Math.ceil(run.player.hp));if(won)s.gold+=run.gold-150;
 const fallen=run.allies.filter(a=>a.state==='dead').map(a=>a.id);
 setTimeout(()=>{world.game.destroy(true);finish(won,fallen,point);},0);
 }
 const act=(a:string)=>{if(a==='pause'){world.scene.paused=!world.scene.paused;input.reset();status.textContent=world.scene.paused?'전투 일시정지 · 휴식을 다시 누르면 계속합니다.':'';return;}
 if(world.scene.paused)return;
 if(a==='interact')world.scene.interact();else if(a==='potion')consume(run,'potion');else if(a==='guard')input.guard=true;else input.pending.push(a as Action);};
 if(field){const home=document.createElement('button');home.className='field-home';home.textContent='타이틀';home.onclick=()=>{encounter.checkpoint?.(run.x,run.y);complete(true,'home');};root.querySelector('.chron-fight')!.append(home);}
 const dirs=['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'];
 root.querySelectorAll<HTMLButtonElement>('footer button').forEach(b=>{
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(b.dataset.dir)input.keys.add(dirs[+b.dataset.dir]);else act(b.dataset.act!);};
 b.onpointerup=b.onpointercancel=()=>{if(b.dataset.dir)input.keys.delete(dirs[+b.dataset.dir]);if(b.dataset.act==='guard')input.guard=false;};
 });
 if(s.party.length){
 const rail=document.createElement('nav');rail.className='companion-rail';rail.ariaLabel='동료 궁극기';
 s.party.forEach((id,index)=>{const ally=companions[id as CompanionId],button=document.createElement('button');button.textContent=ally.name;button.title=ally.ult+' · '+(index+1);button.setAttribute('aria-label',ally.name+' '+ally.ult);button.onclick=()=>{if(!world.scene.paused)world.scene.companionUltimate(index);};rail.append(button);});
 root.querySelector('.chron-fight')!.append(rail);
 }
 const canvas=root.querySelector('.chron-arena')!;
 canvas.addEventListener('pointerdown',e=>{const p=e as PointerEvent;world.scene.screenAim(p.clientX,p.clientY);if(p.button===2)input.guard=true;else input.press=performance.now();},opts);
 window.addEventListener('pointerup',()=>{input.release();input.guard=false;},opts);
 canvas.addEventListener('contextmenu',e=>e.preventDefault(),opts);
 window.addEventListener('blur',()=>{input.reset();world.scene.paused=true;status.textContent='전투 일시정지 · 휴식을 눌러 계속하세요.';},opts);
 window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey)return;
 if(dirs.includes(e.code)||e.code==='Space')e.preventDefault();
 input.keys.add(e.code);
 if(e.code==='KeyJ'&&!e.repeat)input.press=performance.now();
 if(e.repeat)return;
 if(e.code==='KeyG')world.scene.interact();
 if(e.code==='KeyK')act('guard');if(e.code==='KeyZ')act('potion');
 if(spaceKeys[e.code])act(spaceKeys[e.code]);
 if(/^Digit[1-5]$/.test(e.code))world.scene.companionUltimate(+e.code.slice(-1)-1);
 if(e.code==='Escape')act('pause');
 },opts);
 window.addEventListener('keyup',e=>{input.keys.delete(e.code);if(e.code==='KeyK')input.guard=false;if(e.code==='KeyJ')input.release();},opts);
}
