import {growthLevel,growthOffers,initGrowth,takeGrowth} from './growth';
import type {State} from './story';

export function showGrowth(root:HTMLElement,state:State,onChoice:()=>void,art?:string){
  const offers=growthOffers(state);
  if(!offers.length)return false;
  const growth=initGrowth(state);
  const title=growth.path?'전투 강화 · Lv. '+(growthLevel(growth)+1):'전문화 선택';
  root.innerHTML=`<section class="growth-screen" aria-labelledby="growth-title">
    ${art?`<div class="growth-backdrop" style="background-image:url(${art})"></div>`:''}
    <section class="growth-panel">
      <div class="growth-heading">
        <h1 id="growth-title" tabindex="-1">${title}</h1>
        <p>${growth.path?'이번 원정에서 사용할 강화 하나를 고르세요.':'이번 원정에서 걸어갈 전투의 길을 고르세요.'}</p>
      </div>
      <div class="growth-cards">${offers.map(card=>`<button type="button" data-growth="${card.id}" class="growth-card ${card.path}">
        <span class="growth-category">${card.category} · ${card.rarity}</span>
        <span class="growth-symbol" aria-hidden="true">${card.symbol}</span>
        <strong>${card.title}</strong>
        <span class="growth-description">${card.description}${card.cap&&card.cap>1?' · '+card.stacks+'/'+card.cap:''}</span>
      </button>`).join('')}</div>
    </section>
  </section>`;
  root.querySelector<HTMLElement>('#growth-title')!.focus();
  for(const button of root.querySelectorAll<HTMLButtonElement>('[data-growth]')){
    button.onclick=()=>{if(takeGrowth(state,button.dataset.growth!))onChoice();};
  }
  return true;
}
