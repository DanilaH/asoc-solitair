import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { boardFrame, layout } from '../../src/game/layout';
import type { Deal, Save } from '../../src/domain/types';

const enabled=process.env.ASOC_CAMPAIGN1000_ART==='1';
test.skip(!enabled,'Dedicated Code100 browser gate');
const key='asoc-solitaire.save.v1';
const data: {fixtures:{level:number;deal:Deal;save:Save;id:string;artwork:string;presentation:string}[];boundaries:{level:number;save:Save}[];assets:string[]} = enabled ? JSON.parse(readFileSync('.recording/campaign1000-art/fixtures.json','utf8')) : {fixtures:[],boundaries:[],assets:[]};
const read=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as Save,key);
async function seed(page:Page,save:Save){
  await page.addInitScript(({key,save})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));},{key,save});
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
  if(await page.locator('#treasure-intro[open]').count())await page.locator('#treasure-intro [data-close]').last().tap();
}
test('all 26 original SVG assets load and decode',async({page})=>{
  await page.goto('/');
  for(const src of data.assets){
    expect(await page.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();return img.naturalWidth>0&&img.naturalHeight>0;},src),src).toBe(true);
  }
});
for(const {level,deal,save,id,artwork,presentation} of data.fixtures){
  test('L'+level+' '+presentation+' art and readable Aa '+deal.cards[id].text,async({page},info)=>{
    test.setTimeout(60000);
    await page.setViewportSize(info.project.name==='compact'?{width:320,height:568}:{width:390,height:844});
    await seed(page,save);await page.locator('#home-play').tap();
    await expect(page.locator('#app')).toHaveAttribute('data-screen','game');
    const root=page.locator('#game-root[data-dealing="0"]');await expect(root).toBeVisible({timeout:20000});
    const rect=(await root.boundingBox())!;
    const {deckSide,deckPosition}=save.settings;
    const frame=boardFrame(rect.width,rect.height,deckPosition,deal);
    const pose=layout(save.attempt.board,deal,frame,deckSide,deckPosition).poses.find(p=>p.id===id)!;
    expect(pose).toBeTruthy();
    const before=(await read(page)).attempt;
    expect(before.dealId).toBe(deal.id);expect(before.board).toEqual(save.attempt.board);
    await page.screenshot({path:info.outputPath('board.png'),scale:'css'});
    await page.locator('#inspect').tap();
    await page.touchscreen.tap(rect.x+frame.offsetX+pose.x*frame.unit,rect.y+pose.y*frame.unit);
    await expect(page.locator('#inspect-dialog')).toBeVisible();
    await expect(page.locator('#word-title')).toHaveText(deal.cards[id].text);
    await expect(page.locator('#word-description')).toBeVisible();
    await expect(page.locator('#word-description')).toContainText(deal.cards[id].explanation);
    const img=page.locator('#word-image');await expect(img).toHaveAttribute('src',artwork);
    await expect.poll(()=>img.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.screenshot({path:info.outputPath('reader.png'),scale:'css'});
    await page.locator('#inspect-dialog button.primary').tap();
    expect((await read(page)).attempt.board).toEqual(before.board);
  });
}
for(const {level,save} of data.boundaries){
  test('campaign won fixture L'+level+' actual navigation',async({page},info)=>{
    test.setTimeout(60000);await seed(page,save);
    await page.locator('#home-play').tap();await expect(page.locator('#result[open]')).toBeVisible({timeout:20000});
    await page.screenshot({path:info.outputPath('won.png'),scale:'css'});
    await page.locator('#next-level').tap();
    if(level===1000){
      await expect(page.locator('#app')).toHaveAttribute('data-screen','home');
      await expect(page.locator('#home-play')).toContainText('Ежедневная раздача');
      await page.locator('#home-play').tap();
      await expect.poll(async()=>Boolean((await read(page)).attempt.daily)).toBe(true);
    }else{
      await expect.poll(async()=>(await read(page)).attempt.dealId).toMatch(new RegExp('^campaign-ha4-'+(level+1)+'-'));
      await expect(page.locator('#app')).toHaveAttribute('data-screen','game');
    }
    await page.screenshot({path:info.outputPath('next.png'),scale:'css'});
  });
}
