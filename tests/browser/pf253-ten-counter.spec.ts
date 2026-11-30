import {test,expect,type Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import sharp from 'sharp';
import {semanticSequences} from '../../src/content/semantic-sequences';
import {Kind,sourceCard} from '../../src/domain/hitapps-rules';
import {applyBoard,freshSave} from '../../src/domain/engine';
import {playerActionAllowed} from '../../src/domain/player-actions';
import {independentStep} from '../../tools/qa/playtest246-policy';
import type {Board,BoardCommand,Deal} from '../../src/domain/types';
test.skip(process.env.ASOC_PF253_TEN!=='1','Render-only production scene fixture; never admitted into runtime issuance');
const sequence=semanticSequences[0],leader=sequence.id,wordIds=sequence.members.map(m=>m.id);
const deal:Deal={id:'pf253-render-only-ten-members',version:1,title:sequence.title,editorialStatus:'RENDER_FIXTURE_NOT_ISSUED',winningPath:[],
  cards:{[leader]:{id:leader,category:leader,leader:true,ordered:true,text:sequence.title,explanation:sequence.criterion},
    ...Object.fromEntries(sequence.members.map(m=>[m.id,{id:m.id,category:leader,text:m.label,explanation:sequence.criterion}])),
    filler:{id:'filler',category:'filler',leader:true,text:'Фигуры',explanation:'Отдельная тема'},
    square:{id:'square',category:'filler',text:'Квадрат',explanation:'Фигура'}},
  hitapps:{policy:'hitapps-rules4-v1',assemblies:[]},
  initial:{rulesVersion:4,phase:'playing',tableau:[[...wordIds].reverse(),[],[],[],[]],foundations:[[leader],[],[],[],[]],stock:['square','filler'],waste:[],collected:[],
    faceUp:[leader,...wordIds],movesLeft:50,hitapps:{move:0,spent:[],generatedGold:0,cards:{[leader]:sourceCard(Kind.category),
      ...Object.fromEntries(wordIds.map((id,i)=>[id,{...sourceCard(Kind.word),order:i+1}])),filler:sourceCard(Kind.category),square:sourceCard(Kind.word)}}}};
const states:{board:Board;events:unknown[];command?:BoardCommand}[]=[{board:deal.initial,events:[]}];
for(let n=0;n<10;n++){
  const command:BoardCommand={type:'transfer',from:{kind:'tableau',index:0},to:{kind:'foundation',index:0},root:9-n};
  const board=states.at(-1)!.board;expect(playerActionAllowed(board,deal,command)).toBe(true);
  const next=applyBoard(board,command,deal);if(typeof next==='string')throw Error(next);
  expect(independentStep(board,command,deal).board).toEqual(next.board);
  states.push({board:next.board,events:next.events,command});
}
// The extra stock keeps the same deck/5-column geometry and lets the real category
// completion render before the whole-game result. It is a measurement fixture only.
async function sceneCall(page:Page,operation:string,payload:unknown){
  const cdp=await page.context().newCDPSession(page);
  try{
    const proto=await cdp.send('Runtime.evaluate',{expression:'Object.prototype'});
    const objects=await cdp.send('Runtime.queryObjects',{prototypeObjectId:proto.result.objectId!});
    const out=await cdp.send('Runtime.callFunctionOn',{objectId:objects.objects.objectId!,returnByValue:true,
      arguments:[{value:{operation,payload}}],functionDeclaration:`function({operation,payload}){
        const scene=this.find(s=>s&&Object.prototype.hasOwnProperty.call(s,'views')&&s.views instanceof Map&&s.world&&s.options?.deal);
        if(!scene)throw Error('Actual production scene missing');
        if(operation==='install'){
          scene.options.getSave=()=>payload.save;scene.options.command=()=>{};scene.options.praise=()=>{};scene.options.reducedMotion=()=>true;
          scene.options.ready=active=>{active.presentedDealId=payload.deal.id;active.setEnabled(false);active.sync();};
          scene.setDeal(payload.deal);return true;
        }
        if(scene.presentedDealId!=='pf253-render-only-ten-members')return null;
        if(operation==='state'){
          scene.options.getSave().attempt.board=payload.board;
          if(payload.freezeCompletion){scene.showPraise=()=>{scene.time.paused=true;scene.tweens.pauseAll();};}
          scene.sync(payload.events,false,payload.command);scene.game.loop.wake();return true;
        }
        const rows=[],canvas=scene.sys.game.canvas.getBoundingClientRect(),zoom=canvas.width/scene.scale.width;
        const inspect=node=>{
          if(node.visible===false||node.alpha===0)return;
          if(node.type==='Text'&&/^(?:\\d+ \\/ \\d+|×\\d+)$/.test(node.text))rows.push({kind:'ordinaryCounter',text:node.text});
          if(node.name==='category-progress'&&node.getData('total')){
            const total=node.getData('total'),count=node.getData('count'),m=node.getWorldTransformMatrix(),points=[];
            for(let i=0;i<total;i++){
              const x=(i-(total-1)/2)*Math.min(11,(scene.cardW-28)/Math.max(1,total)),y=scene.cardH/2-20;
              points.push({x:canvas.x+(m.a*x+m.c*y+m.tx)*zoom,y:canvas.y+(m.b*x+m.d*y+m.ty)*zoom,filled:i<count});
            }
            rows.push({kind:'dots',total,count,commands:node.commandBuffer.length,points});
          }
          for(const child of node.list??[])inspect(child);
        };inspect(scene.world);return rows;
      }`});return out.result.value;
  }finally{await cdp.detach();}
}
for(const [width,height,dpr,banner] of [[320,480,1,90],[320,480,2.75,90],[360,640,1,60],[360,640,2.75,60],[393,851,1,60],[393,851,2.75,60]])
test(`actual scene dots0/10,1/10,9/10 and completion10/10 without ordinary numbers ${width}x${height} DPR${dpr}`,async({browser})=>{
  test.setTimeout(120000);
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,isMobile:true,hasTouch:true});const page=await context.newPage();
  await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true');if(await page.locator('#home-play').isVisible())await page.locator('#home-play').tap();
  await expect(page.locator('#game-root')).toHaveAttribute('data-dealing','0');
  await page.addStyleTag({content:'#banner-slot{display:block!important;min-height:'+banner+'px!important;height:'+banner+'px!important}'});
  const save=freshSave(deal,'render-only-ten');save.settings.reducedMotion=true;
  await sceneCall(page,'install',{deal,save});await expect.poll(()=>sceneCall(page,'measure',{})).not.toBeNull();
  const folder='.recording/pf253-ten/'+width+'x'+height+'-dpr'+dpr;mkdirSync(folder,{recursive:true});const measurements=[];
  for(const count of [0,1,8,9,10]){
    await sceneCall(page,'state',{...states[count],freezeCompletion:count===10});
    let ink:any[]=[];
    await expect.poll(async()=>{ink=await sceneCall(page,'measure',{});return ink?.some(row=>row.kind==='dots'&&row.total===10&&row.count===count);}).toBe(true);
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    expect(ink.filter(row=>row.kind==='ordinaryCounter'),'R01 removes visible count/fraction/packet ink').toEqual([]);
    const dots=ink.filter(row=>row.kind==='dots'&&row.total===10&&row.count===count);expect(dots.length).toBeGreaterThan(0);
    expect(dots.every(row=>row.commands>0)).toBe(true);
    const shot=await page.screenshot({path:folder+'/'+count+'-of-10.png'}),raster=await sharp(shot).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const samples=[];
    for(const row of dots)for(const point of row.points){
      const x=Math.min(raster.info.width-1,Math.max(0,Math.floor(point.x*raster.info.width/width))),y=Math.min(raster.info.height-1,Math.max(0,Math.floor(point.y*raster.info.height/height))),i=(y*raster.info.width+x)*4;
      const actual=[...raster.data.subarray(i,i+3)],expected=point.filled?[33,142,149]:[231,236,228];
      samples.push({x,y,actual,filled:point.filled});
      expect(Math.max(...actual.map((v,n)=>Math.abs(v-expected[n]))),'Actual filled/empty progress dot pixel').toBeLessThan(55);
    }
    measurements.push({renderOnlyFixture:true,count,ink,samples});
  }
  writeFileSync(folder+'/ink.json',JSON.stringify(measurements,null,2));await context.close();
});
