/** R04 panel registry and presentation only. Existing nodes/handlers own actions. */
import {observeScrollEdges} from './casual-ui';
export const releasePanels=[
 ['learn-rule','C','active'],['settings','C','active'],['level-picker','C','qa'],['inspect-dialog','C','active'],
 ['result','B','active'],['bonus-offer','A','active'],['helpers','A','active'],['coins-dialog','A','active'],
 ['campaign-lives','A','active'],['campaign-liveops','B','retained'],['offer-campaign-preview','C','qa'],
 ['context-offer-preview','A','qa'],['campaign-store','A','off'],['coffee-break','A','active'],
 ['shuffle-warning','A','active'],['random-joker-warning','A','active'],['difficulty-entry','C','active'],
 ['switch-level','C','qa'],['calendar','C','active'],['appearance','C','active'],['cycle-info','B','active'],
 ['restart-confirm','C','active'],['replace-daily','C','active'],['picture-dialog','B','retained'],
 ['collection-album','B','active'],['collection-gallery','C','active'],['collection-details','B','active'],
 ['treasure-path','B','active'],['treasure-intro','B','active'],
 ['daily-bonus-dialog','B','active'],['daily-tasks-dialog','B','active'],['privacy-dialog','C','active'],['daily-reminder-dialog','C','active'],['notification-settings','C','active'],['notification-return','B','active'],
] as const;
const heroes:Record<string,string>={
 'coins-dialog':'art/generated/coin.webp','campaign-lives':'art/ui/heart.webp',
 'bonus-offer':'art/generated/panels255-v1/helpers.webp','shuffle-warning':'art/generated/panels255-v1/helpers.webp',
 'random-joker-warning':'art/generated/panels255-v1/helpers.webp','cycle-info':'art/generated/panels255-v1/chest.webp',
 'daily-bonus-dialog':'art/generated/panels255-v1/chest.webp','daily-tasks-dialog':'art/generated/panels255-v1/chest.webp',
 'picture-dialog':'art/generated/panels255-v1/chest.webp','campaign-liveops':'art/generated/panels255-v1/chest.webp',
};
function image(src:string,className='panel-hero'){const img=new Image();img.src=src;img.alt='';img.className=className;img.setAttribute('aria-hidden','true');return img;}
function normalize(dialog:HTMLDialogElement){
 const title=document.getElementById(dialog.getAttribute('aria-labelledby')??'');
 if(!title)throw Error('Panel has no accessible title: '+dialog.id);
 let heading=dialog.querySelector<HTMLElement>(':scope>.sheet-heading');
 if(!heading){heading=document.createElement('div');heading.className='sheet-heading';dialog.prepend(heading);
  const titleBlock=title.parentElement?.classList.contains('casual-dialog-title')?title.parentElement:title;
  heading.append(titleBlock);
  const close=dialog.querySelector(':scope>.close');if(close)heading.prepend(close);
  for(const label of dialog.querySelectorAll(':scope>.eyebrow'))heading.append(label);
 }
 let actions=dialog.querySelector<HTMLElement>(':scope>.sheet-actions');
 if(!actions){actions=document.createElement('div');actions.className='sheet-actions';dialog.append(actions);
  for(const button of dialog.querySelectorAll<HTMLButtonElement>(':scope>button:not(.close)')){
   if(dialog.id==='settings'&&button.id!=='settings-done')continue;
   if(dialog.id==='inspect-dialog'&&!button.hasAttribute('data-close'))continue;
   actions.append(button);
  }
 }
 let body=dialog.querySelector<HTMLElement>(':scope>.sheet-body');
 if(!body){body=document.createElement('div');body.className='sheet-body';heading.after(body);
  for(const child of [...dialog.children])if(child!==heading&&child!==actions&&child!==body&&!child.classList.contains('reward-counts'))body.append(child);
 }
 dialog.classList.add('sheet');
 return {heading,body,actions};
}
export function configureReleasePanels(){
 const registry=new Map(releasePanels.map(row=>[row[0] as string,row]));
 for(const dialog of document.querySelectorAll<HTMLDialogElement>('dialog')){
  const spec=registry.get(dialog.id);if(!spec)throw Error('Unregistered user/QA panel '+dialog.id);
  dialog.dataset.panelFamily=spec[1];dialog.dataset.panelAccess=spec[2];
  if(dialog.classList.contains('collection-window'))continue;
  const {heading,body}=normalize(dialog),hero=heroes[dialog.id];
  observeScrollEdges(body);
  if(dialog.id==='campaign-lives')for(const id of ['campaign-lives-status','campaign-lives-timer','campaign-life-recovery'])body.append(document.getElementById(id)!);
  if(['bonus-offer','campaign-lives','result'].includes(dialog.id)){
   const amount=document.createElement('strong');amount.className='panel-amount';
   amount.id=dialog.id==='result'?'panel-continue-amount':dialog.id==='bonus-offer'?'panel-bonus-amount':'panel-life-amount';
   if(dialog.id==='campaign-lives')amount.textContent='+1 жизнь';else amount.hidden=true;
   body.prepend(amount);
  }
  if(hero)heading.prepend(image(hero));
  if(dialog.id==='helpers'){
   const intro=document.createElement('div');intro.className='panel-helper-intro';
   const copy=document.createElement('p');copy.textContent='Выберите действие. Читать карты — бесплатно.';
   intro.append(image('art/generated/panels255-v1/helpers.webp','panel-helper-art'),copy);body.prepend(intro);
  }
 }
 const body=document.querySelector('#coins-dialog>.sheet-body')!;
 for(const [source,buttonId,statusId,label]of [['free','shop-free-claim','shop-claim-status','Бесплатная награда'],['video','shop-video-claim','shop-video-status','За просмотр видео']]as const){
  const offer=document.createElement('section');offer.className='panel-coin-offer';offer.dataset.coinSource=source;
  const amount=document.createElement('strong');amount.id='panel-'+source+'-amount';amount.className='panel-amount';
  const copy=document.createElement('p');copy.className='panel-offer-label';copy.textContent=label;
  const detail=document.createElement('div');detail.className='panel-offer-detail';detail.append(amount,copy);
  offer.append(image('art/generated/coin.webp','panel-offer-art'),detail,document.getElementById(statusId)!,document.getElementById(buttonId)!);body.append(offer);
 }
 const app=document.querySelector<HTMLElement>('#app')!,banner=document.querySelector<HTMLElement>('#banner-slot')!;
 const helperPlay = document.querySelector<HTMLButtonElement>('#helper-play')!;
 const helperBody = document.querySelector('#helpers > .sheet-body')!;
 const helperFooter = document.querySelector('#helpers > .sheet-actions')!;
 const helperIntro = document.querySelector('#helpers .panel-helper-intro')!;
 const updateReservation = () => {
  const reserve = banner.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--panel-banner-space', reserve + 'px');
  const compact = document.documentElement.hasAttribute('data-collection') &&
    app.getBoundingClientRect().height - reserve <= 540;
  if (helperPlay.parentElement === (compact ? helperFooter : helperBody)) return;
  const focused = document.activeElement === helperPlay;
  if (compact) helperFooter.prepend(helperPlay);
  else helperIntro.after(helperPlay);
  if (focused) helperPlay.focus({ preventScroll: true });
 };
 const observer=new ResizeObserver(updateReservation);observer.observe(banner);observer.observe(app);updateReservation();
}
export function syncCoinPanels(available:boolean,free:number,video:number){
 for(const [source,amount]of [['free',free],['video',video]]as const){
  const card=document.querySelector<HTMLElement>(`[data-coin-source=${source}]`);if(!card)continue;
  card.hidden=!available;document.getElementById('panel-'+source+'-amount')!.textContent='+'+amount;
 }
}
