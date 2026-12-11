import {expect,test,type Page,type TestInfo} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
import type {Deal,Save} from '../../src/domain/types';
import {boardFrame,layout} from '../../src/game/layout';
const enabled=process.env.ASOC_CODE101_AUDIT==='1';
test.skip(!enabled,'Exact Code101 screen audit');
const key='asoc-solitaire.save.v1';
type Fixture={save:Save;deal:Deal};
const data=enabled?JSON.parse(readFileSync('.recording/code101-screen-audit/fixtures.json','utf8')) as {now:number;main:Fixture;game:Fixture;dense:Fixture;retired:Fixture;loss:Fixture;win:Fixture}:undefined;
const viewports=[[320,480,90],[320,568,60],[360,640,60],[360,780,0],[390,844,60],[412,915,60],[520,700,90],[768,1024,0],[640,360,0]];
type Row=Record<string,unknown>;
const state=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as Save,key);
async function boot(page:Page,save:Save,width:number,height:number,reserve:number){
 await page.setViewportSize({width,height});
 await page.clock.setFixedTime(new Date(data!.now));
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(({key,save})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));},{key,save});
 await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
 if(await page.locator('#treasure-intro[open]').count())await page.locator('#treasure-intro [data-close]').last().tap();
 await page.evaluate(async reserve=>{
  await document.fonts.ready;
  const slot=document.querySelector<HTMLElement>('#banner-slot')!;
  slot.hidden=!reserve;
  if(reserve){slot.style.height=reserve+'px';document.documentElement.setAttribute('data-banner-slot','');}
 },reserve);
 await page.waitForTimeout(150);
}
async function geometry(page:Page,selector:string){
 const target=page.locator(selector).filter({visible:true}).first();
 if(!await target.count())return {visible:false,selector,disabled:true,hit:false,inside:false,cx:0,cy:0};
 return target.evaluate((el,selector)=>{
  const r=el.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
  const reserve=document.querySelector<HTMLElement>('#banner-slot')!;
  const floor=reserve.hidden?innerHeight:reserve.getBoundingClientRect().top;
  const clippedBy:string[]=[];
  for(let node=el.parentElement;node;node=node.parentElement){
   const st=getComputedStyle(node),b=node.getBoundingClientRect();
   if(/hidden|clip|auto|scroll/.test(st.overflowY)&&(r.top<b.top-1||r.bottom>b.bottom+1))clippedBy.push(node.id||node.className||node.tagName);
   if(/hidden|clip|auto|scroll/.test(st.overflowX)&&(r.left<b.left-1||r.right>b.right+1))clippedBy.push(node.id||node.className||node.tagName);
  }
  return {selector,visible:true,rect:r.toJSON(),floor,disabled:(el as HTMLButtonElement).disabled??false,
   hit:el.contains(document.elementFromPoint(cx,cy)),inside:r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=floor+1&&!clippedBy.length,
   clippedBy,text:el.textContent?.trim(),font:getComputedStyle(el).fontSize,cx,cy};
 },selector);
}
async function tap(page:Page,selector:string,rows:Row[],optionalScroll=false){
 let g=await geometry(page,selector);rows.push({kind:'tap-before',...g});
 if(!g.visible||g.disabled)throw Error('not visible/enabled: '+selector);
 if(!g.hit||!g.inside){
  if(!optionalScroll)throw Error('initial target clipped or occluded: '+selector);
  // Explicit intentional scrolling, never count as initial hit.
  await page.locator(selector).filter({visible:true}).first().scrollIntoViewIfNeeded();
  g=await geometry(page,selector);rows.push({kind:'tap-after-scroll',...g});
 }
 if(!g.hit)throw Error('target not hittable after scroll: '+selector);
 await page.touchscreen.tap(g.cx!,g.cy!);
 await page.waitForTimeout(100);
}
async function panel(page:Page,id:string,info:TestInfo,rows:Row[],critical:string[]=[]){
 const d=page.locator('#'+id+'[open]');await expect(d).toBeVisible({timeout:6000});
 await page.waitForTimeout(120);
 const report=await d.evaluate(el=>{
  const bounds=el.getBoundingClientRect(),floor=document.querySelector<HTMLElement>('#banner-slot')!.hidden?innerHeight:document.querySelector('#banner-slot')!.getBoundingClientRect().top;
  const controls=[...el.querySelectorAll<HTMLElement>('button,[role=button],label')].filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden').map(x=>{
   const r=x.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
   return {id:x.id||x.getAttribute('aria-label')||x.textContent?.trim().slice(0,80),rect:r.toJSON(),
     text:x.textContent?.trim().slice(0,140),font:getComputedStyle(x).fontSize,disabled:(x as HTMLButtonElement).disabled??false,
     hit:x.contains(document.elementFromPoint(cx,cy)),inViewport:r.top>=0&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=floor+1,
     region:x.closest('.sheet-actions')?'footer':x.closest('.sheet-heading')?'header':'body'};
  });
  const text=[...el.querySelectorAll<HTMLElement>('h1,h2,h3,p,small,strong,button')].filter(x=>x.getClientRects().length&&x.textContent?.trim()).map(x=>({id:x.id||x.tagName,text:x.textContent?.trim().slice(0,100),size:getComputedStyle(x).fontSize,w:x.clientWidth,sw:x.scrollWidth,h:x.clientHeight,sh:x.scrollHeight})).filter(x=>x.sw>x.w+2||x.sh>x.h+2);
  const areas=[...el.querySelectorAll<HTMLElement>(':scope>.sheet-heading,:scope>.sheet-body,:scope>.sheet-actions')].map(x=>({class:x.className,rect:x.getBoundingClientRect().toJSON(),scroll:x.scrollTop,scrollHeight:x.scrollHeight,clientHeight:x.clientHeight}));
  return {id:el.id,family:el.dataset.panelFamily,access:el.dataset.panelAccess,bounds:bounds.toJSON(),floor,controls,text,areas};
 });
 rows.push({kind:'panel',...report});
 await page.screenshot({path:info.outputPath('panel-'+id+'.png'),scale:'css'});
 for(const sel of critical){const g=await geometry(page,sel);rows.push({kind:'critical',panel:id,...g});}
}
async function close(page:Page,id:string,rows:Row[]){
 const close='#'+id+' .close:visible';
 const fallback='#'+id+' [data-close]:visible';
 await tap(page,await page.locator(close).count()?close:fallback,rows);
 await expect(page.locator('#'+id+'[open]')).toHaveCount(0,{timeout:6000});
}
async function eventRoute(page:Page,sel:string,rows:Row[]){
 await tap(page,'#menu-events',rows);
 if(!await page.locator(sel).isVisible()&&await page.locator('#events-view-all').isVisible())await tap(page,'#events-view-all',rows,true);
 await tap(page,sel,rows,true);
}
async function returnParent(page:Page,id:string){await expect(page.locator('#'+id+'[open]')).toBeVisible({timeout:6000});}
const segment=Number(process.env.ASOC_CODE101_SEGMENT??0);
for(const [width,height,reserve] of viewports.filter((_,i)=>i%3===segment)){
 test('real Home and meta routes '+width+'x'+height+' reserve '+reserve,async({page},info)=>{
  test.setTimeout(180000);
  const rows:Row[]=[],failures:Row[]=[];const shot=(n:string)=>page.screenshot({path:info.outputPath(n+'.png'),scale:'css'});
  await boot(page,data!.main.save,width,height,reserve);
  const initial=await state(page);
  await shot('home');
  const inv=await page.locator('dialog').evaluateAll(ds=>ds.map(d=>({id:d.id,access:(d as HTMLElement).dataset.panelAccess,family:(d as HTMLElement).dataset.panelFamily})));rows.push({kind:'inventory',dialogs:inv});
  const anchors=async()=>({nav:await page.locator('.home-v5-nav').boundingBox(),header:await page.locator('#app>header').boundingBox(),play:await page.locator('#home-play').boundingBox()});
  rows.push({kind:'anchors',tab:'home',...await anchors()});
  const home=async()=>{
   // Recovery via reload preserves SaveStore; no injected modal visibility or simulated navigation.
   if(await page.locator('dialog[open]').count()){await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
    await page.evaluate(reserve=>{const s=document.querySelector<HTMLElement>('#banner-slot')!;s.hidden=!reserve;if(reserve){s.style.height=reserve+'px';document.documentElement.setAttribute('data-banner-slot','');}},reserve);
   }
   if(await page.locator('#menu-home').isVisible())await tap(page,'#menu-home',rows);
  };
  const run=async(name:string,fn:()=>Promise<void>)=>{
   try{await home();await fn();rows.push({kind:'route',name,status:'PASS'});}
   catch(e){const msg=String(e).slice(0,800);failures.push({name,error:msg});rows.push({kind:'route',name,status:'FAIL',error:msg});await shot('failed-'+name).catch(()=>{});}
   finally{writeFileSync(info.outputPath('matrix.json'),JSON.stringify({width,height,reserve,rows,failures},null,2));}
  };
  await run('home-wallet-back',async()=>{await tap(page,'#wallet-open',rows);await panel(page,'coins-dialog',info,rows,['#shop-free-claim','#coins-return']);await tap(page,'#coins-return',rows);});
  await run('events-calendar-back',async()=>{await eventRoute(page,'#calendar-open',rows);await panel(page,'calendar',info,rows,['#cozy-calendar-play','#cozy-calendar-back']);const cells=await page.locator('#calendar-grid > *').count();expect(cells).toBe(42);await close(page,'calendar',rows);});
  await run('events-bonus-back',async()=>{await eventRoute(page,'#daily-bonus-open',rows);await panel(page,'daily-bonus-dialog',info,rows,['#daily-bonus-new','#daily-bonus-cards button:enabled']);await close(page,'daily-bonus-dialog',rows);});
  await run('events-tasks-back',async()=>{await eventRoute(page,'#daily-tasks-open',rows);await panel(page,'daily-tasks-dialog',info,rows,['#daily-tasks-primary']);await close(page,'daily-tasks-dialog',rows);});
  await run('inbox-streak-inbox',async()=>{await eventRoute(page,'#events-inbox',rows);await panel(page,'collection-details',info,rows,['#collection-inbox-cycle']);await tap(page,'#collection-inbox-cycle',rows,true);await panel(page,'cycle-info',info,rows,['#cycle-claim']);await close(page,'cycle-info',rows);await returnParent(page,'collection-details');await close(page,'collection-details',rows);});
  await run('treasure-back',async()=>{await eventRoute(page,'#events-treasure',rows);await panel(page,'treasure-path',info,rows,['#treasure-claim']);expect(await page.locator('#treasure-path .treasure-stop').count()).toBe(9);await close(page,'treasure-path',rows);});
  await run('collection-album-back',async()=>{await tap(page,'#menu-collection',rows);await tap(page,'#collection-open',rows,true);await panel(page,'collection-album',info,rows,['#collection-action']);await close(page,'collection-album',rows);});
  await run('collection-gallery-back',async()=>{await tap(page,'#menu-collection',rows);await tap(page,'#collection-gallery-open',rows,true);await panel(page,'collection-gallery',info,rows,['#collection-page-prev','#collection-page-next']);await close(page,'collection-gallery',rows);});
  await run('workshop-back',async()=>{await tap(page,'#menu-collection',rows);await tap(page,'#appearance-open',rows,true);await panel(page,'appearance',info,rows,['#cozy-workshop-apply','#appearance-done']);await tap(page,'#appearance-done',rows);});
  await run('settings-privacy-return',async()=>{await tap(page,'#menu',rows);await panel(page,'settings',info,rows,['#settings-done']);await tap(page,'#privacy-open',rows,true);await panel(page,'privacy-dialog',info,rows);await close(page,'privacy-dialog',rows);await returnParent(page,'settings');await close(page,'settings',rows);});
  await run('settings-notifications-return',async()=>{await tap(page,'#menu',rows);await tap(page,'#notification-settings-open',rows,true);await panel(page,'notification-settings',info,rows,['#notification-os-settings']);await close(page,'notification-settings',rows);await returnParent(page,'settings');await close(page,'settings',rows);});
  await run('settings-helpers-wallet-return',async()=>{await tap(page,'#menu',rows);await tap(page,'#helpers-open',rows,true);await panel(page,'helpers',info,rows,['#buy-hint','#helper-return']);await tap(page,'#helpers-coins-open',rows,true);await panel(page,'coins-dialog',info,rows,['#coins-return']);await tap(page,'#coins-return',rows);await returnParent(page,'helpers');await tap(page,'#helper-return',rows);await returnParent(page,'settings');await close(page,'settings',rows);});
  await run('life-wallet-life-return',async()=>{await tap(page,'#campaign-lives-open',rows);await panel(page,'campaign-lives',info,rows,['#campaign-life-coin']);await tap(page,'#wallet-open',rows);await panel(page,'coins-dialog',info,rows,['#coins-return']);await tap(page,'#coins-return',rows);await returnParent(page,'campaign-lives');await close(page,'campaign-lives',rows);});
  const after=await state(page);expect(after.attempt.dealId).toBe(initial.attempt.dealId);expect(after.attempt.board).toEqual(initial.attempt.board);expect(after.attempt.undo).toEqual(initial.attempt.undo);
  writeFileSync(info.outputPath('matrix.json'),JSON.stringify({width,height,reserve,rows,failures},null,2));
  console.log('SCREEN_AUDIT '+JSON.stringify({width,height,reserve,routes:rows.filter(r=>r.kind==='route'),panels:[...new Set(rows.filter(r=>r.kind==='panel').map(r=>r.id))]}));
  expect(failures).toEqual([]);
 });
}
if(segment===0||segment===1){
 const [width,height,reserve]=segment===0?[320,480,90]:[390,844,60];
 for(const name of ['game','dense','retired','loss','win'] as const){
 test(name+' actual board / result route '+width+'x'+height,async({page},info)=>{
  test.setTimeout(90000);const rows:Row[]=[];const fixture=data![name];
  try{
   await boot(page,fixture.save,width,height,reserve);
   const before=await state(page);
   await tap(page,'#home-play',rows);await expect(page.locator('#app')).toHaveAttribute('data-screen','game');
   if(name==='loss'||name==='win'){
    await panel(page,'result',info,rows,name==='win'?['#next-level','#larets-puzzles']:['#result-redeal','#result-new-attempt','#result-home','#result-continue-coins']);
    if(name==='win'){
     if(await page.locator('#larets-puzzles').isVisible()){await tap(page,'#larets-puzzles',rows);await panel(page,'collection-album',info,rows,['#collection-action']);await close(page,'collection-album',rows);await returnParent(page,'result');}
     await tap(page,'#next-level',rows);
     if(await page.locator('#difficulty-entry[open]').count()){await panel(page,'difficulty-entry',info,rows,['#difficulty-play','#difficulty-cancel']);await tap(page,'#difficulty-play',rows);}
     await expect.poll(async()=>(await state(page)).attempt.dealId).not.toBe(before.attempt.dealId);
    }else{
     let selected:string|undefined;
     for(const sel of ['#result-new-attempt','#result-redeal','#replay'])if(await page.locator(sel).isVisible()&&await page.locator(sel).isEnabled()){selected=sel;break;}
     if(!selected)throw Error('No free retry control on zero-wallet exhausted state');
     await tap(page,selected,rows);
     if(await page.locator('#restart-confirm[open]').count()){await panel(page,'restart-confirm',info,rows,['#restart-confirm-yes']);await tap(page,'#restart-confirm-yes',rows);}
     await expect.poll(async()=>(await state(page)).attempt.board.phase).toBe('playing');
    }
    return;
   }
   const root=page.locator('#game-root[data-dealing="0"]');await expect(root).toBeVisible({timeout:20000});
   const rect=(await root.boundingBox())!;const saved=await state(page);
   expect(saved.attempt.dealId).toBe(fixture.deal.id);
   const frame=boardFrame(rect.width,rect.height,saved.settings.deckPosition,fixture.deal);
   const positions=layout(saved.attempt.board,fixture.deal,frame,saved.settings.deckSide,saved.settings.deckPosition);
   rows.push({kind:'board',rect,frame,visibleCards:positions.poses.length,nominalCardCss:[138*frame.unit,166*frame.unit],stock:saved.attempt.board.stock.length,moves:saved.attempt.board.movesLeft});
   await page.screenshot({path:info.outputPath('board.png'),scale:'css'});
   const id=saved.attempt.board.tableau.find(p=>p.length)?.at(-1)!;const pose=positions.poses.find(x=>x.id===id)!;
   await tap(page,'#inspect',rows);await page.touchscreen.tap(rect.x+frame.offsetX+pose.x*frame.unit,rect.y+pose.y*frame.unit);
   await panel(page,'inspect-dialog',info,rows);await expect(page.locator('#word-title')).toHaveText(fixture.deal.cards[id].text);
   await close(page,'inspect-dialog',rows);
   await tap(page,'#menu',rows);await panel(page,'settings',info,rows,['#settings-done']);await close(page,'settings',rows);
   expect((await state(page)).attempt.board).toEqual(before.attempt.board);
   if(name==='game'){
    await tap(page,'#menu',rows);await tap(page,'#restart',rows,true);await panel(page,'restart-confirm',info,rows,['#restart-confirm-yes']);await close(page,'restart-confirm',rows);expect((await state(page)).attempt.board).toEqual(before.attempt.board);
   }
   await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});await tap(page,'#home-play',rows);
   await expect(page.locator('#game-root[data-dealing="0"]')).toBeVisible({timeout:20000});
   expect((await state(page)).attempt.board).toEqual(before.attempt.board);expect((await state(page)).attempt.undo).toEqual(before.attempt.undo);
  }finally{writeFileSync(info.outputPath('board-audit.json'),JSON.stringify({width,height,reserve,name,rows},null,2));}
 });
 }
}
