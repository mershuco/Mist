import './style.css';
import {drawPortrait} from './art.ts';
import titleArt from './assets/arkel-sunset.png';
import {areas, areaIds, attacks, companions, enemies, items, tactics, type Action, type AreaId, type CompanionId, type ItemId, type Tactic} from './content.ts';
import {GameInput, spaceKeys} from './input.ts';
import {add, buy, canPurify, consume, craft, createRun, finish, getPrice, mark, newSave, obtainEvidence, recruit, rest, sell, travel, upgrade, validSave, type Outcome, type Run, type Settings} from './run.ts';
import {exportSave, loadSave, writeSave} from './storage.ts';
import type {makeGame} from './world.ts';

const app=document.querySelector<HTMLElement>('#app')!;
const input=new GameInput();
const emblem='<span class="diamond" aria-hidden="true"><i></i></span>';
const crown='<span class="crest" aria-hidden="true"><i></i><b></b><em></em></span>';
const tints=['#698484','#968064','#736b8a','#71815c'];
const resultLabels={slain:'송곳니가 남긴 밤',purified:'달빛이 돌아온 숲',lost:'꺼져 가는 모닥불'} as const;
const actionIcons:Record<Action,string>={attack:'†',heavy:'‡',guard:'⛨',dodge:'»',q:'☽',e:'⛨',f:'✧',r:'✦'};
const escape=(text:string)=>text.replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]!));
const button=(label:string,action:string,extra='',className='')=>'<button type="button" class="'+className+'" data-do="'+action+'" '+extra+'>'+label+'</button>';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T|null;
let save= newSave();
let world:ReturnType<typeof makeGame>|null=null;
let view:'title'|'play'='title';
let panel='';
let draftName='';
let draftTint=tints[0];
let toastTimer=0;
let launch=0;
let transition=false;
let persistProblem=false;

function saveNow() {
  void writeSave(save).then(()=>{persistProblem=false;}).catch(()=>{
    if(!persistProblem)notify('브라우저 저장을 사용할 수 없습니다. 설정에서 파일로 내보낼 수 있습니다.');
    persistProblem=true;
  });
}
function notify(message:string) {
  const node=$('toast');
  if(!node)return;
  node.textContent=message;
  node.classList.add('shown');
  window.clearTimeout(toastTimer);
  toastTimer=window.setTimeout(()=>node.classList.remove('shown'),3200);
}
const toast='<div id="toast" class="toast" role="status" aria-live="polite"></div>';
const overlay='<div id="overlay" hidden></div>';
function configure() {
  app.style.setProperty('--ui',String(save.settings.scale/100));
  app.classList.toggle('reduced',save.settings.reducedMotion);
  app.classList.toggle('force-touch',save.settings.touch);
}
function title() {
  transition=false;
  launch++;
  world?.game.destroy(true);
  world=null;
  input.reset();
  panel='';
  view='title';
  const active=save.run&&!save.run.result;
  const nav=(action:string,label:string,english:string,icon:string,primary=false,disabled=false)=>button(
    '<span class="menu-icon" aria-hidden="true">'+icon+'</span><span><strong>'+label+'</strong><small>'+english+'</small></span><span class="menu-arrow" aria-hidden="true">›</span>',
    action, disabled?'disabled':'', 'title-button'+(primary?' primary':''));
  app.innerHTML=`
    <section class="title-screen" aria-labelledby="game-title">
      <img class="landscape" src="${titleArt}" alt="" fetchpriority="high">
      <div class="title-veil"></div>
      <div class="title-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <header class="title-header"><div class="wordmark">${crown}<span>에르델 왕국<small>THE KINGDOM OF ERDEL</small></span></div>
      <button class="quiet title-settings" data-do="settings"><span aria-hidden="true">⚙︎</span> 설정</button></header>
      <div class="title-content">
        <div class="chapter-tag">${emblem}<span>에르델 원정기</span></div>
        <h1 id="game-title">안개의 <span>너머</span></h1>
        <div class="english-title" lang="en">BEYOND THE MIST</div>
        <div class="title-separator" aria-hidden="true"><b></b>${emblem}<b></b></div>
        <p class="title-blurb">검은 안개가 에르델 왕국을 삼켰다.<br>홀로 살아남은 기사는 사라진 이들의 흔적을 따라 나선다.</p>
        <nav class="title-menu" aria-label="메인 메뉴">
          ${nav('chronicle','장편 원정','STORY CAMPAIGN','✧',true)}
          ${active?nav('continue','이어하기','CONTINUE','◇',true):''}
          ${nav('new','남부 변경 자유 원정','FRONTIER EXPEDITION','†',!active)}
          ${nav('history','원정 기록','EXPEDITION LOG','▤')}
          ${nav('codex','세계의 도감','WORLD CODEX','▧')}
        </nav>
      </div>
      <div class="title-location"><i aria-hidden="true"></i><span>아르켈 왕성<small lang="en">ARKEL CITADEL</small></span></div>
      <footer class="title-footer"><span><i></i> 개발 빌드 <b>0.2.0</b></span><button class="quiet" data-do="credits">제작 정보</button></footer>
    </section>${overlay}${toast}`;
  configure();
}

function bar(label:string,id:string,color:string) {
  return '<div class="bar-row '+color+'"><span>'+label+'</span><div class="bar-track"><i id="'+id+'-bar"></i></div><strong id="'+id+'-value"></strong></div>';
}
function buildHud(run:Run) {
  const buttonAct=(act:Action,key:string)=>button('<kbd>'+key+'</kbd><span aria-hidden="true">'+actionIcons[act]+'</span><small>'+attacks[act].name+'</small><i></i>', 'act:'+act, 'aria-label="'+attacks[act].name+'"','hotkey '+act);
  app.innerHTML=`
    <section class="game-shell">
      <header class="game-header">
        <button class="wordmark game-brand" data-do="pause" aria-label="일시정지">${crown}<span>안개의 너머<small>BEYOND THE MIST</small></span></button>
        <div class="game-chapter">${emblem} 제1장 <i></i> 남부 변경</div>
        <div class="game-nav">
          ${button('지도 <kbd>M</kbd>','map')}${button('기록장 <kbd>J</kbd>','quests')}${button('Ⅱ','pause','aria-label="일시정지"','pause-button')}
        </div>
      </header>
      <div class="viewport" id="viewport">
        <div id="phaser"></div><div class="world-veil"></div>
        <section class="hero-hud glass">
          <div class="hero-identity"><canvas width="48" height="48" id="hero-portrait" aria-hidden="true"></canvas>
          <div><strong>${escape(run.player.name)}</strong><small id="hero-level"></small></div></div>
          ${bar('체력','hp','hp')}${bar('기력','st','st')}${bar('마나','mp','mp')}
          <div class="corruption"><span>안개 오염</span><div><i id="mist-bar"></i></div><strong id="mist-value"></strong></div>
        </section>
        <div id="party-hud" class="party-hud"></div>
        <div class="area-hud"><small>남부 변경 <i></i> ${areas[run.area].code}</small><h2>${areas[run.area].name}</h2><div class="area-rule">${emblem}</div></div>
        <aside class="right-hud">
          <div class="minimap glass"><button data-do="map" aria-label="지역 지도 열기"><span>탐험 지도</span><kbd>M</kbd></button><canvas id="map-canvas" width="160" height="85" aria-label="현재 위치와 주변 표식"></canvas></div>
          <div class="tracker glass"><small>${emblem} 추적 중인 목표</small><strong id="tracking-title"></strong><p id="tracking-text"></p></div>
        </aside>
        <div id="boss-hud" class="boss-hud glass" hidden><small id="boss-phase"></small><strong>월식의 늑대 아르갈</strong><div class="boss-hp"><i id="boss-health"></i></div><div class="boss-posture"><i id="boss-posture"></i></div></div>
        <div id="interact" class="nearby" hidden></div>
        <div class="touch-controls" aria-label="터치 전투 조작">
          <div class="joystick" id="stick" aria-label="이동 조이스틱"><span></span></div>
          <div class="touch-action">
            ${button('☽','act:q','aria-label="초승달 베기"','touch-q')}${button('⛨','act:e','aria-label="방패 강타"')}${button('✧','act:f','aria-label="수비대의 화톳불"')}${button('✦','act:r','aria-label="새벽의 맹세"')}
            ${button('»','act:dodge','aria-label="회피"')}${button('⛨','hold:guard','aria-label="방어"')}${button('†','hold:attack','aria-label="기본 공격 또는 길게 눌러 강공격"','attack-touch')}
          </div>
        </div>
        <div class="quick glass">
          ${(['potion','tonic','salt'] as const).map((id,i)=>button('<kbd>'+['Z','X','V'][i]+'</kbd><span>'+items[id].icon+'</span><small id="count-'+id+'"></small>','use:'+id,'aria-label="'+items[id].name+'"')).join('')}
        </div>
        <div class="actionbar glass">
          ${buttonAct('attack','좌클릭')}${buttonAct('guard','우클릭')}${buttonAct('dodge','SPACE')}
          <i class="action-divider"></i>
          ${buttonAct('q','Q')}${buttonAct('e','E')}${buttonAct('f','F')}${buttonAct('r','R')}
        </div>
        <div class="side-tools">
          ${button('가방 <kbd>I</kbd>','inventory','', 'glass')}${button('전술 <kbd>C</kbd>','tactics','','glass')}
        </div>
      </div>
      <footer class="game-footer"><div><span class="status-light"></span><span id="mist-footer">안개 농도 ${areas[run.area].mist}%</span><i></i><span id="gold"></span></div><div>${button('원정대 <kbd>TAB</kbd>','party')}${button('조작 안내','controls')}</div></footer>
    </section>${overlay}${toast}`;
  drawPortrait($<HTMLCanvasElement>('hero-portrait')!.getContext('2d')!,run.player.tint);
  configure();
  bindTouch();
}
async function play() {
  const run=save.run;
  if(!run||run.result||transition)return;
  transition=true;
  const token=++launch;
  const prior=world;
  world=null;
  prior?.game.destroy(true);
  input.reset();
  panel='';
  view='play';
  buildHud(run);
  try {
    const {makeGame}=await import('./world.ts');
    if(token!==launch)return;
    world=makeGame($('phaser')!,run,input,save.settings,{sync:updateHud,save:checkpoint,notice:notify,result,interaction});
    transition=false;
    updateHud();
  } catch(error) {
    if(token!==launch)return;
    console.error(error);
    title();
    notify('게임 화면을 시작하는 중 문제가 발생했습니다.');
  }
}
function percent(id:string,value:number,max:number){const target=$(id);if(target)target.style.width=(100*value/max)+'%';}
function plain(id:string,message:string){const node=$(id);if(node)node.textContent=message;}
function goals(run:Run) {
  if(run.area==='village'&&run.flags.includes('bell'))return ['잊혀진 숲으로','동쪽 길에서 G를 눌러 숲으로 이동하세요.'];
  if(run.area==='forest'&&run.allies.some(a=>a.id==='C11'))return ['리아의 행방',run.flags.includes('ribbon')?'고목의 성소 또는 늑대의 굴로 향하세요.':'숲의 동쪽에서 리본을 확인하세요.'];
  if(run.area==='den'&&canPurify(run))return ['오염의 근원','실비아와 함께 안개 결정을 정화할 수 있습니다.'];
  return [areas[run.area].subtitle,areas[run.area].objective];
}
function updateHud(){
  const run=save.run;
  if(view!=='play'||!run)return;
  const p=run.player;
  plain('hero-level','레벨 '+p.level+' · '+(p.specialization||'변경 수비대'));
  for(const [id,val,max] of [['hp',p.hp,p.maxHp],['st',p.stamina,100],['mp',p.mana,60],['mist',p.corruption,100]] as const){
    percent(id+'-bar',val,max);
    plain(id+'-value',id==='mist'?Math.floor(val)+'%':Math.ceil(val)+' / '+max);
  }
  const [goal,description]=goals(run);
  plain('tracking-title',goal);plain('tracking-text',description);
  plain('gold','◈  '+run.gold+' G');
  for(const id of ['potion','tonic','salt'] as const)plain('count-'+id,'×'+(run.bag[id]??0));
  const party=$('party-hud')!;
  if(party.children.length!==run.allies.length){
    party.innerHTML=run.allies.map((a,i)=>`<button class="glass ally-chip" data-do="ally:${i}" aria-label="${companions[a.id].name} 궁극기"><canvas width="48" height="48" data-portrait="${a.id}" aria-hidden="true"></canvas><span><strong>${companions[a.id].name}</strong><i class="ally-health" id="ally-health-${i}"></i><small id="ally-status-${i}"></small></span><kbd>${i+1}</kbd></button>`).join('');
    party.querySelectorAll<HTMLCanvasElement>('canvas').forEach(node=>{
      const a=companions[node.dataset.portrait as CompanionId];
      drawPortrait(node.getContext('2d')!,'#'+a.color.toString(16).padStart(6,'0'),a.style);
    });
  }
  for(const [i,a] of run.allies.entries()){
    percent('ally-health-'+i,a.hp,companions[a.id].hp);
    plain('ally-status-'+i,a.state==='dead'?'사망':a.state==='down'?'구조 '+Math.ceil(a.down/1000)+'초':'궁극기 '+Math.floor(a.ult)+'%');
  }
  const scene=world?.scene;
  const info=$('interact')!,near=scene?.getNearby();
  info.hidden=!near;
  if(near&&info.dataset.last!==near.label){
    info.dataset.last=near.label;
    info.innerHTML=button('<kbd>G</kbd> '+escape(near.label),'interact');
  }
  const b=scene?.getBoss(),boss=$('boss-hud')!;
  boss.hidden=!b||Math.hypot(b.x-run.x,b.y-run.y)>430;
  if(b&&!boss.hidden){
    plain('boss-phase','페이즈 '+b.phase+' · '+(canPurify(run)?'정화 가능':'월식의 짐승'));
    percent('boss-health',b.hp,b.maxHp);
    percent('boss-posture',b.posture,enemies.argal.posture);
  }
  const cds=scene?.getCooldowns();
  app.querySelectorAll<HTMLElement>('.hotkey').forEach(b=>{
    const action=b.dataset.do!.slice(4) as Action;
    const cd=cds?.[action]??0;
    b.classList.toggle('ready',action==='r'&&p.ult>=100);
    b.classList.toggle('cooling',cd>0);
    b.style.setProperty('--charge',action==='r'?p.ult+'%':Math.min(100,cd/attacks[action].cooldown*100||0)+'%');
    if(action==='r')b.title='궁극기 '+Math.floor(p.ult)+'%';
  });
  drawMinimap(run);
}
function drawMinimap(run:Run) {
  const c=$<HTMLCanvasElement>('map-canvas')?.getContext('2d');
  if(!c)return;
  c.fillStyle='#232c25';c.fillRect(0,0,160,85);
  c.fillStyle='#333c30';
  for(let i=0;i<68;i++)c.fillRect((i*79)%160,(i*47)%85,3+i%4,1);
  c.strokeStyle='#625c43';c.lineWidth=7;c.beginPath();
  for(let x=0;x<161;x+=4)c.lineTo(x,42+Math.sin(x*.061)*3);
  c.stroke();
  const dot=(x:number,y:number,color:string,size:number)=>{c.fillStyle=color;c.fillRect(x/1320*160-size/2,y/770*85-size/2,size,size);};
  world?.scene.getPartyPositions().forEach(p=>dot(p.x,p.y,'#a4b990',3));
  world?.scene.getFoePositions().filter(p=>Math.hypot(p.x-run.x,p.y-run.y)<385).forEach(p=>dot(p.x,p.y,'#c48075',3));
  dot(1129,391,'#bca56c',4);dot(run.x,run.y,'#f0d095',5);
}

function show(id:string, heading:string, body:string, wide=false) {
  panel=id;
  input.reset();
  if(world)world.scene.paused=true;
  const overlay=$('overlay')!;
  overlay.hidden=false;
  overlay.innerHTML=`<div class="scrim" data-do="close"></div><section class="modal ${wide?'wide':''}" role="dialog" aria-modal="true" aria-labelledby="panel-title" tabindex="-1"><header><div>${emblem}<h2 id="panel-title">${heading}</h2></div><button class="quiet modal-close" data-do="close" aria-label="닫기">×</button></header><div class="modal-body">${body}</div></section>`;
  overlay.querySelector<HTMLElement>('.modal')?.focus();
}
function close() {
  if(panel==='result'){title();return;}
  panel='';
  const overlay=$('overlay');
  if(overlay) {overlay.hidden=true;overlay.innerHTML='';}
  if(world)world.scene.paused=false;
  input.reset();
  if(view==='play')updateHud();
}
const lead=(text:string)=>'<p class="lead">'+text+'</p>';
const row=(title:string,desc:string,actions='')=>'<div class="list-row"><div><strong>'+title+'</strong><small>'+desc+'</small></div><div class="row-actions">'+actions+'</div></div>';
const split=(title:string,body:string)=>'<section class="modal-section"><h3>'+title+'</h3>'+body+'</section>';
const dialogue=(heading:string,body:string,actions:string)=>show('dialogue',heading,'<p class="dialogue-text">'+body+'</p><div class="dialogue-actions">'+actions+'</div>');
const pick=(label:string,act:string,disabled=false)=>button(label,act,disabled?'disabled':'','pick');
function newRunPanel(){
  draftName='';
  draftTint=tints[0];
  show('new','새로운 원정',lead('에버린의 변경 수비병으로 첫 원정을 시작합니다.')+
    (save.run&&!save.run.result?'<p class="alert">시작하면 진행 중인 원정이 교체됩니다.</p>':'')+
    '<label class="field">기사의 이름<input id="knight-name" maxlength="18" placeholder="이름 없는 기사" autocomplete="off"></label>'+
    '<div class="field">망토 색상<div class="swatches">'+tints.map((color,i)=>button('<span style="--swatch:'+color+'"></span>','tint:'+color,'aria-label="'+['청회색','갈색','보라색','녹색'][i]+'" aria-pressed="'+(i===0)+'"')).join('')+'</div></div>'+
    button('프롤로그 시작 <span>›</span>','prologue','','accent full'));
}
function settingsPanel(){
  const s=save.settings;
  const select=(id:string,label:string,opts:[number,string][])=>'<label class="settings-row">'+label+'<select data-setting="'+id+'">'+opts.map(([o,text])=>'<option value="'+o+'" '+(s[id as keyof Settings]===o?'selected':'')+'>'+text+'</option>').join('')+'</select></label>';
  const check=(id:keyof Settings,label:string)=>'<label class="settings-row">'+label+'<input data-setting="'+id+'" type="checkbox" '+(s[id]?'checked':'')+'></label>';
  show('settings','설정',select('scale','UI 배율',[[75,'75%'],[90,'90%'],[100,'100%'],[125,'125%'],[150,'150%']])+select('parryWindow','패링 입력 허용 시간',[[150,'150 ms'],[200,'200 ms'],[250,'250 ms'],[300,'300 ms']])+check('reducedMotion','화면 흔들림 및 부유 효과 줄이기')+check('aimAssist','터치 및 키보드 자동 조준')+check('touch','터치 조작 항상 표시')+
    split('저장 파일',lead('다른 기기로 원정을 옮길 때 내보내기와 가져오기를 사용하세요.')+
    '<div class="dialogue-actions">'+pick('내보내기','export')+pick('가져오기','import')+'</div><input id="import-file" type="file" accept=".json,application/json" hidden>'));
}
function openPanel(id:string){
  const run=save.run;
  switch(id){
    case 'new':newRunPanel();return;
    case 'settings':settingsPanel();return;
    case 'credits':show('credits','제작 정보',lead('안개의 너머 · 개발 빌드 0.1.0')+row('게임 개발','Phaser 3 · TypeScript · Vite')+row('현재 개발 범위','남부 변경의 첫 원정. 타이틀에는 아르켈 왕성의 픽셀 아트를 적용했습니다. 전투 화면에는 임시 그래픽을 사용합니다.'));return;
    case 'history':show('history','원정 기록',save.history.length?save.history.map(h=>row(escape(h.name)+' · '+resultLabels[h.outcome],new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeZone:'Asia/Seoul'}).format(new Date(h.date))+' · '+Math.floor(h.seconds/60)+'분 '+h.seconds%60+'초 · 동행 '+h.allies.length+'명')).join(''):lead('아직 기록된 원정이 없습니다. 원정을 마치면 이곳에 결과가 남습니다.'));return;
    case 'codex':show('codex','세계의 도감',lead('원정에서 만난 동료와 적, 해결한 사건이 이곳에 기록됩니다.')+
      (save.journal.length?save.journal.map(id=>{
        if(id in companions){const a=companions[id as CompanionId];return row(a.name,a.role+' / '+a.quest);}
        const e=Object.values(enemies).find(e=>e.id===id);
        if(e)return row(e.name,id==='B01'?'남부 변경 · 지역 보스':'남부 변경 · 적');
        const item=items[id as ItemId];return item?row(item.name,item.description):'';
      }).join(''):row('발견한 항목 없음','첫 원정을 시작하면 새로운 항목을 발견할 수 있습니다.')));return;
    case 'pause':show('pause','원정 일시정지','<div class="dialogue-actions">'+pick('원정으로 돌아가기','close')+pick('조작 안내','controls')+pick('설정','settings')+pick('저장 후 타이틀','return')+'</div>');return;
    case 'controls':show('controls','조작 안내',row('이동 및 조준','WASD / 방향키 · 마우스 방향')+row('기본 / 강공격','좌클릭 / 좌클릭 길게 누르기')+row('방어 / 패링 / 회피','우클릭 / 피격 직전 방어 / Space')+row('일반 스킬 / 궁극기','Q, E, F / R · 동료 궁극기 1~5')+row('상호작용 / 대상 지정','G / 마우스 휠 클릭')+row('가방 / 전술 / 소비 아이템','I / C / Z, X, V')+row('터치 조작','왼쪽 스틱으로 이동하고 오른쪽 버튼으로 행동합니다. 공격 버튼을 길게 누르면 강공격을 사용합니다.'));return;
  }
  if(!run)return;
  if(id==='map'){
    const exits:readonly AreaId[]=areas[run.area].exits;
    show('map','남부 변경 지도','<div class="map-grid">'+areaIds.map(loc=>{
      const a=areas[loc],current=loc===run.area,can=exits.includes(loc)&&(run.area!=='village'||loc!=='forest'||run.flags.includes('bell'));
      return '<article class="'+(current?'current':'')+'"><small>'+a.code+' · '+a.danger+'</small><h3>'+a.name+'</h3><p>'+a.subtitle+'</p>'+
        (current?'<span>현재 위치</span>':can?pick('이동하기','travel:'+loc):'<span>'+(run.visited.includes(loc)?'방문함':'인접 지역을 통해 이동')+'</span>')+'</article>';
    }).join('')+'</div>',true);
    return;
  }
  if(id==='quests'){
    const [g,d]=goals(run);
    show('quests','퀘스트 기록장',split('현재 목표',row(g,d))+
      split('동료의 이야기',run.allies.length?run.allies.map(a=>{const c=companions[a.id];return row(c.quest,c.name+' · '+(a.state==='dead'?'동료 사망':run.flags.includes(Object.keys(evidence).find(k=>evidence[k].owner===a.id)??'')?'첫 단서 확보':'첫 단서 조사'));}).join(''):lead('동료를 영입하면 개인 이야기가 기록됩니다.'))+
      split('확보한 증거',Object.entries(evidence).filter(([id])=>run.flags.includes(id)).map(([,e])=>row(companions[e.owner].proof,companions[e.owner].name)).join('')+(run.flags.includes('shrine')?row('고목의 비문','오염된 결정을 정화하는 방법을 알아냈습니다.'):'')||lead('아직 확보한 증거가 없습니다.')));
    return;
  }
  if(id==='party'){
    const p=run.player;
    show('party','원정대',row(escape(p.name),'레벨 '+p.level+' · 경험치 '+p.xp+' / '+p.level*55+' · 성장 포인트 '+p.points,pick('검술 훈련','master',p.points<1))+
      (p.level>=3&&!p.specialization?split('전문화','<div class="dialogue-actions">'+pick('검투사','class:검투사')+pick('수호기사','class:수호기사')+'</div>'):'')+
      split('동행 동료 · '+run.allies.length+'/5',run.allies.length?run.allies.map(a=>row(companions[a.id].name,companions[a.id].role+' · 신뢰 '+a.trust+' · '+(a.state==='dead'?'사망':a.state==='down'?'전투 불능':companions[a.id].ult))).join(''):lead('아직 동행하는 동료가 없습니다.')));
    return;
  }
  if(id==='tactics'){
    show('tactics','전술 명령',lead('현재 명령 · '+tactics[run.tactic])+'<div class="tactic-grid">'+Object.entries(tactics).map(([k,v])=>pick(v,'tactic:'+k)).join('')+'</div>');
    return;
  }
  if(id==='inventory'){
    show('inventory','인벤토리',lead(run.gold+' G · 보급품 '+run.supplies+'개 · 강화 +'+run.upgrade)+
      (Object.entries(run.bag) as [ItemId,number][]).map(([id,count])=>{
        const i=items[id];
        const act=i.type==='소비'?pick('사용','use:'+id):i.type==='무기'&&id!==run.weapon?pick('장착','equip:'+id):'';
        return row('<b class="item-icon">'+i.icon+'</b> '+i.name+' ×'+count+(id===run.weapon?' <em>장착</em>':''),i.type+' · '+i.rarity+' · '+i.description,act);
      }).join(''),true);
  }
}

const evidence:Record<string,{owner:CompanionId;text:string}>={
  ribbon:{owner:'C11',text:'실비아는 리본의 매듭이 리아만 쓰던 방식이라고 말한다. 리본이 걸린 가지 아래 발자국이 고목의 성소로 이어진다.'},
  orders:{owner:'C01',text:'북측 성문을 봉쇄하라는 명령서다. 레온하르트의 서명이 문서 끝에 남아 있다.'},
  research:{owner:'C06',text:'피험자 명단 옆에 지워진 이름이 있다. 엘리시아는 서류를 접어 안쪽 주머니에 넣는다.'},
  ban:{owner:'C21',text:'감염자 치료를 중단하라는 교단의 명령이다. 세라는 편지를 접고 환자 곁에 남기로 한다.'},
};
function log(id:string) {if(!save.journal.includes(id))save.journal.push(id);}
function recordDiscoveries(){
  const run=save.run;
  if(!run)return;
  const tags:Record<string,string[]>={village:['M05','M01'],forest:['M01','M01','M01','M03'],fort:['M05','E03','M05'],sanctuary:['M04','M04'],den:['B01']};
  for(const key of run.defeated){
    const [area,i]=key.split('-');
    const tag=tags[area]?.[Number(i)];if(tag)log(tag);
  }
  for(const id of Object.keys(run.bag))log(id);
  for(const ally of run.allies)log(ally.id);
}
function checkpoint(){recordDiscoveries();saveNow();}
function shop(){
  const run=save.run!;
  show('shop','헬가의 상점',lead('소지금 '+run.gold+' G · 변경 주민 평판 '+run.reputation)+
    split('구매',(Object.keys(run.stock) as ItemId[]).map(id=>row(items[id].name,items[id].description+' · 재고 '+run.stock[id],pick(getPrice(run,id)+' G','buy:'+id,!run.stock[id]||run.gold<getPrice(run,id)))).join(''))+
    split('판매',(Object.keys(run.bag) as ItemId[]).filter(id=>id!==run.weapon&&items[id].price).map(id=>row(items[id].name+' ×'+run.bag[id],items[id].type,pick(Math.floor(getPrice(run,id)*.42)+' G','sell:'+id))).join('')||lead('판매할 물품이 없습니다.')),true);
}
function camp(){
  const run=save.run!;
  show('camp','야영 모닥불',lead('소지금 '+run.gold+' G · 보급품 '+run.supplies+'개')+
    row('야영 및 치료','보급품 1개를 사용해 체력과 마나를 회복하고 안개 오염을 낮춥니다.',pick('휴식','rest',!run.supplies))+
    row(items.blade.name,'철 조각 3개 · 55 G',pick('제작','craft:blade',Boolean(run.bag.blade)||(run.bag.iron??0)<3||run.gold<55))+
    row(items.potion.name,'달맞이 약초 2개 · 8 G',pick('제작','craft:potion',(run.bag.herb??0)<2||run.gold<8))+
    row('무기 강화 +'+run.upgrade,'철 조각 2개 · '+(25+run.upgrade*20)+' G',pick('강화','upgrade',run.upgrade>=3||(run.bag.iron??0)<2||run.gold<25+run.upgrade*20))+
    row('보급품 보충','20 G · 보급품 1개',pick('구매','supplies',run.gold<20)));
}
function interaction(id:string) {
  const run=save.run;
  if(!run||run.result)return;
  if(id==='gate'){openPanel('map');return;}
  if(id==='camp'){camp();return;}
  if(id==='shop'){shop();return;}
  if(id==='bell'){
    dialogue('에버린의 마지막 종소리','무너진 종탑 아래에서 두 사람이 손짓한다. 길을 열어 그들을 피신시키거나 숲으로 이어지는 늑대의 흔적을 먼저 살필 수 있다.',
      pick('피난민을 교역소로 안내한다','bell:rescue')+pick('늑대가 남긴 흔적을 쫓는다','bell:trail'));
    return;
  }
  if(id in companions){
    const c=companions[id as CompanionId];
    dialogue(c.name,c.recruit,pick('원정에 동행해 달라고 한다','recruit:'+id)+pick('나중에 돌아온다','close'));
    return;
  }
  if(id in evidence){
    const entry=evidence[id];
    const ally=run.allies.find(a=>a.id===entry.owner&&a.state==='active');
    dialogue(companions[entry.owner].proof,ally?entry.text:companions[entry.owner].name+'이(가) 함께 있다면 이 흔적을 해석할 수 있을 것 같다.',
      ally?pick('증거를 기록한다','evidence:'+id):pick('돌아간다','close'));
    return;
  }
  if(id==='shrine'){
    const unlocked=run.flags.includes('ribbon')&&run.allies.some(a=>a.id==='C11'&&a.state==='active');
    dialogue('고목의 비문',unlocked?'실비아가 리본에 묻은 달빛 꽃가루를 비문에 문지른다. “늑대의 몸보다 안개의 결정을 먼저 살펴라.”':'이끼가 비문을 덮고 있다. 실비아와 리아의 리본이 있으면 문장의 뜻을 알아낼 수 있을 것 같다.',
      unlocked?pick('정화의 방법을 기록한다','shrine'):pick('돌아간다','close'));
    return;
  }
  if(id==='crystal'){
    const unlocked=canPurify(run);
    dialogue('안개 결정',unlocked?'비문에 적힌 대로 실비아가 리본을 묶는다. 아르갈의 포효가 잦아들고, 결정에 실금이 번진다.':'늑대의 고통이 결정에 얽혀 있다. 고목의 비문과 실비아의 도움이 있으면 오염을 끊을 수 있을 것 같다.',
      (unlocked?pick('결정의 오염을 정화한다','purify'):'')+pick('굴로 돌아간다','close'));
    return;
  }
  if(id==='chest'&&mark(run,id)) {
    add(run,'potion',1);add(run,'iron',2);run.gold+=14;checkpoint();notify('수비대 보급함 · 물약 1개 · 철 조각 2개 · 14 G');
  }
  if(id==='herb'&&mark(run,run.area+'-herb')) {
    add(run,'herb',2);checkpoint();notify('달맞이 약초 2개 획득');
  }
}
function result(outcome:Outcome){
  if(!finish(save,outcome))return;
  const run=save.run!;
  checkpoint();
  if(outcome!=='lost')log('B01');
  saveNow();
  const text=outcome==='purified'?'안개가 결정에서 흩어진다. 아르갈은 실비아 곁을 지나 고목의 숲으로 돌아간다.':outcome==='slain'?'아르갈이 쓰러지자 변경의 길이 열렸다. 숲은 잠잠해졌지만 결정에 남은 안개는 가라앉지 않았다.':'기사의 발자국은 안개 속에서 멈추었다. 발견한 기록은 다음 원정에 남는다.';
  show('result',resultLabels[outcome],lead(text)+split('남부 변경 원정',row(escape(run.player.name),'레벨 '+run.player.level+' · 시드 '+run.seed)+
    run.allies.map(a=>row(companions[a.id].name,a.state==='dead'?'변경에서 생을 마쳤다.':a.id==='C11'&&outcome==='purified'?'리아의 리본을 다시 손목에 묶고 숲으로 향했다.':run.flags.includes(Object.keys(evidence).find(k=>evidence[k].owner===a.id)??'')?'확보한 단서를 품고 자신의 여정을 이어 간다.':'변경에서 아직 끝나지 않은 일을 돌아보았다.')).join(''))+
    '<div class="dialogue-actions">'+pick('타이틀로 돌아가기','return')+'</div>');
}
function action(raw:string){
  const colon=raw.indexOf(':'),cmd=colon<0?raw:raw.slice(0,colon),value=colon<0?'':raw.slice(colon+1),run=save.run;
  if(cmd==='chronicle'){void import('./chronicle/game').then(m=>m.campaign(app,title,save.settings));return;}
  if(cmd==='close'){close();return;}
  if(cmd==='return'){checkpoint();title();return;}
  if(cmd==='continue'){void play();return;}
  if(cmd==='new'||cmd==='settings'||cmd==='history'||cmd==='codex'||cmd==='credits'||cmd==='pause'||cmd==='controls'||cmd==='inventory'||cmd==='map'||cmd==='quests'||cmd==='party'||cmd==='tactics'){
    openPanel(cmd);return;
  }
  if(cmd==='export'){exportSave(save);notify('저장 파일을 내보냈습니다.');return;}
  if(cmd==='import'){$('import-file')?.click();return;}
  if(cmd==='import-confirm'){
    const next=pendingImport;
    pendingImport=null;
    if(next){
      save=next;saveNow();title();notify('저장 파일을 가져왔습니다.');
    }
    return;
  }
  if(cmd==='tint'&&tints.includes(value)){
    draftTint=value;
    app.querySelectorAll<HTMLButtonElement>('.swatches button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.do==='tint:'+value)));
    return;
  }
  if(cmd==='prologue'){
    draftName=$<HTMLInputElement>('knight-name')?.value??'';
    dialogue('프롤로그 · 에버린의 밤','저녁 훈련을 마칠 무렵, 검은 안개가 에버린의 울타리를 넘어왔다. 종소리가 멈췄을 때, 기사는 잿더미에서 낡은 철검과 방패를 찾아 들었다.',
      pick('폐허에서 일어난다','begin'));
    return;
  }
  if(cmd==='begin'){
    if(transition)return;
    save.run=createRun(draftName,draftTint);checkpoint();void play();return;
  }
  if(!run||run.result||transition)return;
  if(cmd==='act'){
    if(!panel&&Object.hasOwn(attacks,value)&&value!=='guard')input.pending.push(value as Action);
    return;
  }
  if(cmd==='ally'){if(!panel)world?.scene.companionUltimate(Number(value));return;}
  if(cmd==='interact'){if(!panel)world?.scene.interact();return;}
  if(cmd==='travel') {
    if(world?.scene.getFoePositions().some(p=>Math.hypot(p.x-run.x,p.y-run.y)<170)){
      notify('전투 중에는 지역을 이동할 수 없습니다.');return;
    }
    if(travel(run,value as AreaId)){checkpoint();void play();}
    return;
  }
  if(cmd==='bell'&&mark(run,'bell')){
    if(value==='rescue'){mark(run,'refugees');run.reputation++;run.supplies++;run.stock.potion=(run.stock.potion??0)+2;}
    else{mark(run,'trail');add(run,'iron',1);}
    checkpoint();close();notify(value==='rescue'?'피난민이 교역소에 도착했습니다. 보급품과 상점 재고가 늘었습니다.':'늑대의 흔적을 확인했습니다. 잊혀진 숲으로 가는 길을 열었습니다.');return;
  }
  if(cmd==='recruit'&&Object.hasOwn(companions,value)&&recruit(run,value as CompanionId)){
    if(value==='C01'&&run.flags.includes('refugees'))run.allies.at(-1)!.trust+=12;
    checkpoint();close();notify(companions[value as CompanionId].name+'이(가) 원정에 합류했습니다.');return;
  }
  if(cmd==='evidence'&&obtainEvidence(run,value)){checkpoint();close();notify('증거를 기록했습니다. 동료의 신뢰가 올랐습니다.');return;}
  if(cmd==='shrine'&&mark(run,'shrine')){checkpoint();close();notify('안개 결정을 정화할 방법을 알아냈습니다.');return;}
  if(cmd==='purify'){if(canPurify(run))result('purified');return;}
  if(cmd==='tactic'&&Object.hasOwn(tactics,value)){run.tactic=value as Tactic;checkpoint();close();notify('전술 · '+tactics[run.tactic]);return;}
  if(cmd==='equip'&&(value==='sword'||value==='blade')&&run.bag[value]){run.weapon=value;checkpoint();openPanel('inventory');return;}
  if(cmd==='master'&&run.player.points>0){run.player.points--;run.player.mastery++;checkpoint();openPanel('party');return;}
  if(cmd==='class'&&run.player.level>=3&&!run.player.specialization&&(value==='검투사'||value==='수호기사')){
    run.player.specialization=value;checkpoint();openPanel('party');return;
  }
  if(cmd==='use'&&(value==='potion'||value==='tonic'||value==='salt')){
    if(consume(run,value)){checkpoint();updateHud();if(panel==='inventory')openPanel('inventory');notify(items[value].name+' 사용');}
    else notify('사용할 물품이 없거나 해당 수치가 이미 가득 찼습니다.');
    return;
  }
  if(cmd==='buy'||cmd==='sell'){
    if(panel!=='shop'||!Object.hasOwn(items,value))return;
    if((cmd==='buy'?buy:sell)(run,value as ItemId)){checkpoint();shop();}
    return;
  }
  if(panel!=='camp')return;
  let success=false;
  if(cmd==='craft'&&(value==='blade'||value==='potion'))success=craft(run,value);
  else if(cmd==='upgrade')success=upgrade(run);
  else if(cmd==='rest')success=rest(run);
  else if(cmd==='supplies'&&run.gold>=20){run.gold-=20;run.supplies++;success=true;}
  if(success){checkpoint();camp();updateHud();notify(cmd==='rest'?'원정대가 휴식했습니다.':'정비를 마쳤습니다.');}
}

function bindTouch(){
  const stick=$('stick')!;
  const update=(ev:PointerEvent)=>{
    const box=stick.getBoundingClientRect(),x=(ev.clientX-box.left-box.width/2)/(box.width*.35),y=(ev.clientY-box.top-box.height/2)/(box.height*.35);
    const mag=Math.max(1,Math.hypot(x,y));
    input.stick={x:x/mag,y:y/mag};input.aim=null;
    stick.style.setProperty('--sx',input.stick.x*28+'px');stick.style.setProperty('--sy',input.stick.y*28+'px');
  };
  stick.onpointerdown=e=>{e.preventDefault();stick.setPointerCapture(e.pointerId);update(e);};
  stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))update(e);};
  stick.onlostpointercapture=()=>{input.stick={x:0,y:0};stick.style.setProperty('--sx','0px');stick.style.setProperty('--sy','0px');};
  app.querySelectorAll<HTMLElement>('[data-do^="hold:"]').forEach(b=>{
    b.onpointerdown=e=>{
      e.preventDefault();b.setPointerCapture(e.pointerId);input.aim=null;
      if(b.dataset.do==='hold:attack')input.press=performance.now();
      else input.guard=true;
    };
    b.onpointerup=()=>{if(b.dataset.do==='hold:attack')input.release();else input.guard=false;};
    b.onpointercancel=()=>{if(b.dataset.do==='hold:attack')input.press=null;else input.guard=false;};
  });
  const mount=$('phaser')!;
  mount.oncontextmenu=e=>e.preventDefault();
  mount.onpointermove=e=>{
    if(!panel&&e.pointerType==='mouse'&&world)input.aim=world.scene.screenAim(e.clientX,e.clientY);
  };
  mount.onpointerdown=e=>{
    if(panel||!world||e.pointerType!=='mouse')return;
    e.preventDefault();
    input.aim=world.scene.screenAim(e.clientX,e.clientY);
    if(e.button===0)input.press=performance.now();
    if(e.button===1)world.scene.lockTarget();
    if(e.button===2)input.guard=true;
  };
}
app.addEventListener('click',event=>{
  const target=(event.target as HTMLElement).closest<HTMLElement>('[data-do]');
  if(target?.dataset.do)action(target.dataset.do);
});
let pendingImport:typeof save|null=null;
app.addEventListener('change',async event=>{
  const target=event.target as HTMLInputElement;
  const key=target.dataset.setting as keyof Settings|undefined;
  if(key){
    if(key==='scale'||key==='parryWindow')save.settings[key]=Number(target.value);
    else save.settings[key]=target.checked;
    configure();saveNow();return;
  }
  if(target.id==='import-file'&&target.files?.[0]){
    const file=target.files[0];
    try {
      if(file.size>3_000_000)throw Error('too large');
      const next:unknown=JSON.parse(await file.text());
      if(!validSave(next))throw Error('invalid save');
      pendingImport=next;
      dialogue('저장 파일 가져오기','이 파일의 원정, 기록, 설정으로 현재 저장을 교체합니다.',pick('저장을 교체한다','import-confirm')+pick('취소','close'));
    } catch {notify('지원되는 안개의 너머 저장 파일인지 확인하세요.');}
  }
});
window.addEventListener('pointerup',e=>{
  if(view!=='play'||panel||e.pointerType!=='mouse')return;
  if(e.button===0)input.release();
  if(e.button===2)input.guard=false;
});
window.addEventListener('blur',()=>{
  input.reset();
  if(view==='play'&&!panel&&!transition&&!save.run?.result)openPanel('pause');
});
const keyPanels:Record<string,string>={KeyM:'map',KeyI:'inventory',KeyJ:'quests',KeyC:'tactics',Tab:'party'};
window.addEventListener('keydown',e=>{
  if(e.code==='Escape'){
    e.preventDefault();
    if(panel)close();else if(view==='play'&&!transition)openPanel('pause');return;
  }
  if(panel&&e.code==='Tab'){
    const nodes=Array.from($('overlay')?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([hidden]), select')??[]);
    const index=nodes.indexOf(document.activeElement as HTMLElement);
    if(nodes.length&&(index<0||index===0&&e.shiftKey||index===nodes.length-1&&!e.shiftKey)){
      e.preventDefault();nodes[e.shiftKey?nodes.length-1:0].focus();
    }
    return;
  }
  if(view!=='play'||panel||transition||e.ctrlKey||e.metaKey||e.altKey)return;
  const keys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
  if(keys.includes(e.code)){e.preventDefault();input.keys.add(e.code);return;}
  if(e.repeat)return;
  if(spaceKeys[e.code]){e.preventDefault();input.pending.push(spaceKeys[e.code]);}
  if(keyPanels[e.code]){e.preventDefault();openPanel(keyPanels[e.code]);}
  if(e.code==='KeyG')world?.scene.interact();
  if(e.code==='KeyZ')action('use:potion');
  if(e.code==='KeyX')action('use:tonic');
  if(e.code==='KeyV')action('use:salt');
  if(/^Digit[1-5]$/.test(e.code))world?.scene.companionUltimate(Number(e.code.at(-1))-1);
});
window.addEventListener('keyup',e=>input.keys.delete(e.code));

try{save=await loadSave();}catch{persistProblem=true;}
title();
if(persistProblem)notify('브라우저 저장에 접근할 수 없습니다.');
if(location.protocol!=='file:'&&'serviceWorker' in navigator&&import.meta.env.PROD)void navigator.serviceWorker.register('./sw.js').catch(()=>undefined);
