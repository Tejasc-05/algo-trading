const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const fs = require('fs');
const assert = require('node:assert/strict');
const output = process.env.UI_OUTPUT || process.cwd()+'/docs/design/screenshots';
fs.mkdirSync(output, { recursive: true });
const base = process.env.UI_BASE_URL || 'http://127.0.0.1:5173';
let savedGraph = null;
let saveFails = false;
const routes=['/','/login','/signup','/forgot-password','/reset-password','/verify-email','/dashboard','/strategy-builder','/paper-trading','/live-trading','/sentiment','/portfolio','/settings'];
const metrics={total:0,reviewed:0,evaluated:0,excluded:0,accuracy:null,macro_f1:null,per_class:{},confusion_matrix:{},interpretation:'No reviewed headlines yet.'};
const equity_curve=Array.from({length:24},(_,i)=>({date:`2026-10-${String(i+1).padStart(2,'0')}T10:00:00Z`,value:10000+Math.round(i*22+Math.sin(i*1.2)*90)}));
const trades=[{id:'trade-1',symbol:'BTC/USDT',side:'buy',quantity:0.01,price:67240,pnl:24.8,fee:0.67,executed_at:'2026-10-24T10:30:00Z'},{id:'trade-2',symbol:'ETH/USDT',side:'sell',quantity:0.2,price:2540,pnl:-8.2,fee:0.5,executed_at:'2026-10-24T09:30:00Z'}];
const portfolio={total_value:10578.5,daily_pnl:42.5,daily_pnl_percent:.4,weekly_pnl:180.5,weekly_pnl_percent:1.74,total_return_pct:5.78,cash_balance:9900,positions:[]};
const strategies=[{id:'fixture-1',name:'RSI momentum',description:'Oversold entry with a defined exit',status:'draft',current_version:1}];
let populated=true, fail=false, populatedPaper=false, paperActive=true;
const paperAccount=()=>({id:"paper-fixture",name:"RSI paper fixture",symbol:"BTC/USDT",timeframe:"1h",market_type:"spot",leverage:1,currency:"USDT",is_active:paperActive,balance:9900,equity:10578.5,total_pnl:578.5,total_pnl_percent:5.78,margin_used:0,diagnostics:{reason:"UI fixture: waiting for the next closed candle.",checked_at:new Date().toISOString(),worker_checked_at:new Date().toISOString()}});
async function fixture(route){const req=route.request();const p=new URL(req.url()).pathname.replace(/^\/api/,'');let data;
 if(p==='/auth/browser/session') data={user:{id:'ui-fixture',full_name:'Alex Morgan',email:'ui-fixture@example.test'},csrf_token:'isolated-fixture'};
 else if(fail && p==='/portfolio') return route.fulfill({status:503,json:{detail:'Portfolio temporarily unavailable. Try again.'}});
 else if(p==='/portfolio')data=populated?portfolio:{};
 else if(p==='/portfolio/performance')data=populated?{equity_curve,win_rate_pct:66.7,sharpe_ratio:1.4,max_drawdown_pct:2.1}:{equity_curve:[],win_rate_pct:null,sharpe_ratio:null,max_drawdown_pct:null};
 else if(p==='/strategies' && req.method()==='POST' || p==='/strategies/fixture-1' && req.method()==='PUT') { if(saveFails) return route.fulfill({status:400,json:{detail:'Unable to save this strategy. Try again.'}}); const body=req.postDataJSON(); savedGraph=body.graph; data={...strategies[0],name:body.name}; }
 else if(p==='/strategies')data=populated?strategies:[];
 else if(p==='/strategies/fixture-1/validate')data={valid:true,errors:[]};
 else if(p==='/strategies/fixture-1/execute')data={signals:[]};
 else if(p==='/paper-trading/accounts')data=populatedPaper?[paperAccount()]:[];
 else if(p==='/paper-trading/account')data=paperAccount();
 else if(p==='/paper-trading/positions')data=[];
 else if(p==='/paper-trading/performance')data={equity_curve:equity_curve.map((x,i)=>({...x,date:`2026-10-${String(i+1).padStart(2,'0')}T10:00:00Z`}))};
 else if(p==='/paper-trading/stop'){paperActive=false;data=paperAccount();}
 else if(p==='/paper-trading/resume'){paperActive=true;data=paperAccount();}
 else if(p==='/paper-trading/trades')data=populated?trades:[];
 else if(p==='/paper-trading/usage')data={active_bots:0};
 else if(p==='/live/readiness')data={ready:false,checks:[{key:'production_execution',passed:false,message:'Production execution is disabled.'},{key:'email_verified',passed:true,message:'Email verified'},{key:'mfa_enabled',passed:false,message:'Enable an authenticator in Settings.'}]};
 else if(p==='/security/status')data={email_verified:true,mfa_enabled:false,recent_mfa:false};
 else if(p==='/sentiment/status')data={provider:'rss',news_configured:false,model_configured:false};
 else if(p.startsWith('/sentiment/health/'))data={sources:[],message:'No sources configured.'};
 else if(p.startsWith('/sentiment/reviews/'))data={items:[],metrics};
 else if(p.startsWith('/sentiment/'))data={symbol:'BTC',score:null,label:null,confidence:null,articles:[],warnings:[],counts:{positive:0,negative:0,neutral:0},as_of:'2026-10-24T10:00:00Z',provider:'rss',aggregation:{},quality:{status:'attention',headline_count:0,fresh_headlines:0,publisher_count:0,checked_at:'2026-10-24T10:00:00Z',checks:[{key:'sample',status:'attention',message:'No current headline sample is available.'}],flagged_headlines:[],interpretation:'Configure the news source and model, then refresh to collect evidence.'}};
 else if(p==='/auth/browser/login'||p==='/auth/browser/register') return route.fulfill({status:400,json:{detail:'This is an isolated UI validation error.'}});
 else if(p==='/auth/forgot-password')data={message:'If an account exists, a reset link has been sent.'};
 else if(p==='/strategies/validate-graph')data={valid:true,errors:[]};
 else data=[];
 await route.fulfill({json:data});
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000}});await context.route('**/api/**',fixture);await context.routeWebSocket('**/ws',()=>{});const page=await context.newPage();const expectedDiagnostics=[];const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='warning'||msg.type()==='error'){if(/Failed to load resource:.*status of (400|503)|You have Reduced Motion enabled/.test(msg.text())) expectedDiagnostics.push(msg.text()); else errors.push(msg.text())}});let report=[];
 for(const width of (process.env.UI_INTERACTIONS_ONLY ? [] : [1440,768,390])){await page.setViewportSize({width,height:1000});for(const path of routes){await page.goto(base+path);await page.waitForTimeout(500);let layout=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,h1:document.querySelectorAll('h1').length}));await page.screenshot({path:output+'/'+(path==='/'?'landing':path.slice(1))+`-${width}.png`,fullPage:true});const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();report.push({path,width,...layout,violations:axe.violations.map(x=>({id:x.id,impact:x.impact,nodes:x.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))});console.log(width,path,'overflow',layout.scroll-layout.width,'axe',axe.violations.map(x=>x.id).join(','));}}

 const checks=[];
 async function check(name, fn){await fn();checks.push(name);console.log('PASS',name)}
 await page.setViewportSize({width:1440,height:1000});
 await check('Example strategy tabs support keyboard and update content',async()=>{await page.goto(base);await page.getByRole('tab',{name:'Momentum',exact:true}).focus();await page.keyboard.press('ArrowRight');await page.getByRole('tabpanel').getByText('Moving average · 50',{exact:true}).waitFor();assert.equal(await page.getByRole('tab',{name:'Trend',exact:true}).getAttribute('aria-selected'),'true')});
 await check('Equity chart renders its data and axes',async()=>{await page.goto(base+'/dashboard');await page.locator('.recharts-area-curve').waitFor();await page.waitForFunction(()=>document.querySelector('.recharts-xAxis-tick-labels')?.textContent.includes('Oct'));assert.ok(await page.locator('.recharts-xAxis-tick-labels').textContent());assert.equal(await page.locator('.recharts-area-curve').count(),1)});
 await check('Sidebar collapses and returns without losing navigation',async()=>{await page.getByRole('button',{name:'Collapse sidebar',exact:true}).click();await page.getByRole('button',{name:'Expand sidebar',exact:true}).click();assert.equal(await page.getByRole('navigation',{name:'Main navigation',exact:true}).getByRole('link').count(),7)});
 await check('Notification dialog traps focus, closes on Escape and restores focus',async()=>{const trigger=page.getByRole('button',{name:/Notifications, /});await trigger.click();await page.getByRole('dialog').waitFor();await page.keyboard.press('Tab');assert.ok(await page.getByRole('dialog').evaluate(el=>el.contains(document.activeElement)));await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});assert.ok(await trigger.evaluate(el=>el===document.activeElement))});
 await check('Global search keyboard navigation opens settings',async()=>{await page.keyboard.press('ControlOrMeta+k');const search=page.getByRole('combobox',{name:'Search strategies, pairs and pages'});await search.fill('settings');await search.press('Enter');await page.waitForURL('**/settings')});
 await check('Settings tabs and security fields are accessible',async()=>{await page.getByRole('tab',{name:'Security',exact:true}).click();await page.getByLabel('Current password',{exact:true}).last().waitFor();await page.getByRole('tab',{name:'Billing',exact:true}).click();await page.getByText('No billing service is configured.').waitFor();await page.getByRole('tabpanel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.equal(audit.violations.length,0,JSON.stringify(audit.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))))});
 await check('Builder supports node insertion, editing and selection deletion',async()=>{await page.goto(base+'/strategy-builder');await page.locator('.react-flow__node').first().waitFor();const before=await page.locator('.react-flow__node').count();await page.getByRole('button',{name:'Add RSI node',exact:true}).click();assert.equal(await page.locator('.react-flow__node').count(),before+1);const added=page.locator('.react-flow__node').last();await added.getByRole('spinbutton').fill('20');assert.equal(await added.getByRole('spinbutton').inputValue(),'20');await page.getByRole('button',{name:'Delete selected nodes',exact:true}).click();assert.equal(await page.locator('.react-flow__node').count(),before)});
 await check('Builder drag insertion preserves editable canvas nodes',async()=>{const count=await page.locator('.react-flow__node').count();await page.getByRole('button',{name:'Add RSI node',exact:true}).dragTo(page.locator('.react-flow__pane'),{targetPosition:{x:220,y:100}});assert.equal(await page.locator('.react-flow__node').count(),count+1);await page.locator('.react-flow__node').last().getByRole('spinbutton').fill('18')});
 await check('Builder connects node handles and removes edges with deleted nodes',async()=>{
   const before=await page.locator('.react-flow__edge').count();
   await page.getByRole('button',{name:'Add Condition node',exact:true}).click();
   const target=page.locator('.react-flow__node').last();
   const source=page.locator('.react-flow__node').filter({has:page.getByRole('spinbutton')}).first();
   await page.getByRole('button',{name:'Fit View',exact:true}).click();
   await target.dragTo(page.locator('.react-flow__pane'),{targetPosition:{x:400,y:80}});
   const from=await source.locator('.react-flow__handle.source').boundingBox();
   const to=await target.locator('.react-flow__handle.target').boundingBox();
   await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
   await page.mouse.down();await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:15});await page.mouse.up();
   await page.waitForFunction(count=>document.querySelectorAll('.react-flow__edge').length===count,before+1,{timeout:3000});
   await target.click({position:{x:25,y:15}});
   await page.getByRole('button',{name:'Delete selected nodes',exact:true}).click();
   assert.equal(await page.locator('.react-flow__edge').count(),before);
 });
 await check('Builder template picker, save success and focused error feedback',async()=>{await page.locator('.builder-sources > summary').click();const picker=page.getByLabel('Prebuilt strategies',{exact:true});await picker.selectOption({index:1});page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Load Template',exact:true}).click();await page.getByRole('button',{name:'Save Strategy',exact:true}).click();await page.getByRole('dialog').waitFor();const input=page.getByRole('textbox',{name:'Strategy name',exact:true}).last();assert.ok(await input.evaluate(el=>el===document.activeElement));await input.fill('UI fixture strategy');await page.getByRole('button',{name:'Save strategy',exact:true}).last().click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.ok(savedGraph && savedGraph.nodes.length>0);saveFails=true;await page.getByRole('button',{name:'Save Strategy',exact:true}).click();await page.getByRole('button',{name:'Save strategy',exact:true}).last().click();await page.getByRole('alert').filter({hasText:'Unable to save this strategy'}).waitFor();await page.keyboard.press('Escape');saveFails=false});
 await check('Builder test output remains functional',async()=>{await page.getByRole('button',{name:'Test Run',exact:true}).click();await page.getByText('No BUY/SELL signals detected on the latest closed candle',{exact:true}).waitFor()});
 await check('Paper form switches spot/futures assumptions',async()=>{await page.goto(base+'/paper-trading');await page.getByLabel('Market',{exact:true}).selectOption('futures');await page.getByLabel('Leverage (1–10x)',{exact:true}).waitFor();await page.getByText('Simulation assumptions',{exact:true}).click();await page.getByLabel('Funding per 8 hours (%)',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Start new paper account',exact:true}).isDisabled(),true)});
 await check('Paper account pause and resume preserve account monitoring',async()=>{populatedPaper=true;await page.goto(base+'/paper-trading');await page.getByRole('button',{name:'Pause trading',exact:true}).click();await page.getByRole('button',{name:'Resume trading',exact:true}).waitFor();await page.getByRole('button',{name:'Resume trading',exact:true}).click();await page.getByRole('button',{name:'Pause trading',exact:true}).waitFor();await page.screenshot({path:output+'/paper-account-monitor.png',fullPage:true});populatedPaper=false});
 await check('Sentiment asset, refresh and optional review panel remain functional',async()=>{await page.goto(base+'/sentiment');await page.getByLabel('Sentiment asset',{exact:true}).selectOption('ETH');await page.getByRole('button',{name:'Refresh',exact:true}).click();await page.locator('summary').filter({hasText:'Advanced: optional accuracy review and exports'}).click();await page.getByText('No collected headlines for this asset.',{exact:false}).waitFor()});
 await check('Live execution and demo controls stay gated',async()=>{await page.goto(base+'/live-trading');assert.equal(await page.getByRole('button',{name:'Production disabled',exact:true}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Start Futures Demo',exact:true}).isDisabled(),true);await page.getByLabel('Environment',{exact:true}).selectOption('production');await page.getByText('Requires verified email and recent authenticator confirmation.',{exact:false}).waitFor()});
 await check('Authentication errors and password recovery success render inline',async()=>{for(const path of ['/login','/signup']){await page.goto(base+path);await page.getByLabel('Email',{exact:true}).fill('ui@example.test');await page.getByLabel('Password',{exact:true}).fill('fixture-password');await page.locator('form button[type=submit]').click();await page.getByRole('alert').filter({hasText:'isolated UI validation error'}).waitFor()}await page.goto(base+'/forgot-password');await page.getByLabel('Email',{exact:true}).fill('ui@example.test');await page.getByRole('button',{name:'Send Reset Link',exact:true}).click();await page.getByRole('status').filter({hasText:'If an account exists'}).waitFor()});
 await check('Dashboard empty and error states preserve layout and next actions',async()=>{populated=false;await page.goto(base+'/dashboard');await page.getByText('Your equity story starts with your first paper account.').waitFor();await page.screenshot({path:output+'/dashboard-empty.png',fullPage:true});fail=true;await page.reload();await page.getByRole('alert').filter({hasText:'Portfolio temporarily unavailable'}).waitFor();await page.screenshot({path:output+'/dashboard-error.png',fullPage:true});fail=false;populated=true});
 await check('Mobile More menu exposes all routes, closes and restores page scroll',async()=>{await page.setViewportSize({width:390,height:844});await page.goto(base+'/dashboard');await page.getByRole('button',{name:'More',exact:true}).click();const dialog=page.getByRole('dialog');assert.equal(await dialog.getByRole('link').count(),7);await dialog.getByRole('link',{name:'Settings',exact:true}).click();await page.waitForURL('**/settings');await dialog.waitFor({state:'hidden'});assert.notEqual(await page.locator('body').evaluate(el=>getComputedStyle(el).overflow),'hidden')});
 await check('Mobile canvas zoom controls are reachable and touch-sized',async()=>{
   await page.goto(base+'/strategy-builder');
   const zoom=page.getByRole('button',{name:'Zoom In',exact:true});
   await zoom.scrollIntoViewIfNeeded();
   const bounds=await zoom.boundingBox();
   const nav=await page.getByRole('button',{name:'More',exact:true}).boundingBox();
   assert.ok(bounds.width>=44 && bounds.height>=44 && bounds.y+bounds.height<nav.y);
   const before=await page.locator('.react-flow__viewport').getAttribute('style');
   await zoom.click();
   await page.waitForFunction(old=>document.querySelector('.react-flow__viewport').getAttribute('style')!==old,before);
 });
 await check('Reduced motion removes route and flow animation',async()=>{await page.emulateMedia({reducedMotion:'reduce'});await page.goto(base+'/strategy-builder');const durations=await page.locator('.route-content').evaluate(el=>({animation:getComputedStyle(el).animationDuration,transition:getComputedStyle(el).transitionDuration}));assert.ok(parseFloat(durations.animation)<.01);await page.screenshot({path:output+'/builder-reduced-motion.png',fullPage:true})});
 let performanceSample;
 await check('Representative chart and navigation motion sampled for frame stalls',async()=>{await page.emulateMedia({reducedMotion:'no-preference'});await page.setViewportSize({width:1440,height:1000});await page.goto(base+'/dashboard');await page.locator('.recharts-area-curve').waitFor();const sample=page.evaluate(()=>new Promise(resolve=>{const gaps=[];let last=performance.now();function frame(now){gaps.push(now-last);last=now;if(gaps.length<120)requestAnimationFrame(frame);else resolve({frames:gaps.length,over50ms:gaps.filter(x=>x>50).length,p95ms:gaps.sort((a,b)=>a-b)[Math.floor(gaps.length*.95)],maxMs:Math.max(...gaps)})}requestAnimationFrame(frame)}));await page.getByRole('button',{name:'Collapse sidebar',exact:true}).click();await page.getByRole('button',{name:'Expand sidebar',exact:true}).click();performanceSample=await sample;console.log('Frame sample',performanceSample)});
 await check('Landscape mobile menu stays within viewport and scrolls',async()=>{await page.setViewportSize({width:844,height:390});await page.getByRole('button',{name:'More',exact:true}).click();const bounds=await page.getByRole('dialog').boundingBox();assert.ok(bounds.y>=0 && bounds.y+bounds.height<=390);await page.getByRole('dialog').getByRole('link',{name:'Settings',exact:true}).click();await page.waitForURL('**/settings')});
 const overflow=report.filter(x=>x.scroll>x.width);const violations=report.filter(x=>x.violations.length);
 fs.writeFileSync(output+'/browser-report.json',JSON.stringify({fixtureNotice:'Isolated browser fixtures; no production service or credentials used.',report,checks,performanceSample,expectedDiagnostics:[...new Set(expectedDiagnostics)],errors:[...new Set(errors)]},null,2));
 assert.equal(overflow.length,0,'No page-level horizontal overflow');assert.equal(violations.length,0,'No automated WCAG A/AA violations in sampled states');assert.equal(errors.length,0,'No browser console warnings/errors');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)})
