import type {Action} from './content.ts';

export const spaceKeys:Record<string,Action> = {Space:'dodge', KeyQ:'q',KeyE:'e',KeyF:'f',KeyR:'r'};
export class GameInput {
  keys = new Set<string>();
  aim:{x:number;y:number}|null = null;
  stick = {x:0,y:0};
  guard = false;
  rescue = false;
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
    this.rescue=false;
    this.press=null;
    this.pending=[];
  }
}

export function bindJoystick(element: HTMLElement, input: GameInput, signal?: AbortSignal) {
  let activePointer: number | null = null;
  const options = {signal};

  const reset = () => {
    const pointer = activePointer;
    activePointer = null;
    input.stick = {x: 0, y: 0};
    element.style.removeProperty('--sx');
    element.style.removeProperty('--sy');
    if (pointer !== null && element.hasPointerCapture(pointer)) {
      element.releasePointerCapture(pointer);
    }
  };

  const update = (event: PointerEvent) => {
    const bounds = element.getBoundingClientRect();
    const radius = Math.min(bounds.width, bounds.height) * 0.32;
    const x = (event.clientX - bounds.left - bounds.width / 2) / radius;
    const y = (event.clientY - bounds.top - bounds.height / 2) / radius;
    const distance = Math.hypot(x, y);
    const scale = Math.max(0, Math.min(1, (distance - 0.12) / 0.88)) / (distance || 1);
    input.stick = {x: x * scale, y: y * scale};
    input.aim = null;
    element.style.setProperty('--sx', input.stick.x * radius + 'px');
    element.style.setProperty('--sy', input.stick.y * radius + 'px');
  };

  element.addEventListener('pointerdown', event => {
    if (activePointer !== null || event.button !== 0) return;
    event.preventDefault();
    activePointer = event.pointerId;
    element.setPointerCapture(event.pointerId);
    update(event);
  }, options);
  element.addEventListener('pointermove', event => {
    if (event.pointerId === activePointer) update(event);
  }, options);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    element.addEventListener(type, event => {
      if ((event as PointerEvent).pointerId === activePointer) reset();
    }, options);
  }
  signal?.addEventListener('abort', reset, {once: true});
  return reset;
}
