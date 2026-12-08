import Phaser from 'phaser';
import glade from './assets/border-heath.png';
import {areas, attacks, companions, enemies, points, zones, type Action, type EnemyKind, type CompanionId} from './content.ts';
import {add, awardXp, randomSource, type Ally, type Run, type Settings} from './run.ts';
import {drawProp, drawTerrain, type Block} from './art.ts';
import type {GameInput} from './input.ts';

type XY = {x:number;y:number};
type Actor = XY & {view:Phaser.GameObjects.Graphics; facing:number; flash:number};
type Pattern = 'strike'|'charge'|'ring'|'howl';
type Intent = {ends:number; x:number; y:number; angle:number; range:number; pattern:Pattern};
type Foe = Actor & {id:string; kind:EnemyKind; hp:number; maxHp:number; posture:number; phase:number; stun:number; immune:number; next:number; attacks:number; intent?:Intent; summoned?:boolean;imbued?:{mage:Friend;until:number};breakFrom?:Friend; exposed?:{owner:Friend;until:number}};
type Friend = Actor & {member:Ally;next:number;dodgeUntil:number;blockUntil:number};
type Fx = XY & {ttl:number; start:number; color:number; radius:number; angle?:number; arc?:number};
type Missile = XY & {target:Foe; life:number; color:number; damage:number; splash:boolean;owner?:Friend};
type Marker = (typeof points.village)[number] & {used?:boolean};
export type FieldPoint=XY & {label:string;id:string;type:string};
export type PartyCombat={bond:number; links:number; rescues:number; ward:number; heroWard?:number; linkBoost?:number; chargeBoost?:number; overflow?:boolean; pair:(first:string,second:string)=>number; credit?:(id:string,kind:'damage'|'healing'|'protection',amount:number)=>void};
export type Encounter = { guest?:CompanionId; rewardKey?:string; persist?:()=>void; party?:PartyCombat; damageScale?:number; positions?:XY[]; modifiers?:{damage:number;posture:number;stamina:number;mana:number;armor:number;technique:number;parry?:number}; markers?:FieldPoint[];start?:XY; checkpoint?:(x:number,y:number)=>void; opponents:EnemyKind[]; title:string; objective?:string; tint?:number; final?:string; patterns?:Pattern[]; health?:number };
type Hooks = {encounter?:Encounter;experience?:(xp:number,id:string)=>void;sync:()=>void;save:()=>void;notice:(message:string)=>void;result:(result:'lost'|'slain')=>void;interaction:(id:string)=>void};
const clamp=Phaser.Math.Clamp;
const dist=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(a:XY,b:XY)=>Math.atan2(b.y-a.y,b.x-a.x);
const within=(a:XY,b:XY,direction:number,range:number,arc:number)=>dist(a,b)<=range && Math.abs(Phaser.Math.Angle.Wrap(angle(a,b)-direction))<=arc;
const WORLD_W=1320, WORLD_H=770;

export class World extends Phaser.Scene {
  private person!:Actor;
  private effects!:Phaser.GameObjects.Graphics;
  private labels!:Phaser.GameObjects.Graphics;
  private markers:Marker[]=[];
  private foes:Foe[]=[];
  private friends:Friend[]=[];
  private guest?:Ally;
  private projectiles:Missile[]=[];
  private fx:Fx[]=[];
  private blocks:Block[]=[];
  private timeMs=0;
  private lastSync=0;
  private lastAttack=0;
  private combo=0;
  private busy=0;
  private target:Foe|null=null;
  private guardStart=-10000;
  private wasGuarding=false;
  private dash={until:0,safe:0,x:0,y:0};
  private hit?:{at:number;act:Action;facing:number};
  private cooldown:Partial<Record<Action,number>>={};
  private shield=0;
  private rescue?:{friend:Friend;elapsed:number};
  private linkReady=0;
  paused=false;

  constructor(readonly run:Run,private controls:GameInput,private settings:Settings,private hooks:Hooks) {super('World');}
  private get woodland(){return ['village','forest','trade','sanctuary'].includes(this.run.area);}
  preload(){if(this.woodland)this.load.image('border-heath',glade);}
  create() {
    this.game.canvas.setAttribute('aria-label','안개의 너머 전투 화면');
    const texture=this.textures.createCanvas('ground',660,385)!;
    const layout=drawTerrain(texture.context,this.run.area,this.run.seed + Object.keys(areas).indexOf(this.run.area)*739);
    this.blocks=layout.blocks;
    if(this.woodland&&this.textures.exists('border-heath')){
      texture.context.imageSmoothingEnabled=false;
      texture.context.drawImage(this.textures.get('border-heath').getSourceImage() as HTMLImageElement,0,0,660,385);
    }
    texture.refresh();
    this.add.image(0,0,'ground').setOrigin(0).setScale(2).setDepth(-100);
    layout.foreground.forEach((prop,index)=>{
      const key='terrain-'+index;
      const sprite=this.textures.createCanvas(key,140,120)!;
      drawProp(sprite.context,prop,this.run.area);
      sprite.refresh();
      this.add.image(prop.x,prop.y,key).setOrigin(.5,112/120).setScale(2).setDepth(prop.y);
    });
    this.effects=this.add.graphics().setDepth(950);
    this.labels=this.add.graphics().setDepth(960);
    const p=this.run;
    const startingPoint=this.hooks.encounter?.positions?this.freeSpot(p):p;
    this.person={x:startingPoint.x,y:startingPoint.y,facing:0,view:this.add.graphics(),flash:0};
    this.markers=points[p.area].map(m=>({...m}));
    this.markers.push({id:'gate',x:1129,y:391,label:'이동 경로',type:'exit'});
    const r=randomSource(this.run.seed ^ this.run.area.charCodeAt(0)*37);
    if(this.hooks.encounter){
      this.markers=this.hooks.encounter.markers??(this.hooks.encounter.objective?[{id:'survey',label:this.hooks.encounter.objective,type:'story',x:678,y:385}]:[]);
    }
    const pack=this.hooks.encounter?.opponents.map((kind,i)=>({kind,x:610+i*43,y:385+(i%3-1)*36}))??zones[p.area];
    pack.forEach((s,i)=>{
      const id=p.area+'-'+i;
      if(p.defeated.includes(id))return;
      const point=this.hooks.encounter?.positions?.[i]??{x:s.x+(r()-.5)*37,y:s.y+(r()-.5)*34};
      const spawn=this.hooks.encounter?.positions?this.freeSpot(point):point;
      this.spawn(s.kind,id,spawn.x,spawn.y);
    });
    const guest=this.hooks.encounter?.guest;
    if(guest&&p.allies.length<5&&!p.allies.some(member=>member.id===guest)){
      this.guest={id:guest,hp:companions[guest].hp,trust:20,ult:0,state:'active',down:0};
    }
    this.updateFriends();
    this.cameras.main.setBounds(0,0,WORLD_W,WORLD_H);
    this.positionCamera(true);
    this.hooks.sync();
  }
  private spawn(kind:EnemyKind,id:string,x:number,y:number,summoned=false) {
    const data=enemies[kind];
    const hp=kind==='argal'? data.hp+this.run.allies.length*23 : data.hp;
    this.foes.push({id,kind,x,y,maxHp:hp*(this.hooks.encounter?.health??1),hp:hp*(this.hooks.encounter?.health??1),posture:0,phase:1,stun:0,immune:0,next:this.timeMs+500,attacks:0,view:this.add.graphics(),flash:0,facing:Math.PI,summoned});
  }
  screenAim(x:number,y:number) {
    const bounds=this.game.canvas.getBoundingClientRect();
    const cx=(x-bounds.left)*this.scale.width/bounds.width;
    const cy=(y-bounds.top)*this.scale.height/bounds.height;
    return this.cameras.main.getWorldPoint(cx,cy);
  }
  private updateFriends() {
    const members=this.guest?[...this.run.allies,this.guest]:this.run.allies;
    for(const member of members) {
      if(!this.friends.some(friend=>friend.member===member)) {
        const index=this.friends.length;
        const spawn=this.hooks.encounter?.party?this.freeSpot({x:this.person.x-37-index*16,y:this.person.y+(-1)**index*32}):{x:this.person.x-35,y:this.person.y+36};
        this.friends.push({member,...spawn,facing:0,next:0,dodgeUntil:0,blockUntil:0,view:this.add.graphics(),flash:0});
      }
    }
  }
  encounterHealth(){const foes=this.foes.filter(f=>!f.summoned);return foes.length?Math.max(0,Math.ceil(100*foes.reduce((sum,f)=>sum+f.hp,0)/foes.reduce((sum,f)=>sum+f.maxHp,0))):null;}
  getBoss() {return this.foes.find(foe=>foe.kind==='argal'&&foe.hp>0);}
  getCooldowns() {return Object.fromEntries(Object.entries(this.cooldown).map(([act,until])=>[act,Math.max(0,until-this.timeMs)]));}
  getPartyPositions() {return this.friends.filter(f=>f.member.state==='active').map(f=>({x:f.x,y:f.y}));}
  getFoePositions() {return this.foes.filter(f=>f.hp>0).map(f=>({x:f.x,y:f.y}));}
  private markerAvailable(m:Marker) {
    if(m.id==='gate'||m.id==='camp'||m.id==='shop'||m.id==='crystal')return true;
    if(m.id in companions)return !this.run.allies.some(a=>a.id===m.id);
    return !this.run.flags.includes(m.id==='herb'?this.run.area+'-herb':m.id);
  }
  memberMax(member:Ally){return member.maxHp??companions[member.id].hp;}
  getRescueProgress(){return Math.min(100,Math.floor((this.rescue?.elapsed??0)/30));}
  setTactic(tactic:Run['tactic']){
    this.run.tactic=tactic;
    if(tactic==='focus'&&!this.target?.hp)this.target=this.closest(this.person,400)??null;
  }
  private addBond(amount:number){
    const party=this.hooks.encounter?.party;
    if(party&&this.friends.some(f=>f.member.state==='active'))party.bond=Math.min(100,party.bond+amount);
  }
  partyFinish(){
    const party=this.hooks.encounter?.party;
    const active=this.friends.filter(f=>f.member.state==='active');
    const nearby=this.foes.filter(e=>e.hp>0&&dist(e,this.person)<210);
    if(!party||party.bond<100||!active.length||!nearby.length)return false;
    party.bond=0;
    const supporting=active.filter(f=>['guard','healer'].includes(companions[f.member.id].style)).length;
    if(supporting)this.shield=this.timeMs+5000;
    if(active.some(f=>companions[f.member.id].style==='healer')){
      this.run.player.hp=Math.min(this.run.player.maxHp,this.run.player.hp+30);
    }
    this.fx.push({...this.person,ttl:490,start:490,color:0xe9d8a1,radius:210});
    this.hooks.notice(supporting>=active.length/2?'최후의 결속 · 함께 세운 방패':'최후의 결속 · 안개를 가르는 일격');
    for(const foe of nearby)this.injure(foe,28+active.length*13-supporting*4,75);
    return true;
  }
  private rescueTick(dt:number){
    const party=this.hooks.encounter?.party;
    if(!party)return;
    const friend=this.friends.find(f=>f.member.state==='down'&&(f.member.rescues??0)<2&&dist(f,this.person)<=82);
    if(!this.controls.rescue||!friend||this.timeMs<this.dash.until||this.timeMs<this.busy){
      this.rescue=undefined;return;
    }
    if(this.rescue?.friend!==friend)this.rescue={friend,elapsed:0};
    this.rescue.elapsed+=dt*1000;
    if(this.rescue.elapsed<3000)return;
    friend.member.hp=Math.ceil(this.memberMax(friend.member)*.25);
    friend.member.state='active';
    friend.member.down=0;
    friend.member.rescues=(friend.member.rescues??0)+1;
    party.rescues++;
    this.addBond(10);
    this.rescue=undefined;
    this.hooks.notice(companions[friend.member.id].name+' 구조 완료');
  }
  getNearby() {
    if (!this.person) return undefined;
    const rescue=this.friends.find(f=>f.member.state==='down'&&dist(f,this.person)<=82);
    if(rescue)return {label:companions[rescue.member.id].name+' 구조',id:'rescue:'+rescue.member.id};
    return this.markers.filter(m=>this.markerAvailable(m)&&dist(m,this.person)<86).sort((a,b)=>dist(a,this.person)-dist(b,this.person))[0];
  }
  interact() {
    const near=this.getNearby();
    if(!near) {this.hooks.notice('표식에 가까이 다가가세요.');return;}
    if(near.id.startsWith('rescue:')){
      const friend=this.friends.find(f=>near.id==='rescue:'+f.member.id);
      if(this.hooks.encounter?.party){
        this.hooks.notice((friend?.member.rescues??0)>=2?'이 지역의 구조 횟수를 모두 사용했습니다.':'F 또는 조사 버튼을 3초간 누르세요.');
        return;
      }
      if(!friend||this.foes.some(f=>f.hp>0&&dist(friend,f)<75)){
        this.hooks.notice('곁에 있는 적을 먼저 물리치세요.');
        return;
      }
      friend.member.hp=Math.floor(companions[friend.member.id].hp*.4);
      friend.member.state='active';friend.member.down=0;
      friend.member.trust=Math.min(100,friend.member.trust+8);
      this.hooks.save();this.hooks.notice(near.label+' 완료');
      return;
    }
    const threatened=this.foes.some(f=>f.hp>0&&dist(f,this.person)<170);
    if(threatened&&near.id!=='crystal'){
      this.hooks.notice('가까운 적을 먼저 물리치세요.');
      return;
    }
    this.hooks.interaction(near.id);
  }
  lockTarget() {
    if(this.target) {this.target=null;return;}
    this.target=this.closest(this.person,350)??null;
    if(this.target) this.hooks.notice(enemies[this.target.kind].name+' 지정');
  }
  companionUltimate(index:number) {
    const f=index<this.run.allies.length?this.friends[index]:undefined;
    if(!f||f.member.state!=='active'){this.hooks.notice('지휘할 수 있는 동료가 없습니다.');return;}
    if(f.member.ult<100){this.hooks.notice(companions[f.member.id].name+' · 지휘 준비 중');return;}
    const data=companions[f.member.id];
    const range=data.style==='mage'?250:data.style==='melee'||data.style==='special'?150:350;
    if(data.style!=='guard'&&data.style!=='healer'&&!this.closest(f,range)){
      this.hooks.notice('지휘 기술이 닿을 적이 없습니다.');return;
    }
    if(data.style==='healer'&&this.run.player.hp===this.run.player.maxHp&&!this.run.player.corruption&&
      !this.friends.some(ally=>ally.member.state==='active'&&ally.member.hp<this.memberMax(ally.member))){
      this.hooks.notice('회복이 필요한 파티원이 없습니다.');return;
    }
    f.member.ult=0;
    this.hooks.notice(data.ult);
    this.fx.push({...f,ttl:400,start:400,color:data.color,radius:135});
    if(data.style==='guard') {
      this.shield=this.timeMs+5500;
      this.foes.filter(e=>e.hp>0&&dist(f,e)<144).forEach(e=>this.injure(e,25,42,f));
    } else if(data.style==='healer') {
      this.healPlayer(f,60);
      this.run.player.corruption=Math.max(0,this.run.player.corruption-25);
      for(const ally of this.friends)if(ally.member.state==='active')this.healFriend(f,ally,45);
    } else if(data.style==='melee'||data.style==='special'){
      const enemy=this.closest(f,range)!;
      this.injure(enemy,data.style==='melee'?64:50,data.style==='melee'?60:30,f);
      if(data.style==='special'&&enemy.hp>0)enemy.exposed={owner:f,until:this.timeMs+3500};
    } else {
      const center=this.closest(f,range)!;
      this.foes.filter(e=>e.hp>0&&dist(center,e)<(data.style==='mage'?146:100)).forEach(e=>this.injure(e,data.style==='mage'?64:52,30,f));
    }
    this.hooks.sync();
  }
  private closest(origin:XY,range:number) {
    return this.foes.filter(e=>e.hp>0&&dist(e,origin)<range).sort((a,b)=>dist(a,origin)-dist(b,origin))[0];
  }
  private blocked(point:XY){
    return this.blocks.some(b=>point.x>=b.x-6&&point.x<=b.x+b.w+6&&point.y>=b.y-3&&point.y<=b.y+b.h+3);
  }
  private freeSpot(point:XY){
    for(let radius=0;radius<=144;radius+=24){
      for(let spoke=0;spoke<8;spoke++){
        const angle=spoke*Math.PI/4;
        const p={x:point.x+Math.cos(angle)*radius,y:point.y+Math.sin(angle)*radius};
        if(!this.blocked(p)&&p.x>=52&&p.x<=1268&&p.y>=52&&p.y<=718)return p;
      }
    }
    return {x:960,y:385};
  }
  private clearShot(a:XY,b:XY){
    const segments=Math.ceil(dist(a,b)/12);
    for(let i=1;i<segments;i++){
      if(this.blocked({x:a.x+(b.x-a.x)*i/segments,y:a.y+(b.y-a.y)*i/segments}))return false;
    }
    return true;
  }
  private move(actor:Actor,x:number,y:number,isActor=true) {
    const nextX=clamp(actor.x+x,48,WORLD_W-48);
    const nextY=clamp(actor.y+y,48,WORLD_H-48);
    if(!isActor||!this.blocks.some(b=>nextX>=b.x-6&&nextX<=b.x+b.w+6&&actor.y>=b.y-3&&actor.y<=b.y+b.h+3))actor.x=nextX;
    if(!isActor||!this.blocks.some(b=>actor.x>=b.x-6&&actor.x<=b.x+b.w+6&&nextY>=b.y-3&&nextY<=b.y+b.h+3))actor.y=nextY;
  }
  private pursue(actor:Actor,goal:XY,speed:number,dt:number,reverse=false) {
    if(dist(actor,goal)<1)return;
    actor.facing=angle(actor,goal);
    const step=Math.min(speed*dt,dist(actor,goal))*(reverse?-1:1);
    const collision=actor===this.person||Boolean(this.hooks.encounter?.party&&'member' in actor)||Boolean(this.hooks.encounter?.positions);
    const origin={x:actor.x,y:actor.y};
    for(const turn of (collision&&actor!==this.person?[0,Math.PI/3,-Math.PI/3,Math.PI/2,-Math.PI/2]:[0])){
      this.move(actor,Math.cos(actor.facing+turn)*step,Math.sin(actor.facing+turn)*step,collision);
      if(dist(origin,actor)>Math.abs(step)*.25)break;
    }
  }
  private perform(act:Action,dx:number,dy:number) {
    const p=this.run.player, d=attacks[act], now=this.timeMs;
    if(now<this.busy||this.controls.guard||(this.cooldown[act]??0)>now)return;
    if(act==='r'&&p.ult<100){this.hooks.notice('궁극기가 아직 충전되지 않았습니다.');return;}
    const modifiers=this.hooks.encounter?.modifiers;
    const stamina=d.stamina?Math.max(1,d.stamina-(modifiers?.stamina??0)):0;
    const mana=d.mana?Math.max(1,d.mana-(modifiers?.mana??0)):0;
    if(p.stamina<stamina||p.mana<mana){this.hooks.notice('스태미나 또는 마나가 부족합니다.');return;}
    p.stamina-=stamina;
    p.mana-=mana;
    if(act==='r')p.ult=0;
    if(act==='dodge') {
      this.dash={until:now+370,safe:now+240,x:dx||dy?dx:Math.cos(this.person.facing),y:dx||dy?dy:Math.sin(this.person.facing)};
      this.busy=now+370;
    } else {
      this.combo=act==='attack'&&now-this.lastAttack<730?this.combo%3+1:1;
      this.lastAttack=now;
      this.hit={at:now+d.windup,act,facing:this.person.facing};
      this.busy=now+Math.min(d.cooldown,act==='r'?600:410);
    }
    this.cooldown[act]=now+d.cooldown;
  }
  private resolveHit() {
    if(!this.hit||this.hit.at>this.timeMs)return;
    const {facing,act}=this.hit, d=attacks[act], p=this.run.player;
    this.hit=undefined;
    this.fx.push({x:this.person.x,y:this.person.y-5,ttl:230,start:230,color:d.color,radius:d.range,angle:facing,arc:d.arc});
    for(const e of this.foes){
      if(e.hp<=0||!within(this.person,e,facing,d.range+(e.kind==='argal'?16:0),d.arc))continue;
      const combo=act==='attack'? (this.combo-1)*4:0;
      const modifiers=this.hooks.encounter?.modifiers;
      const bonus=act==='attack'||act==='heavy'?modifiers?.damage:act==='r'?0:modifiers?.technique;
      this.injure(e,d.damage+(bonus??0)+combo+(this.run.weapon==='blade'?9:0)+this.run.upgrade*4+p.mastery*3+(p.level-1)*3+(p.specialization==='검투사'?7:0),d.posture+(modifiers?.posture??0));
    }
  }
  private injure(e:Foe,damage:number,posture:number,source?:Friend) {
    if(e.hp<=0||this.run.result)return;
    const d=enemies[e.kind];
    const amount=Math.round(damage*100/(100+d.armor)*(e.stun>this.timeMs?1.28:1));
    this.hooks.encounter?.party?.credit?.(source?.member.id??'P00','damage',Math.min(e.hp,amount));
    e.hp=Math.max(0,e.hp-amount);
    e.flash=this.timeMs+150;
    this.run.player.ult=Math.min(100,this.run.player.ult+Math.max(4,amount*.42));
    if(e.hp===0) {
      e.intent=undefined;
      if(this.target===e)this.target=null;
      if(e.summoned)return;
      this.run.defeated.push(e.id);
      if(this.hooks.experience)this.hooks.experience(d.xp,e.id);
      else {
        const level=this.run.player.level;
        awardXp(this.run,d.xp);
        if(this.run.player.level>level)this.hooks.notice('레벨 '+this.run.player.level+' · 성장 포인트 +1');
      }
      this.run.gold+=d.gold;
      if(e.kind==='guard'||e.kind==='knight')add(this.run,'iron',e.kind==='knight'?2:1);
      if(e.kind==='vine')add(this.run,'herb',1);
      if(!this.hooks.encounter&&e.kind==='argal')this.hooks.result('slain');
      else this.hooks.save();
      return;
    }
    if(e.immune<=this.timeMs){
      e.posture+=posture;
      if(e.posture>=d.posture){
        e.posture=0;e.stun=this.timeMs+1450;e.immune=this.timeMs+3500;e.intent=undefined;
        this.fx.push({x:e.x,y:e.y,ttl:330,start:330,color:0xf6d7a0,radius:43});
      }
    }
  }
  private incoming(e:Foe,t:Intent) {
    const hit=(a:Actor)=>{
      if(t.pattern==='ring'||t.pattern==='howl')return dist(a,t)<t.range;
      if(t.pattern==='charge')return within(t,a,t.angle,t.range,.32)||dist(a,t)<27;
      return within(t,a,t.angle,t.range,.95)||dist(a,t)<24;
    };
    const p=this.run.player, now=this.timeMs;
    let damage=Math.round((enemies[e.kind].damage+(e.phase-1)*4)*(this.hooks.encounter?.damageScale??1));
    if(t.pattern==='ring')damage+=7;
    const baseDamage=damage;
    if(hit(this.person)&&now>=this.dash.safe&&t.pattern!=='howl') {
      const facing=within(this.person,t,this.person.facing,600,1.35);
      if(facing&&this.controls.guard&&t.pattern==='strike'&&now-this.guardStart<=this.settings.parryWindow) {
        this.addBond(2);
        p.stamina=Math.min(100,p.stamina+(this.hooks.encounter?.modifiers?.parry??0));
        this.injure(e,14,82);
        this.hooks.notice('패링 · 적의 자세를 무너뜨렸습니다.');
        this.fx.push({x:this.person.x,y:this.person.y,ttl:270,start:270,color:0xb3e2d1,radius:65});
      } else {
        if(facing&&this.controls.guard) {
          if(p.stamina>=Math.ceil(damage*.55)){
            p.stamina-=Math.ceil(damage*.55);
            damage=Math.max(0,Math.round(damage*(p.specialization==='수호기사'?.13:.26))-(this.hooks.encounter?.modifiers?.armor??0));
          } else {
            p.stamina=0;this.busy=now+700;this.hooks.notice('방어가 무너졌습니다.');
          }
        }
        if(now<this.shield)damage=Math.ceil(damage*.43);
        damage=Math.ceil(damage*(1-(this.hooks.encounter?.party?.heroWard??0)));
        const protector=this.friends.find(f=>f.member.state==='active'&&f.blockUntil>now&&dist(f,this.person)<80);
        if(protector&&damage>0){
          const reduced=Math.floor(damage*.35);
          damage-=reduced;
          this.hooks.encounter?.party?.credit?.(protector.member.id,'protection',reduced);
          this.addBond(3);
        }
        if(damage>0&&this.rescue){this.controls.rescue=false;this.rescue=undefined;}
        if(p.corruption>=70)damage=Math.ceil(damage*1.18);
        p.hp=Math.max(0,p.hp-damage);
        this.person.flash=now+220;
        if(!this.settings.reducedMotion)this.cameras.main.shake(110,.003);
        if(!p.hp) {this.hooks.result('lost');return;}
      }
    }
    if(t.pattern!=='howl')for(const f of this.friends){
      if(f.member.state==='active'&&hit(f)&&now>=f.dodgeUntil){
        const blocks=companions[f.member.id].style==='guard'||now<this.shield;
        f.member.hp=Math.max(0,f.member.hp-Math.ceil(baseDamage*(blocks?.55:.83)*(1-(this.hooks.encounter?.party?.ward??0))));
        f.flash=now+170;
        if(!f.member.hp){f.member.state='down';f.member.down=this.hooks.encounter?.party?20000:22000;this.hooks.notice(companions[f.member.id].name+' 전투 불능');this.hooks.save();}
      }
    }
  }
  private enemyTick(e:Foe,dt:number) {
    if(e.hp<=0)return;
    const now=this.timeMs, d=enemies[e.kind], boss=e.kind==='argal'||Boolean(this.hooks.encounter?.final&&!e.summoned);
    if(e.stun>now)return;
    if(e.intent) {
      const t=e.intent;
      if(t.ends<=now) {
        this.incoming(e,t);
        if(t.pattern==='charge'){e.x=clamp(e.x+Math.cos(t.angle)*t.range*.64,48,WORLD_W-48);e.y=clamp(e.y+Math.sin(t.angle)*t.range*.64,48,WORLD_H-48);}
        if(t.pattern==='howl'&&this.foes.filter(f=>f.summoned&&f.hp>0).length<2)for(let i=0;i<2;i++)this.spawn('wolf','shadow-'+e.attacks+'-'+i,e.x-30+i*74,e.y+55,true);
        this.fx.push({x:e.x,y:e.y,ttl:235,start:235,color:boss?0xcf8e98:0xc58971,radius:t.pattern==='ring'?t.range:43});
        e.intent=undefined;e.next=now+Math.max(400,d.recovery-(e.phase-1)*90);
      }
      return;
    }
    if(e.next>now&&e.attacks>0)return;
    const others=this.friends.filter(f=>f.member.state==='active');
    const guard=others.find(f=>companions[f.member.id].style==='guard'&&dist(e,f)<155);
    const goal=guard??[this.person,...others].sort((a,b)=>dist(e,a)-dist(e,b))[0];
    const gap=dist(e,goal), phase=e.hp/e.maxHp;
    const aggro=boss?400:238;
    if(gap>aggro)return;
    if(boss){
      const nextPhase=phase<=.35?3:phase<=.7?2:1;
      if(nextPhase>e.phase){e.phase=nextPhase;this.hooks.notice(this.hooks.encounter?.final?'심장 공명 '+nextPhase+'단계':(this.hooks.encounter?.title??'아르갈')+' · '+(nextPhase===2?'안개의 포효':'월식의 격노'));}
    }
    const sequence=e.attacks%5;
    const script=this.hooks.encounter?.patterns;
    const move:Pattern=script?.length&&!e.summoned?script[(e.attacks+e.phase-1)%script.length]:boss?(e.phase>=2&&sequence===3?'howl':e.phase>=2&&sequence===4?'ring':sequence===1?'charge':'strike'):e.kind==='boar'?'charge':e.kind==='vine'?'ring':'strike';
    const range=move==='charge'?(boss?200:d.range):move==='ring'?(boss?161:d.range):move==='howl'?180:d.range+13;
    e.facing=angle(e,goal);
    if(gap>range*(move==='charge'?.84:.88)){
      this.pursue(e,goal,d.speed*(1+(e.phase-1)*.11),dt);
      return;
    }
    if(now>=e.next){
      e.intent={x:e.x,y:e.y,range,ends:now+d.windup-(e.phase-1)*55+(move==='ring'?180:0),angle:e.facing,pattern:move};
      e.attacks++;
    }
  }
  private healPlayer(healer:Friend,amount:number){
    const p=this.run.player;
    const healed=Math.min(amount,p.maxHp-p.hp);
    p.hp+=healed;
    if(healed<amount&&this.hooks.encounter?.party?.overflow)this.shield=Math.max(this.shield,this.timeMs+3000);
    this.hooks.encounter?.party?.credit?.(healer.member.id,'healing',healed);
  }
  private healFriend(healer:Friend,target:Friend,amount:number){
    const healed=Math.min(amount,this.memberMax(target.member)-target.member.hp);
    target.member.hp+=healed;
    this.hooks.encounter?.party?.credit?.(healer.member.id,'healing',healed);
  }
  private friendTick(f:Friend,i:number,dt:number) {
    const a=f.member,c=companions[a.id],now=this.timeMs;
    if(a.state==='dead')return;
    if(a.state==='down'){
      a.down=Math.max(0,a.down-dt*1000);
      if(a.down===0){a.state='dead';this.hooks.notice(c.name+(this.hooks.encounter?.party?' · 부상으로 원정 이탈':'이(가) 원정에서 숨을 거두었습니다.'));this.hooks.save();}
      return;
    }
    const party=this.hooks.encounter?.party;
    if(!party||this.foes.some(e=>e.hp>0))a.ult=Math.min(100,a.ult+dt*6*(party?.chargeBoost??1));
    if(party){
      const danger=this.foes.find(e=>e.intent&&e.intent.ends-now<enemies[e.kind].windup-(160+i*32)&&
        (e.intent.pattern==='ring'?dist(e.intent,f)<e.intent.range:
         e.intent.pattern!=='howl'&&within(e.intent,f,e.intent.angle,e.intent.range,e.intent.pattern==='charge'?.35:1)));
      if(danger?.intent){
        if(c.style==='guard'){
          f.blockUntil=danger.intent.ends+120;
          if(dist(f,this.person)>46)this.pursue(f,this.person,190,dt);
        }else{
          if(f.dodgeUntil<=now&&f.next<=now){
            f.dodgeUntil=now+230;
            f.next=now+1150;
          }
          this.pursue(f,danger,210,dt,true);
        }
        return;
      }
    }
    const p=this.person;
    const tactic=this.run.tactic;
    const offset=c.style==='guard'&&tactic!=='retreat'?32:-44;
    const follow={x:p.x+offset-Math.floor(i/2)*29,y:p.y+(-1)**i*(tactic==='spread'?99:43)};
    const focus=this.target?.hp?this.target:this.closest(p,350);
    const goal=tactic==='focus'?focus:this.closest(f,241)??focus;
    if(party&&c.style==='healer'&&goal&&f.next<=now){
      const injured=this.friends.filter(ally=>ally!==f&&ally.member.state==='active'&&dist(f,ally)<200)
        .sort((first,second)=>first.member.hp/this.memberMax(first.member)-second.member.hp/this.memberMax(second.member))[0];
      if(injured&&injured.member.hp<this.memberMax(injured.member)*.62){
        this.healFriend(f,injured,26);
        f.next=now+4200;this.addBond(3);
        this.fx.push({...injured,ttl:350,start:350,color:c.color,radius:45});
        return;
      }
    }
    if((!party||goal)&&c.style==='healer'&&f.next<=now&&dist(f,p)<220&&this.run.player.hp<this.run.player.maxHp*.77){
      this.healPlayer(f,24);
      this.fx.push({x:p.x,y:p.y,ttl:450,start:450,color:c.color,radius:43});
      f.next=now+3500;this.addBond(3);
      return;
    }
    if(!goal||dist(f,p)>252||tactic==='retreat'||tactic==='rally'){
      if(dist(f,follow)>14)this.pursue(f,follow,165,dt);
      return;
    }
    if(goal.intent?.pattern==='ring'&&dist(f,goal)<goal.intent.range+12) {
      this.pursue(f,goal,170,dt,true);
      return;
    }
    const melee=c.style==='guard'||c.style==='melee'||c.style==='special';
    const range=c.style==='guard'?66:melee?61:c.style==='mage'?150:189;
    const gap=dist(f,goal);
    if(tactic==='guard'&&dist(p,goal)>130){if(dist(f,follow)>14)this.pursue(f,follow,146,dt);return;}
    if(gap>range){
      const flank=c.style==='special'&&gap<160?52:tactic==='spread'?52:0;
      this.pursue(f,{x:goal.x,y:goal.y+(-1)**i*flank},c.style==='special'?168:148,dt);
    }else if(!melee&&party&&!this.clearShot(f,goal)){
      const flank={x:f.x+Math.cos(f.facing+Math.PI/2)*65,y:f.y+Math.sin(f.facing+Math.PI/2)*65};
      this.pursue(f,flank,155,dt);
      return;
    }else if(!melee&&gap<87)this.pursue(f,goal,138,dt,true);
    if(gap<=range+12&&f.next<=now){
      f.next=now+(c.style==='mage'?1290:c.style==='healer'?1750:930);
      f.facing=angle(f,goal);
      if(melee){
        const previous=goal.stun;
        this.injure(goal,c.style==='melee'?23:17,c.style==='guard'?23:14,f);
        if(c.style==='special'&&goal.hp>0)goal.exposed={owner:f,until:now+2000};
        if(goal.hp>0&&goal.breakFrom&&goal.breakFrom!==f&&goal.stun>now){
          this.comboStrike(goal,goal.breakFrom,f,'협동 돌진',24);goal.breakFrom=undefined;
        }
        if(goal.hp>0&&goal.stun>previous&&c.style==='guard')goal.breakFrom=f;
        this.fx.push({x:f.x,y:f.y,ttl:180,start:180,color:c.color,radius:63,angle:f.facing,arc:1.1});
      } else if(!party||this.clearShot(f,goal))this.projectiles.push({owner:f,x:f.x,y:f.y-8,target:goal,life:900,color:c.color,damage:c.style==='mage'?20:c.style==='archer'?19:10,splash:c.style==='mage'});
    }
  }
  private comboStrike(enemy:Foe,first:Friend,second:Friend,label:string,damage:number){
    const party=this.hooks.encounter?.party;
    if(!party||this.linkReady>this.timeMs||first.member.state!=='active'||second.member.state!=='active')return;
    this.linkReady=this.timeMs+2400;
    party.links++;
    const bond=party.pair(first.member.id,second.member.id);
    this.addBond(bond>=60?8:5);
    this.hooks.notice(companions[first.member.id].name+' · '+companions[second.member.id].name+' / '+label);
    this.fx.push({...enemy,ttl:390,start:390,color:0xc7acf6,radius:75});
    this.injure(enemy,(damage+(bond>=60?8:0))*(party.linkBoost??1),30,second);
  }
  update(_time:number,delta:number) {
    if(this.paused||this.run.result||!this.person)return;
    const dt=Math.min(delta,48)/1000,p=this.run.player,hero=this.person;
    this.timeMs+=dt*1000;this.run.elapsed+=dt*1000;
    this.updateFriends();
    const move=this.controls.move();
    const aim=this.controls.aim;
    const goal=this.target??(!aim&&this.settings.aimAssist?this.closest(hero,190):null);
    if(aim||goal)hero.facing=angle(hero,goal??aim!);
    else if(move.x||move.y)hero.facing=Math.atan2(move.y,move.x);
    if(this.controls.guard&&!this.wasGuarding)this.guardStart=this.timeMs;
    this.wasGuarding=this.controls.guard;
    const act=this.controls.pending.shift();
    if(act)this.perform(act,move.x,move.y);
    if(this.dash.until>this.timeMs)this.move(hero,this.dash.x*310*dt,this.dash.y*310*dt);
    else {
      const speed=this.controls.guard?67:this.busy>this.timeMs?82:185;
      this.move(hero,move.x*speed*dt,move.y*speed*dt);
    }
    const threat=this.closest(hero,255);
    if(!this.controls.guard&&this.timeMs>=this.busy)p.stamina=Math.min(100,p.stamina+(threat?19:32)*dt);
    p.mana=Math.min(60,p.mana+(threat?.85:3.7)*dt);
    p.corruption=clamp(p.corruption+(areas[this.run.area].mist>50?(threat?.47:.16):-.29)*dt,0,100);
    this.run.x=hero.x;this.run.y=hero.y;
    this.rescueTick(dt);
    this.resolveHit();
    const remaining=this.foes.some(e=>e.hp>0&&!e.summoned);
    for(const e of [...this.foes]){
      if(this.run.result)break;
      if(!remaining&&e.summoned)e.hp=0;
      else this.enemyTick(e,dt);
    }
    if(this.run.result)return;
    for(let i=0;i<this.friends.length;i++)this.friendTick(this.friends[i],i,dt);
    for(const m of this.projectiles){
      m.life-=dt*1000;
      if(m.life<=0||m.target.hp<=0){m.life=0;continue;}
      if(this.hooks.encounter?.party&&this.blocked(m)){m.life=0;continue;}
      if(dist(m,m.target)<16){
        if(m.splash&&m.owner)m.target.imbued={mage:m.owner,until:this.timeMs+2200};
        const imbuement=m.target.imbued;
        if(m.owner&&companions[m.owner.member.id].style==='archer'&&imbuement&&imbuement.until>this.timeMs){
          this.comboStrike(m.target,imbuement.mage,m.owner,'원소 관통',28);m.target.imbued=undefined;
        }
        const exposed=m.target.exposed;
        if(m.owner&&companions[m.owner.member.id].style==='archer'&&exposed&&exposed.until>this.timeMs){
          this.comboStrike(m.target,exposed.owner,m.owner,'표식 집중 사격',26);m.target.exposed=undefined;
        }
        this.injure(m.target,m.damage,7,m.owner);
        if(m.splash)this.foes.filter(e=>e!==m.target&&e.hp>0&&dist(m,e)<60).forEach(e=>this.injure(e,11,5,m.owner));
        this.fx.push({x:m.x,y:m.y,ttl:190,start:190,color:m.color,radius:m.splash?43:19});
        m.life=0;
      } else {
        const a=angle(m,m.target);m.x+=Math.cos(a)*370*dt;m.y+=Math.sin(a)*370*dt;
      }
    }
    if(this.hooks.encounter?.opponents.length&&this.foes.every(foe=>foe.hp<=0||foe.summoned)&&!this.friends.some(f=>f.member.state==='down')){
      this.hooks.result('slain');
      return;
    }
    this.projectiles=this.projectiles.filter(m=>m.life>0);
    this.fx=this.fx.filter(v=>(v.ttl-=dt*1000)>0);
    if(this.foes.some(e=>e.summoned&&e.hp<=0)){
      this.foes=this.foes.filter(e=>{if(e.summoned&&e.hp<=0){e.view.destroy();return false;}return true;});
    }
    this.positionCamera();
    this.renderWorld(Boolean(move.x||move.y));
    if(this.timeMs-this.lastSync>100){this.lastSync=this.timeMs;this.hooks.sync();}
  }
  private positionCamera(snap=false) {
    const camera=this.cameras.main;
    const zoom=Math.max(camera.width/1080,camera.height/615);
    if(!zoom)return;
    camera.setZoom(zoom);
    const halfWidth=camera.width/(2*zoom),halfHeight=camera.height/(2*zoom);
    const centerX=clamp(this.person.x+halfWidth*.13,halfWidth,WORLD_W-halfWidth);
    const centerY=clamp(this.person.y-halfHeight*.06,halfHeight,WORLD_H-halfHeight);
    const targetX=centerX-camera.width*.5,targetY=centerY-camera.height*.5;
    camera.setScroll(Phaser.Math.Linear(camera.scrollX,targetX,snap?1:.1),Phaser.Math.Linear(camera.scrollY,targetY,snap?1:.1));
  }
  private renderWorld(moving:boolean) {
    const now=this.timeMs,g=this.effects.clear(), l=this.labels.clear();
    const color=Number.parseInt(this.run.player.tint.slice(1),16);
    this.drawHuman(this.person,color,true,moving);
    if(this.controls.guard) {
      const p=this.person,a=p.facing;
      g.lineStyle(3,0x96c8bb,.85).beginPath().arc(p.x,p.y-9,26,a-.85,a+.85).strokePath();
    }
    for(const f of this.friends) {
      if(f.member.state==='dead'){f.view.clear();continue;}
      this.drawHuman(f,companions[f.member.id].color,false,false,f.member.state==='down');
    }
    for(const e of this.foes) {
      const v=e.view.clear().setDepth(e.y);
      if(e.hp<=0){
        v.fillStyle(0x252b27,.8).fillEllipse(e.x,e.y,24,12);
        v.fillStyle(0x6e6470,.6).fillRect(e.x-7,e.y-3,11,4);
        continue;
      }
      const d=enemies[e.kind];
      if(this.hooks.encounter?.final==='F06'&&!e.summoned){
        const x=Math.round(e.x),y=Math.round(e.y),col=[0xbc99cb,0xd7af62,0x80c8af,0xb8dae4][e.attacks%4];
        v.fillStyle(0x151f24).fillEllipse(x,y+2,70,18);
        v.fillStyle(0x687d83).fillRect(x-18,y-48,36,34).fillRect(x-10,y-58,20,54);
        v.fillStyle(0x273138).fillRect(x-14,y-42,28,21);
        v.fillStyle(e.flash>now?0xffffff:col).fillRect(x-8,y-40,16,16);
        for(let i=0;i<4;i++){const a=now/1100+i*Math.PI/2;v.fillStyle(col).fillRect(x+Math.round(Math.cos(a)*33)-4,y-30+Math.round(Math.sin(a)*16),8,7);}
      }else if(e.kind==='guard'||e.kind==='knight')this.drawHuman(e,this.hooks.encounter?.tint??d.color,false,e.intent===undefined);
      else {
        const size=e.kind==='argal'?1.96:1, flip=Math.cos(e.facing)>=0?1:-1, x=e.x,y=e.y;
        v.fillStyle(0x101612,.5).fillEllipse(x,y+1,41*size,14*size);
        const rr=(dx:number,dy:number,w:number,h:number,col:number)=>v.fillStyle(col).fillRect(x+(flip>0?dx:-dx-w)*size,y+dy*size,w*size,h*size);
        const body=e.flash>now?0xe3c7b0:this.hooks.encounter?.tint??d.color;
        if(e.kind==='vine'){
          rr(-12,-10,24,10,0x354431);rr(-6,-26,12,25,body);rr(-15,-18,7,12,0x69744d);rr(8,-22,9,12,0x76745c);rr(-3,-24,6,10,0xbd91ad);
        } else {
          rr(-14,-11,4,10,0x45464a);rr(4,-10,4,10,0x42454a);
          rr(-20,-17,6,5,0x4f5351);rr(-15,-19,25,12,0x424740);rr(-13,-20,23,10,body);
          rr(7,-24,12,13,body);rr(14,-17,12,6,body);rr(17,-14,9,4,0x5a5b5c);
          rr(8,-28,5,6,body);rr(15,-26,3,5,body);rr(17,-20,3,2,0xdfa566);
          rr(-3,-22,5,9,e.kind==='boar'?0x4d4035:0x9d79ad);rr(2,-20,3,4,0xd0a7d3);
          rr(-10,-11,4,10,body);rr(10,-11,4,10,body);
        }
      }
      if(this.target===e) l.lineStyle(1,0xe4c38b,.85).strokeEllipse(e.x,e.y+2,49,15);
      if(e.kind!=='argal'&&e.hp<e.maxHp) l.fillStyle(0x15191a,.94).fillRect(e.x-20,e.y-43,40,4).fillStyle(0xc68175).fillRect(e.x-20,e.y-43,40*e.hp/e.maxHp,3);
      const t=e.intent;
      if(t){
        const col=t.pattern==='howl'?0xba97cc:t.pattern==='strike'?0xe2ac77:0xe67e76;
        const alpha=.14+.1*Math.sin(now/48);
        l.fillStyle(col,.10+alpha).lineStyle(2,col,.75);
        if(t.pattern==='ring'||t.pattern==='howl')l.fillCircle(t.x,t.y,t.range).strokeCircle(t.x,t.y,t.range);
        else{
          const arc=t.pattern==='charge'?.32:.95;
          l.beginPath().moveTo(t.x,t.y).arc(t.x,t.y,t.range,t.angle-arc,t.angle+arc).closePath().fillPath().strokePath();
        }
      }
    }
    for(const m of this.markers)if(this.markerAvailable(m)){
      const c=m.type==='exit'?0xdaba77:m.type==='camp'?0xe79a63:m.type==='person'?0xaac4a3:0xe1bc81;
      if(m.type==='person'){
        const name=m.id as keyof typeof companions;
        const v=l.setDepth(960);
        v.fillStyle(0x131c19,.7).fillEllipse(m.x,m.y+2,29,10);
        v.fillStyle(companions[name]?.color??0xb19b68).fillRect(m.x-8,m.y-20,16,17).fillStyle(0xbba98b).fillRect(m.x-5,m.y-29,10,11);
      }
      if(this.hooks.encounter?.markers&&m.type==='exit'){
        l.fillStyle(0x29252b).fillRect(m.x-3,m.y-25,6,25);
        l.fillStyle(0x755a48).fillRect(m.x-15,m.y-24,28,8);
        l.fillStyle(0xaa8763).fillRect(m.x-15,m.y-24,26,2);
      }
      if(m.type==='camp'){
        l.fillStyle(0x2f3029).fillEllipse(m.x,m.y,44,17);
        l.fillStyle(0xc77843).fillTriangle(m.x-8,m.y,m.x+3,m.y-14-Math.sin(now/70)*4,m.x+8,m.y);
        l.fillStyle(0xf1c586).fillTriangle(m.x-4,m.y,m.x+1,m.y-9,m.x+5,m.y);
      }
      if(m.id==='crystal'){
        l.fillStyle(0x503d62).fillEllipse(m.x,m.y+2,44,18);
        l.fillStyle(0xa77cbb).fillTriangle(m.x-10,m.y,m.x+1,m.y-32,m.x+11,m.y);
        l.fillStyle(0xd0a9dc).fillTriangle(m.x-3,m.y-2,m.x+1,m.y-32,m.x+9,m.y-3);
      }
      const y=m.y-(m.type==='person'||m.id==='crystal'?45:19)-(this.settings.reducedMotion?0:Math.sin(now/205)*3);
      l.fillStyle(0x161e18,.95).fillPoints([{x:m.x,y:y-9},{x:m.x+9,y},{x:m.x,y:y+9},{x:m.x-9,y}],true);
      l.lineStyle(1.5,c,.9).strokePoints([{x:m.x,y:y-9},{x:m.x+9,y},{x:m.x,y:y+9},{x:m.x-9,y}],true);
      l.fillStyle(c).fillCircle(m.x,y,2);
    }
    for(const fx of this.fx){
      const alpha=fx.ttl/fx.start;
      g.lineStyle(fx.arc?4:2,fx.color,alpha*.87);
      if(fx.arc!==undefined&&fx.angle!==undefined){
        g.beginPath().arc(fx.x,fx.y,fx.radius*.81,fx.angle-fx.arc,fx.angle+fx.arc).strokePath();
        g.lineStyle(10,fx.color,alpha*.2).beginPath().arc(fx.x,fx.y,fx.radius*.73,fx.angle-fx.arc,fx.angle+fx.arc).strokePath();
      }else g.strokeCircle(fx.x,fx.y,fx.radius*(1-alpha*.62));
    }
    for(const p of this.projectiles)g.fillStyle(p.color).fillCircle(p.x,p.y,p.splash?6:3);
    if(!this.settings.reducedMotion) {
      g.fillStyle(0xc0bfa2,.28);
      for(let i=0;i<65;i++){
        const x=(i*129.713+now*.014)%WORLD_W,y=(i*67.14+Math.sin(now*.0008+i)*13+WORLD_H)%WORLD_H;
        g.fillRect(x,y,i%5===0?3:1,i%5===0?2:1);
      }
    }
  }
  private drawHuman(a:Actor,color:number,player:boolean,moving:boolean,down=false) {
    const g=a.view.clear().setDepth(a.y);
    const x=Math.round(a.x),y=Math.round(a.y),s=player?1.19:1;
    if(down){g.fillStyle(0x172119).fillEllipse(x,y,32,12).fillStyle(color).fillRect(x-11,y-7,23,7);return;}
    const step=moving&&!this.settings.reducedMotion?Math.round(Math.sin(this.timeMs/71)*2.4):0;
    const light=a.flash>this.timeMs?0xecc7a5:color;
    const r=(dx:number,dy:number,w:number,h:number,c:number)=>g.fillStyle(c).fillRect(x+dx*s,y+dy*s,w*s,h*s);
    g.fillStyle(0x101915,.56).fillEllipse(x,y+1,36*s,13*s);
    r(-9,-13,6,13+step,0x252d30);r(3,-13,6,13-step,0x252d30);
    r(-10,-5+step,6,4,0x929791);r(4,-5-step,6,4,0x747e7b);
    r(-12,-25,24,20,0x222c2b);r(-13,-26,25,15,light);
    r(-8,-25,13,15,player?0x657478:0x404a44);r(-8,-24,12,3,0xb7b9a6);
    r(-9,-14,18,3,0x665645);r(-2,-14,4,3,0xbea777);
    r(-8,-39,16,12,0x323d3b);r(-6,-39,13,4,0xa3a79b);
    r(-8,-34,17,4,0x7b8888);r(-4,-33,12,3,0x262e2e);
    r(0,-29,7,3,0xa89a82);
    if(player){
      r(-18,-24,10,13,0x303d40);r(-17,-23,8,10,0x71837b);r(-14,-22,2,8,0xbba77d);
      const a0=a.facing;const hx=x+Math.cos(a0)*13,hy=y-17+Math.sin(a0)*11;
      g.lineStyle(3,0xa9b5ad).lineBetween(hx,hy,hx+Math.cos(a0)*22,hy+Math.sin(a0)*22);
      g.lineStyle(3,0xc09d65).lineBetween(hx-Math.sin(a0)*4,hy+Math.cos(a0)*4,hx+Math.sin(a0)*4,hy-Math.cos(a0)*4);
    }
  }
}

export function makeGame(mount:HTMLElement,run:Run,input:GameInput,settings:Settings,hooks:Hooks) {
  const scene=new World(run,input,settings,hooks);
  const game=new Phaser.Game({
    type:Phaser.CANVAS,parent:mount,width:960,height:540,
    backgroundColor:'#28372d',pixelArt:true,antialias:false,roundPixels:true,
    scale:{mode:Phaser.Scale.RESIZE,width:960,height:540},
    render:{powerPreference:'low-power'},
    scene
  });
  return {game,scene};
}
