import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
const servers=[spawn('python3',['-m','http.server','4176','--bind','127.0.0.1','--directory',process.cwd()],{stdio:'ignore'}),
 spawn('node',['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4175','--strictPort'],{cwd:'../solitaire-r255-before',stdio:'ignore'})];
for(const port of [4175,4176])for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:'+port)).ok)break;}catch{}if(i===59)throw Error('Local review server unavailable:'+port);await new Promise(r=>setTimeout(r,200));}
const out='.recording/r255-review';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:360,height:640},deviceScaleFactor:1,isMobile:true,hasTouch:true});
const rows=[];
try{
 for(const view of ['coins','helpers','slot','victory','tasks','settings']){
  await page.goto('http://127.0.0.1:4176/docs/qa/issue255/preview.html?view='+view);await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:out+'/'+view+'.png'});
  rows.push({view,viewport:[360,640],kind:'PROPOSED_VISUAL_MOCK_NOT_SDK_OR_GAMEPLAY_EVIDENCE',text:await page.locator('#panel').innerText()});
 }
 await page.goto('http://127.0.0.1:4175');await page.waitForSelector('#app[data-ready=true]');
 if(await page.locator('#home-play').isVisible())await page.locator('#home-play').tap();await page.waitForTimeout(1600);
 for(const selector of ['#learn-rule [data-lesson-close]','#learn [data-close]'])if(await page.locator(selector).first().isVisible())await page.locator(selector).first().tap();
 await page.evaluate(()=>{const b=document.querySelector('#banner-slot');b.hidden=false;b.style.height='60px'});await page.waitForTimeout(500);
 await page.screenshot({path:out+'/L81-before.png'});
 const css=readFileSync('docs/qa/issue255/HUD_PREVIEW.css','utf8').replace('</style>','');await page.addStyleTag({content:css});
 await page.locator('#moves-caption').evaluate(n=>n.textContent='Ходы');await page.waitForTimeout(200);
 await page.screenshot({path:out+'/L81-hud-proposal.png'});
 rows.push({kind:'REAL_PR254_DOM_PLUS_PROPOSED_HUD_CSS',hud:await page.locator('#game>.level').evaluate(n=>({rect:n.getBoundingClientRect().toJSON(),text:n.innerText,movesFont:getComputedStyle(n.querySelector('#moves')).fontSize})),banner:'60CSS layout reservation only; no SDK claim'});
 writeFileSync(out+'/PROVENANCE.json',JSON.stringify(rows,null,2));
}finally{await browser.close();for(const server of servers)server.kill('SIGTERM');}
