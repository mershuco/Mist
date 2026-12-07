import type {Action} from './content.ts';

export const spaceKeys:Record<string,Action> = {Space:'dodge', KeyQ:'q',KeyE:'e',KeyF:'f',KeyR:'r'};
export class GameInput {
  keys = new Set<string>();
  aim:{x:number;y:number}|null = null;
  stick = {x:0,y:0};
  guard = false;
  press: number|null = null;
  pending:Action[] = [];
  move() {
    const axis=(positive:string[],negative:string[])=> Number(positive.some(k=>this.keys.has(k)))-Number(negative.some(k=>this.keys.has(k)));
    const x=axis(['KeyD','ArrowRight'],['KeyA','ArrowLeft'])+this.stick.x;
    const y=axis(['KeyS','ArrowDown'],['KeyW','ArrowUp'])+this.stick.y;
    const length=Math.max(1,Math.hypot(x,y));
    return {x:x/length,y:y/length};
  }
  release() {
    if(this.press===null)return;
    this.pending.push(performance.now()-this.press>=370?'heavy':'attack');
    this.press=null;
  }
  reset() {
    this.keys.clear();
    this.stick={x:0,y:0};
    this.aim=null;
    this.guard=false;
    this.press=null;
    this.pending=[];
  }
}
