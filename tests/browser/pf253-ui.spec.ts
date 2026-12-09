import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { playtestCore } from '../../src/content/campaign-playtest';
import { applyBoard, packet } from '../../src/domain/engine';
import { profileAt } from '../fixtures/functional-audit-225';
import {boardFrame,layout} from '../../src/game/layout';
import type { Board, Deal } from '../../src/domain/types';

const enabled = process.env.ASOC_PF253_UI === '1';
const before = process.env.ASOC_PF253_PHASE === 'before';
const out = process.env.ASOC_PF253_OUT ?? `.recording/pf253-ui-${before ? 'before' : 'after'}`;
test.skip(!enabled, 'Dedicated PF253 before/after geometry evidence');
type InkRow = { id: string; kind: string; text: string; canonical: string; visible: boolean; font: number; fontY?:number;
  bottomGapCSS: number; previewException?:{canonical:string;caption:string;reason:string}; bounds: { x: number; y: number; width: number; height: number }; localCenterY: number };

async function renderedInk(page: Page): Promise<InkRow[]> {
  const cdp = await page.context().newCDPSession(page);
  try {
    const proto = await cdp.send('Runtime.evaluate', { expression: 'Object.prototype' });
    const objects = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId! });
    const result = await cdp.send('Runtime.callFunctionOn', { objectId: objects.objects.objectId, returnByValue: true,
      functionDeclaration: `function(){
        for(const scene of this){
          if(!scene||!Object.prototype.hasOwnProperty.call(scene,'views')||!(scene.views instanceof Map)||!scene.options?.deal||!scene.world)continue;
          const canvas=scene.sys.game.canvas.getBoundingClientRect(),zoom=canvas.width/scene.scale.width,rows=[];
          for(const[id,v]of scene.views){
            const card=v.node.getWorldTransformMatrix(),det=card.a*card.d-card.b*card.c;
            for(const[kind,t]of [['badge',v.badge],['caption',v.caption],['strip',v.strip],['stripRank',v.stripRank],...(v.material?.marks??[]).map((m,i)=>['material'+i,m.label])]){
              if(!t?.text||!t.canvas||!det)continue;
              const context=t.canvas.getContext('2d'),w=t.canvas.width,h=t.canvas.height;
              if(!w||!h)continue;
              const pixels=context.getImageData(0,0,w,h).data;let left=w,right=-1,top=h,bottom=-1;
              for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]){left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);}
              if(right<0)continue;
              const m=t.getWorldTransformMatrix(),sx=t.width/w,sy=t.height/h,points=[];
              for(const x of [left,right])for(const y of [top,bottom]){
                const lx=x*sx-t.displayOriginX,ly=y*sy-t.displayOriginY;
                const wx=m.a*lx+m.c*ly+m.tx,wy=m.b*lx+m.d*ly+m.ty;
                points.push({x:canvas.x+wx*zoom,y:canvas.y+wy*zoom,localY:(-card.b*(wx-card.tx)+card.a*(wy-card.ty))/det});
              }
              const localBottom=Math.max(...points.map(p=>p.localY)),localTop=Math.min(...points.map(p=>p.localY));
              const bounds={x:Math.min(...points.map(p=>p.x)),y:Math.min(...points.map(p=>p.y)),
                width:Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x)),height:Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y))};
              rows.push({id,kind,text:t.text,canonical:scene.options.deal.cards[id].text,
                visible:v.node.visible&&v.face.visible&&t.visible&&(t.parentContainer!==v.content||v.content.visible)&&(t.parentContainer!==v.material?.overlay||v.material.overlay.visible),
                font:parseFloat(t.style.fontSize)*Math.hypot(m.a,m.b)*zoom,fontY:parseFloat(t.style.fontSize)*Math.hypot(m.c,m.d)*zoom,previewException:v.previewException,bandCSS:v.bandHeight*Math.hypot(card.c,card.d)*zoom,bounds,localCenterY:(localBottom+localTop)/2,
                bottomGapCSS:(scene.cardH/2-8-localBottom)*Math.hypot(card.c,card.d)*zoom});
            }
          }
          return rows;
        }return [];
      }` });
    return result.result.value as InkRow[];
  } finally { await cdp.detach(); }
}

function fixture(level: number, dense: boolean) {
  const bank = playtestCore(level, 'azur21-v1', 25)!;
  const entry = bank.byLevel.get(level)!.find(row => row.penalty === 0)!;
  const deal = bank.byId.get(entry.deal.id + '-m1')!.deal;
  let board: Board = deal.initial, selected = board, best = -Infinity;
  if (dense) for (const action of deal.winningPath) {
    const next = applyBoard(board, action, deal); if (typeof next === 'string') throw Error(next); board = next.board;
    if (board.phase !== 'playing') break;
    const score = board.tableau.reduce((sum, pile, index) => sum + pile.filter(id => board.faceUp.includes(id)).length + packet(board, index, deal).length * 2, 0);
    if (score > best) { selected = board; best = score; }
  }
  return { deal, board: selected };
}

for (const [width, height, dpr, banner] of [[320, 480, 1, 90], [320, 480, 2.75, 90],
  [360, 640, 1, 60], [360, 640, 2.75, 60], [393, 851, 1, 60], [393, 851, 2.75, 60]]) {
  test(`PF01/06/10 ink and reserved geometry ${width}x${height} DPR${dpr} banner${banner}`, async ({ browser }) => {
    test.setTimeout(360000);
    const name = `${width}x${height}-dpr${dpr}`, rows: unknown[] = [], errors: string[] = [];
    const folder = out + '/' + name; mkdirSync(folder, { recursive: true });
    for (const [level, dense] of [[81, false], [82, true], [84, true], [85, true], [86, false], [88, true], [90, true], [92, true], [94, true], [96, true], [98, true], [100, true]] as const) {
      const { deal, board } = fixture(level, dense);
      for (const [deckPosition, deckSide] of [['top', 'right'], ['top', 'left'], ['bottom', 'right'], ['bottom', 'left']] as const) {
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
        const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
        const save = profileAt(deal, 'pf253-geometry'); save.attempt.board = structuredClone(board);
        save.settings.deckPosition = deckPosition; save.settings.deckSide = deckSide;
        save.campaign!.tutorials.push('intro:bonus-tableau', 'intro:bonus-foundation', 'learn:frozen', 'learn:bound', 'learn:picture');
        await page.addInitScript(save => localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(save)), save);
        await page.goto('/');
        await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true', { timeout: 25_000 });
        await page.addStyleTag({ content: '#banner-slot{display:block!important;min-height:' + banner + 'px!important;height:' + banner + 'px!important}' });
        await page.locator('#home-play').tap(); await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
        if (await page.locator('#learn-rule').isVisible()) await page.locator('#learn-rule [data-close]').tap();
        await page.waitForTimeout(180);
        const id = `L${level}-${dense ? 'dense' : 'initial'}-${deckPosition}-${deckSide}`;
        const ink = await renderedInk(page);
        expect(ink.length, 'Inspect the actual production renderer').toBeGreaterThan(0);
        if(!before)expect(ink.filter(row=>row.visible&&row.kind==='strip'&&Math.min(row.font,row.fontY??row.font)<8.9),'No squashed text presented as readable').toEqual([]);
        const bottomCounters = ink.filter(r => r.visible && r.kind === 'badge' && r.localCenterY > 0);
        if(!before)expect(ink.filter(r=>r.visible&&r.kind==='badge'),'R01 supersedes ordinary count ink; all special material/rank assertions remain').toEqual([]);
        const violations = bottomCounters.filter(r => r.bottomGapCSS < 2);
        const chrome = await page.locator('.level,#level-number,#moves,#field-difficulty,#stock-status,#game-root,#banner-slot').evaluateAll(items => items.map(el => {
          const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
          return { id: el.id, text: el.textContent, x: rect.x, y: rect.y, width: rect.width, height: rect.height, font: style.fontSize, visible: rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' };
        }));
        const intersections=ink.filter(r=>r.visible&&r.kind==='strip').flatMap(word=>ink.filter(r=>r.id===word.id&&r.visible&&r.kind.startsWith('material')).filter(mark=>Math.min(word.bounds.x+word.bounds.width,mark.bounds.x+mark.bounds.width)>Math.max(word.bounds.x,mark.bounds.x)&&Math.min(word.bounds.y+word.bounds.height,mark.bounds.y+mark.bounds.height)>Math.max(word.bounds.y,mark.bounds.y)).map(mark=>({id:word.id,word,mark})));
        if(!before)expect(intersections,'Separate visible marker/word ink cells').toEqual([]);
        rows.push({ intersections,id, dealId: deal.id, baseline: before, bannerIsLayoutReservationOnly: true, ink, violations, chrome });
        await page.screenshot({ path: `${folder}/${id}.png` });
        for (const [index, row] of bottomCounters.slice(0, 2).entries()) {
          const x = Math.max(0, row.bounds.x - 8), y = Math.max(0, row.bounds.y - 10);
          await page.screenshot({ path: `${folder}/${id}-counter${index}.png`, clip: { x, y,
            width: Math.min(width - x, row.bounds.width + 16), height: Math.min(height - y, row.bounds.height + 20) } });
        }
        if (!before) expect(violations, id + ' bottom visible ink needs>=2 CSSpx inside material frame').toEqual([]);
        const compact=await page.locator('#game-root').getAttribute('data-condensed-columns');
        if(!before&&compact&&width===320&&dpr===1&&deckPosition==='top'&&deckSide==='right'){
          const columns=JSON.parse(compact) as {column:number;ids:string[];caption:string}[];
          if(columns.length){
            const item=columns[0],root=(await page.locator('#game-root').boundingBox())!;
            const frame=boardFrame(root.width,root.height,deckPosition,deal),positions=layout(board,deal,frame,deckSide,deckPosition);
            const top=positions.poses.find(p=>p.id===board.tableau[item.column].at(-1))!;
            const beforeRead=JSON.parse((await page.evaluate(()=>localStorage.getItem('asoc-solitaire.save.v1')))!);
            await page.locator('#inspect').tap();await page.touchscreen.tap(root.x+frame.offsetX+top.x*frame.unit,root.y+top.y*frame.unit);
            await expect(page.locator('#inspect-dialog')).toBeVisible();await expect(page.locator('#word-stack')).toBeVisible();
            await page.locator('#word-stack>summary').tap();
            expect(await page.locator('#word-stack li').evaluateAll(items=>items.map(el=>(el as HTMLElement).dataset.cardId))).toEqual(item.ids);
            const afterRead=JSON.parse((await page.evaluate(()=>localStorage.getItem('asoc-solitaire.save.v1')))!);
            expect(afterRead.profile).toEqual(beforeRead.profile);expect(afterRead.attempt.board).toEqual(beforeRead.attempt.board);
          }
        }

        await context.close();
      }
    }
    writeFileSync(`${folder}/bounds.json`, JSON.stringify(rows, null, 2));
    expect(errors).toEqual([]);
  });
}
