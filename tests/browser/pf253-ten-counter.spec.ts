import {test,expect,type Page} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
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
          scene.sync(payload.events,false,payload.command);return true;
        }
        const rows=[],canvas=scene.sys.game.canvas.getBoundingClientRect(),zoom=canvas.width/scene.scale.width;
        const inspect=node=>{
          if(node.visible===false||node.alpha===0)return;
          if(node.type==='Text'&&/^\\d+ \\/ 10$/.test(node.text)){
            const t=node,w=t.canvas.width,h=t.canvas.height,p=t.context.getImageData(0,0,w,h).data;
            let l=w,r=-1,top=h,b=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(p[(y*w+x)*4+3]){l=Math.min(l,x);r=Math.max(r,x+1);top=Math.min(top,y);b=Math.max(b,y+1);}
            const card=t.parentContainer.parentContainer.parentContainer,c=card.getWorldTransformMatrix(),m=t.getWorldTransformMatrix(),det=c.a*c.d-c.b*c.c;
            const pts=[];for(const x of [l,r])for(const y of [top,b]){const a=x*t.width/w-t.displayOriginX,d=y*t.height/h-t.displayOriginY,wx=m.a*a+m.c*d+m.tx,wy=m.b*a+m.d*d+m.ty;
              pts.push({x:canvas.x+wx*zoom,y:canvas.y+wy*zoom,localY:(-c.b*(wx-c.tx)+c.a*(wy-c.ty))/det});}
            rows.push({text:t.text,gapCSS:(scene.cardH/2-8-Math.max(...pts.map(p=>p.localY)))*Math.hypot(c.c,c.d)*zoom,
              bounds:{x:Math.min(...pts.map(p=>p.x)),y:Math.min(...pts.map(p=>p.y)),width:Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x)),height:Math.max(...pts.map(p=>p.y))-Math.min(...pts.map(p=>p.y))}});
          }
          for(const child of node.list??[])inspect(child);
        };inspect(scene.world);return rows;
      }`});return out.result.value;
  }finally{await cdp.detach();}
}
for(const [width,height,dpr,banner] of [[320,480,1,90],[320,480,2.75,90],[360,640,1,60],[360,640,2.75,60],[393,851,1,60],[393,851,2.75,60]])
test(`actual scene counter0/10,1/10,9/10 and completion10/10 ${width}x${height} DPR${dpr}`,async({browser})=>{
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
    const expected=count+' / 10';let ink:any[]=[];
    await expect.poll(async()=>{ink=await sceneCall(page,'measure',{});return ink?.some(row=>row.text===expected);}).toBe(true);
    for(const row of ink.filter(row=>row.text===expected))expect(row.gapCSS).toBeGreaterThanOrEqual(2);
    measurements.push({renderOnlyFixture:true,count,ink});await page.screenshot({path:folder+'/'+count+'-of-10.png'});
  }
  writeFileSync(folder+'/ink.json',JSON.stringify(measurements,null,2));await context.close();
});
