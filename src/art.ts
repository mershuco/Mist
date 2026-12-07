import {randomSource} from './run.ts';
import type {AreaId} from './content.ts';
type Context = CanvasRenderingContext2D;
type RNG = () => number;
function rect(c:Context,x:number,y:number,w:number,h:number,color:string) {
  c.fillStyle=color;
  c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
}
function poly(c:Context, points:number[][], color:string) {
  c.fillStyle=color;
  c.beginPath();
  points.forEach(([x,y],i)=>i===0?c.moveTo(x,y):c.lineTo(x,y));
  c.closePath();
  c.fill();
}
function sky(c:Context,w:number,h:number,stops:[number,string][]) {
  const fill=c.createLinearGradient(0,0,0,h);
  for (const [position,color] of stops) fill.addColorStop(position,color);
  c.fillStyle=fill;
  c.fillRect(0,0,w,h);
}
function pine(c:Context,x:number,y:number,h:number,r:RNG, colors:string[]) {
  rect(c,x-1,y-h,3,h,colors[0]);
  for (let i=0;i<8;i++) {
    const height=h*(0.09+i*0.099);
    const width=h*(0.075+i*0.024);
    const drift=Math.round((r()-0.5)*width*0.35);
    const top=y-h+height;
    poly(c,[[x+drift,top-h*.12],[x+width+drift,top+h*.22],[x+width*.33,top+h*.19],[x,top+h*.25],[x-width*.97+drift,top+h*.23],[x-width*.59,top+h*.12]],colors[i%colors.length]);
    if (i>2) rect(c,x-width*.62,top+h*.11,width*.52,1,colors[colors.length-1]);
  }
}
export type Block = {x:number;y:number;w:number;h:number};
type Decor = {x:number;y:number;type:'tree'|'house'|'rock'|'wall'|'pillar';variant:number};
const fixed:Record<AreaId,Decor[]> = {
  village:[{x:399,y:267,type:'house',variant:3},{x:591,y:299,type:'house',variant:1},{x:494,y:342,type:'pillar',variant:0},{x:741,y:228,type:'house',variant:1},{x:957,y:516,type:'house',variant:2},{x:506,y:565,type:'house',variant:2},{x:798,y:477,type:'wall',variant:1}],
  forest:[{x:391,y:284,type:'tree',variant:2},{x:552,y:534,type:'tree',variant:2},{x:861,y:302,type:'tree',variant:3},{x:1012,y:561,type:'tree',variant:2}],
  fort:[{x:430,y:289,type:'wall',variant:0},{x:591,y:309,type:'wall',variant:1},{x:750,y:265,type:'pillar',variant:2},{x:890,y:248,type:'wall',variant:3},{x:995,y:288,type:'house',variant:1},{x:689,y:502,type:'wall',variant:2}],
  den:[{x:464,y:311,type:'rock',variant:2},{x:598,y:536,type:'rock',variant:3},{x:730,y:245,type:'rock',variant:4},{x:951,y:249,type:'rock',variant:4},{x:1020,y:535,type:'rock',variant:4}],
  sanctuary:[{x:445,y:287,type:'pillar',variant:1},{x:676,y:289,type:'pillar',variant:1},{x:761,y:307,type:'tree',variant:3},{x:921,y:301,type:'pillar',variant:2}],
  trade:[{x:422,y:269,type:'house',variant:3},{x:630,y:286,type:'house',variant:3},{x:881,y:299,type:'house',variant:3},{x:950,y:552,type:'house',variant:2}]
};
const palettes:Record<AreaId,string[]> = {
  village:['#37463a','#414e3d','#4d5844','#5b5b45','#6c6951','#26362f'],
  forest:['#2b4035','#344738','#43503e','#4f5843','#66634b','#243a33'],
  fort:['#444a42','#4c5046','#5b5d4f','#656355','#746e58','#333c35'],
  den:['#383545','#474052','#50475a','#514d57','#696073','#2b303b'],
  sanctuary:['#394638','#465542','#596449','#5f664a','#747158','#303c32'],
  trade:['#444b3b','#505441','#5c5e47','#646049','#776d51','#384332']
};
const roadY = (x:number) => 385+Math.sin((x-320)*.008)*24+Math.sin(x*.021)*8;
export function drawTerrain(c:Context, area:AreaId, seed:number):{foreground:Decor[];blocks:Block[]} {
  const r=randomSource(seed), palette=palettes[area], w=660,h=385;
  rect(c,0,0,w,h,palette[0]);
  for(let y=0;y<h;y+=4) for(let x=0;x<w;x+=4) {
    const zone=Math.sin(x*.034)+Math.cos(y*.032)+Math.sin((x+y)*.026);
    const road=Math.abs(y-roadY(x*2)*.5)<21 + Math.sin(x*.11)*4+r()*7;
    if(road) rect(c,x,y,4,4,palette[3+(r()>.71?1:0)]);
    else if(zone+r()*2>1.2) rect(c,x,y,4,4,palette[zone+r()>2?2:1]);
  }
  for(let i=0;i<10500;i++){
    const x=r()*w,y=r()*h;
    const onRoad=Math.abs(y-roadY(x*2)*.5)<24;
    if(onRoad) {
      rect(c,x,y,1+r()*4,1,i%5?palette[2]:palette[4]);
    } else {
      const len=1+r()*6;
      rect(c,x,y,len,1,i%2?palette[5]:palette[1]);
      if(i%5===0) {rect(c,x+len*.5,y-2,1,3,palette[2]);rect(c,x+1,y-1,1,1,palette[3]);}
      if(i%73===0) rect(c,x+1,y-3,2,1,area==='den'?'#b193b3':'#a6a073');
    }
  }
  const props=[...fixed[area]];
  for(let i=0;i<117;i++){
    const x=27+r()*1266,y=29+r()*714;
    if (Math.abs(y-roadY(x))<150 && x>215 && x<1144) continue;
    props.push({x,y,type:r()>.18&&area!=='den'?'tree':'rock',variant:1+r()*2});
  }
  props.sort((a,b)=>a.y-b.y);
  const blocks:Block[]=[];
  for(const p of props){
    c.fillStyle='#121e174f';
    c.fillRect(Math.round(p.x*.5-11),Math.round(p.y*.5-4),p.type==='house'?46:25,9);
    const span=p.type==='house'?68:p.type==='wall'?106:p.type==='rock'?22:17;
    const height=p.type==='house'?40:p.type==='wall'?18:12;
    blocks.push({x:p.x-span/2,y:p.y-height,w:span,h:height+7});
  }
  return {foreground:props,blocks};
}
export function drawProp(c:Context,p:Decor,area:AreaId) {
  const {type,variant}=p, r=randomSource((p.x*109+p.y*19)|0);
  const x=70,y=112;
  if(type==='tree'){
    const h=31+variant*10;
    pine(c,x,y,h,r,area==='forest'||area==='sanctuary'?['#26252c','#403c44','#635a60','#504a51']:['#28272c','#403a3d','#645953','#504849']);
    return;
  }
  if(type==='rock'){
    const a=10+variant*3;
    poly(c,[[x-a,y],[x-a-2,y-11],[x-a*.7,y-22],[x+a*.43,y-29],[x+a,y-19],[x+a+2,y-3],[x+a*.4,y+2]],area==='den'?'#494257':'#464f4b');
    poly(c,[[x-a-2,y-11],[x-a*.7,y-22],[x+a*.43,y-29],[x+a,y-19],[x+a*.22,y-13],[x-a*.63,y-12]],area==='den'?'#766781':'#727b65');
    poly(c,[[x+a*.43,y-29],[x+a*.62,y-22],[x+a*.22,y-13],[x+a*.04,y-15]],'#939180');
    return;
  }
  if(type==='house'){
    rect(c,x-23,y-35,46,35,'#454438');rect(c,x+19,y-35,7,35,'#282f27');
    const roof=variant===3?'#6f5a45':'#635241';
    poly(c,[[x-30,y-28],[x-22,y-52],[x+12,y-59],[x+32,y-36],[x+25,y-27]],'#272e28');
    poly(c,[[x-28,y-31],[x-19,y-51],[x+12,y-57],[x+28,y-37],[x+20,y-31]],roof);
    for(let i=0;i<28;i++){
      const dx=r()*41-16,dy=r()*17;
      if(dx<17||dy>6) rect(c,x+dx,y-48+dy,2+r()*6,1,i%2?'#ae8e651e':'#24291b59');
    }
    for(let dx=-21;dx<23;dx+=8) rect(c,x+dx,y-26,2,25,'#292f27');
    rect(c,x-6,y-22,10,22,'#232823');rect(c,x-5,y-20,7,19,'#4c4132');rect(c,x,y-10,1,2,'#be9960');
    rect(c,x+9,y-19,7,9,'#252822');rect(c,x+10,y-18,5,5,variant===3?'#ac854d':'#655f43');
    rect(c,x-18,y-16,6,6,variant===3?'#ad864c':'#3f4535');
    rect(c,x-3,y-1,9,2,'#767363');
    return;
  }
  const width=type==='wall'?57:13, height=type==='wall'?25+variant*3:39+variant*5;
  rect(c,x-width/2,y-height,width,height,'#55594f');
  rect(c,x+width/2-3,y-height,3,height,'#363f36');
  for(let j=0;j<height;j+=5) for(let i=0;i<width-2;i+=7){
    const xb=x-width/2+i;
    rect(c,xb,y-height+j,Math.min(6,width-i-2),3,['#686c5a','#787768','#444a43'][Math.floor(r()*3)]);
  }
  rect(c,x-width/2-2,y-height,width+4,3,'#777a65');
  if(type==='pillar') {rect(c,x-2,y-height+9,4,13,'#373e35');rect(c,x-1,y-height+11,2,5,'#b29962');}
}

export function drawPortrait(c:Context, color:string, kind = 'knight') {
  c.imageSmoothingEnabled=false;
  sky(c,48,48,[[0,'#263731'],[1,'#111916']]);
  for(let i=0;i<48;i+=6)rect(c,1,i,47,1,'#b1a78517');
  poly(c,[[1,47],[5,38],[13,33],[18,31],[30,31],[43,37],[47,47]],'#161c1a');
  poly(c,[[3,47],[9,38],[16,35],[31,34],[43,40],[46,47]],color);
  if(kind==='archer'||kind==='mage'||kind==='healer') {
    poly(c,[[11,35],[12,17],[19,9],[28,8],[36,15],[39,35],[33,38],[14,38]],color);
    rect(c,18,18,15,16,'#a88970');rect(c,20,21,11,15,'#bb9b7d');
    rect(c,17,14,14,6,kind==='mage'?'#784337':'#b4aa90');
    rect(c,21,24,3,2,'#30362b');rect(c,29,24,3,2,'#30362b');
    rect(c,24,31,5,1,'#705849');
  } else {
    poly(c,[[15,34],[13,20],[18,10],[31,9],[36,15],[37,28],[32,36],[21,39]],'#313c3c');
    poly(c,[[15,20],[18,13],[23,10],[32,11],[35,16],[33,21],[25,23],[17,26]],'#90988d');
    rect(c,16,20,21,4,'#b5b8a2');rect(c,20,23,17,3,'#192623');
    rect(c,26,25,8,9,'#5e6967');rect(c,17,27,6,8,'#75817b');
    rect(c,25,34,8,4,'#485651');
  }
  rect(c,2,45,44,2,'#c7ab6b50');
}
