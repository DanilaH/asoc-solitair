import { expect, test, type Page } from '@playwright/test';
import { campaignDeals, campaignIssuance, selectCampaignDeal } from '../../src/content/campaign';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { profileAt } from '../fixtures/functional-audit-225';
import type { Save } from '../../src/domain/types';

test.skip(process.env.ASOC_MENU_VISUAL !== '1', 'Focused real collection-shell visual acceptance');
test.use({ timezoneId: 'UTC' });
const today='2026-12-29', now=Date.UTC(2026,11,29,12), key='asoc-solitaire.save.v1';
const read=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as Save,key);

async function fixture(page:Page,width:number,height:number,reserve:number,completed:boolean){
  const base=campaignDeals[9],deal=selectCampaignDeal(profileAt(base,'menu-polish-select'),base);
  const save=profileAt(deal,'menu-polish');
  save.settings.sfx=false;
  save.settings.reducedMotion=true;
  save.dailyReminder={enabled:false,time:'19:00',invited:true,entryAnswered:true};
  save.campaign!.tutorials.push('intro:bonus-foundation','intro:bonus-tableau','learn:category','learn:match','learn:stock','learn:covered-waste','learn:ordered','hint-demo','undo-used','joker-used','ftue:shuffle-used:r1');
  const treasure=observeTreasureSave(save,now);if(treasure)treasure.introSeen=true;
  save.attempt.issuance=campaignIssuance(save,base,deal);
  if(completed){
    // Controlled previously-completed persisted state for visual coverage only,
    // not a claim of a new Daily win or reward.
    save.meta!.dailyDates=[today];save.meta!.lastDaily=today;save.meta!.dailyStreak=1;
  }
  await page.setViewportSize({width,height});
  await page.clock.setFixedTime(new Date(now));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(({key,save})=>{if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(save));},{key,save});
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
  await expect(page.locator('#app')).toHaveAttribute('data-screen','home');
  if(await page.locator('#treasure-intro[open]').count())await page.locator('#treasure-intro [data-close]').last().tap();
  if(reserve)await page.evaluate(h=>{
    // Synthetic space-reservation stress case, not an ad-provider or SDK claim.
    const root=document.documentElement,slot=document.querySelector<HTMLElement>('#banner-slot')!;
    slot.hidden=false; root.setAttribute('data-banner-slot','');
    root.style.setProperty('--banner-slot-height',h+'px');
    slot.style.height=h+'px';
  },reserve);
  await page.evaluate(()=>document.fonts.ready);
}
async function enlarge(page:Page,selector:string){
  await page.locator(selector).evaluate(root=>{
    const text=[root,...root.querySelectorAll<HTMLElement>('*')].filter(node=>[...node.childNodes].some(x=>x.nodeType===Node.TEXT_NODE&&x.textContent?.trim())) as HTMLElement[];
    const sizes=text.map(n=>parseFloat(getComputedStyle(n).fontSize));
    text.forEach((n,i)=>n.style.setProperty('font-size',sizes[i]*1.5+'px','important'));
  });
}
async function hit(page:Page,selector:string){
  const q=page.locator(selector);
  await expect(q).toBeVisible();await expect(q).toBeEnabled();await q.scrollIntoViewIfNeeded();
  expect(await q.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.width>=44&&r.height>=44&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),selector).toBe(true);
}
async function insideText(page:Page,selector:string){
  const bad=await page.locator(selector).evaluate(root=>{
    const box=root.getBoundingClientRect();const failures:string[]=[];
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const n=walker.currentNode,p=n.parentElement,text=n.textContent??'';
      if(!p||!text.trim()||!p.getClientRects().length||getComputedStyle(p).visibility==='hidden')continue;
      const whole=document.createRange();whole.selectNodeContents(n);
      const lines=[...whole.getClientRects()].filter(r=>r.width>0&&r.height>0);
      if(lines.some(r=>r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1))failures.push('outside: '+text.trim());
      for(const m of text.matchAll(/[+\p{L}\p{N}]+/gu)){
        const range=document.createRange();range.setStart(n,m.index!);range.setEnd(n,m.index!+m[0].length);
        if([...range.getClientRects()].filter(r=>r.width>0).length>1)failures.push('split: '+m[0]);
      }
    }
    return failures;
  });
  expect(bad,selector).toEqual([]);
}
async function contrast(page:Page,selector:string){
  const ratios=await page.locator(selector).evaluate(button=>{
    const c=(raw:string)=>raw.match(/[\d.]+/g)!.slice(0,3).map(Number);
    const l=(rgb:number[])=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    const bg=l(c(getComputedStyle(button).backgroundColor));
    return [...button.querySelectorAll('strong,small')].filter(x=>x.getClientRects().length&&x.textContent?.trim()).map(x=>{
      const fg=l(c(getComputedStyle(x).color));
      return {label:x.textContent,ratio:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)};
    });
  });
  expect(ratios.length,selector).toBeGreaterThan(0);
  for(const row of ratios)expect(row.ratio,selector+' '+row.label).toBeGreaterThanOrEqual(4.5);
}
async function checkEvent(page:Page){
  for(const selector of ['#daily-play','#calendar-open']){
    await hit(page,selector);await insideText(page,selector);await contrast(page,selector);
  }
}
const sizes=[
  {width:320,height:480,reserve:90,large:false,completed:false,started:false},
  {width:360,height:640,reserve:60,large:false,completed:false,started:true},
  {width:390,height:844,reserve:0,large:false,completed:true,started:false},
  {width:320,height:568,reserve:60,large:true,completed:false,started:false},
];
for(const s of sizes)test(`menu text and controls ${s.width}×${s.height}+${s.reserve} ${s.large?'text150':'normal'} ${s.completed?'completed':'ready'}`,async({page},info)=>{
  test.setTimeout(75_000);
  await fixture(page,s.width,s.height,s.reserve,s.completed);
  const before=await read(page);
  await page.locator('#menu-events').tap();
  await expect(page.locator('#home')).toHaveAttribute('data-destination','events');
  await expect(page.locator('#daily-play')).toHaveAttribute('data-daily-state',s.completed?'complete':'ready');
  if(s.large)await enlarge(page,'.events-daily');
  await checkEvent(page);
  await page.screenshot({path:info.outputPath('events.png'),scale:'css'});

  await page.locator('#calendar-open').tap();await expect(page.locator('#calendar[open]')).toBeVisible();
  if(s.large)await enlarge(page,'#calendar');
  const amount=page.locator('#cozy-daily-chain li:last-child span');
  await expect(amount).toHaveText('+100');
  await insideText(page,'#cozy-daily-chain li:last-child');
  expect(await amount.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return [...r.getClientRects()].filter(x=>x.width>0).length;})).toBe(1);
  await hit(page,'#cozy-calendar-play');await hit(page,'#cozy-calendar-back');
  const body=page.locator('#calendar .sheet-body');
  const copy=page.locator('#calendar-reward-copy');
  await page.screenshot({path:info.outputPath('calendar.png'),scale:'css'});
  // Actual scrolling of the real body, not a CSS or DOM override to hide the defect.
  const scroll=await body.evaluate(el=>({height:el.clientHeight,content:el.scrollHeight,top:el.scrollTop}));
  if(scroll.content-scroll.height-scroll.top>2){
    const rect=(await body.boundingBox())!;
    await page.mouse.move(rect.x+rect.width*.5,rect.y+rect.height*.75);
    await page.mouse.wheel(0,Math.ceil(scroll.content));
    await expect.poll(()=>body.evaluate(el=>el.scrollTop)).toBeGreaterThan(scroll.top);
  }
  const available=await copy.evaluate(el=>{
    const b=el.getBoundingClientRect(),body=el.closest('.sheet-body')!.getBoundingClientRect(),foot=document.querySelector('#calendar .sheet-actions')!.getBoundingClientRect();
    return b.top>=body.top-1&&b.bottom<=Math.min(body.bottom,foot.top)+1;
  });
  expect(available,'calendar description reachable above footer').toBe(true);
  await page.screenshot({path:info.outputPath('calendar-scrolled.png'),scale:'css'});
  await page.locator('#cozy-calendar-back').tap();await expect(page.locator('#calendar[open]')).toHaveCount(0);

  await page.locator('#menu-collection').tap();
  await expect(page.locator('#home')).toHaveAttribute('data-destination','collection');
  if(s.large)await enlarge(page,'#appearance-open');
  await hit(page,'#appearance-open');await insideText(page,'#appearance-open');
  // The established very-short-height mode may hide secondary milestone details.
  // Normal heights keep the real 9/10 and reward name visible in the same button.
  const details=page.locator('#appearance-open .milestone-details');
  if(await details.isVisible()){
    await expect(page.locator('#milestone-progress')).toHaveText('9 / 10');
    await expect(page.locator('#milestone-copy')).toContainText('100 монет');
  }else{
    expect(await page.locator('#home').evaluate(el=>el.getBoundingClientRect().height)).toBeLessThanOrEqual(361);
  }
  await page.screenshot({path:info.outputPath('collection.png'),scale:'css'});
  await page.locator('#appearance-open').tap();await expect(page.locator('#appearance[open]')).toBeVisible();
  await page.locator('#appearance-done').tap();await expect(page.locator('#appearance[open]')).toHaveCount(0);
  const after=await read(page);
  expect(after.profile.coins).toBe(before.profile.coins);
  expect(after.profile.hints).toBe(before.profile.hints);
  expect(after.meta?.dailyDates).toEqual(before.meta?.dailyDates);
  expect(after.platform?.completedCampaign).toEqual(before.platform?.completedCampaign);

  if(s.started){
    await page.locator('#menu-events').tap();await page.locator('#daily-play').tap();
    await expect(page.locator('#app')).toHaveAttribute('data-screen','game');
    await expect.poll(async()=> (await read(page)).attempt.daily?.dayId).toBe(today);
    const lesson=page.locator('#learn-rule[open]');
    if(await lesson.isVisible())await lesson.locator('.primary[data-lesson-close]').tap();
    await page.locator('#menu').tap();await page.locator('#levels-open').tap();
    await expect(page.locator('#app')).toHaveAttribute('data-screen','home');
    await page.locator('#menu-events').tap();
    await expect(page.locator('#daily-play')).toHaveAttribute('data-daily-state','started');
    await checkEvent(page);
    await page.screenshot({path:info.outputPath('events-started.png'),scale:'css'});
  }
});
