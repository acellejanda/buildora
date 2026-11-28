// Real template/scripts in Edge; API fixtures only. No database access/writes.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import hbs from 'handlebars';

const csrf = 'a'.repeat(64);
const requests = [];
const testScript="\nconst $=id=>document.getElementById(id),assert=(v,m)=>{if(!v)throw Error(m);};\nconst wait=async(fn,m)=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Timeout: '+m);};\nconst nav=async key=>{document.querySelector('[data-page=\"'+key+'\"]').click();await wait(()=>$('content').getAttribute('aria-busy')==='false','page '+key);};\ntry{\n await wait(()=>$('content').getAttribute('aria-busy')==='false'&&!$('refresh').disabled,'loaded');\n assert(document.querySelector('.session-message')?.textContent.includes('Welcome back'),'Welcome message shown');\n const header=document.querySelector('.workspace-header');assert(getComputedStyle(header).display==='flex','Header visible');\n const unlinked=location.pathname==='/unassigned';\n if(unlinked){assert(!$('missingProfile').classList.contains('hidden'),'Missing profile guidance');await nav('profile');assert($('content').textContent.includes('Signed-in account'),'Account available without worker profile');}\n else{\n  for(const key of ['attendance','schedules','assignments','skills','notifications','profile','dashboard']){await nav(key);assert(document.querySelector('[data-page=\"'+key+'\"]').getAttribute('aria-current')==='page','Active menu');assert(document.documentElement.scrollWidth<=innerWidth+1,'No horizontal overflow on '+key);}\n  await nav('attendance');await wait(()=>$('content').querySelector('table'),'attendance table');\n  assert($('content').querySelector('th').scope==='col','Accessible column headers');\n  if(innerWidth<1024){\n   $('menu').click();await wait(()=>$('mainContent').inert,'Background inactive');assert(!$('sidebar').inert,'Sidebar accessible');\n   document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await wait(()=>!$('mainContent').inert&&$('sidebar').inert,'Navigation closed');\n  }\n  await nav('notifications');assert($('content').textContent.includes('No updates yet'),'Helpful empty notifications');\n }\n assert(document.documentElement.scrollWidth<=innerWidth+1,'Page fits viewport');const signout=document.querySelector('form[action=\"/logout\"]');let sent=0;signout.addEventListener('submit',e=>{if(!e.defaultPrevented){sent++;e.preventDefault();}});\n signout.requestSubmit();assert($('signoutDialog').open,'Signout requires confirmation');assert(sent===0,'No logout before confirmation');\n $('cancelSignout').click();assert(!$('signoutDialog').open&&sent===0,'Cancel preserves session');\n signout.requestSubmit();assert($('signoutDialog').textContent.includes('Test Worker'),'Account name in confirmation');$('confirmSignout').click();assert(sent===1&&!$('signoutDialog').open,'Confirmed logout submitted once');assert(signout.querySelector('input[name=\"_csrf\"]').value,'CSRF retained');\n $('uiResult').textContent='UI_PASS';\n}catch(e){$('uiResult').textContent='UI_FAIL: '+e.message;}\n";
const html=hbs.compile(await readFile('views/workforce/worker.xian','utf8'))({name:'Test Worker',csrfToken:csrf,welcomeMessage:'Welcome back, Test Worker!'}).replace('</body>','<output id="uiResult" style="position:fixed;bottom:0;left:0;z-index:100">RUNNING</output><script type="module">'+testScript+'</script></body>');
const server = createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/workforce/api/me/')){
 const endpoint=url.pathname.split('/').at(-1);requests.push({method:req.method,endpoint});assert.equal(req.method,'GET');res.setHeader('Content-Type','application/json');
 const unlinked=req.headers.referer?.includes('/unassigned');
 const profile={id:11,first_name:'Test',last_name:'Worker',worker_code:'TEST-11',employment_status:'Active',employment_type:'Daily',hire_date:'2026-01-01'};
 const data=endpoint==='profile'?{linked:!unlinked,account:{name:'Test Worker',email:'worker@example.test'},profile:unlinked?null:profile}:endpoint==='dashboard'?{attendance:{verified_hours:8,attended_days:1,pending_records:0},upcomingShifts:1,activeProjects:1,openTasks:0,workSummary:{verified_records:0,verified_hours:0},from:'2026-11-01',today:'2026-11-12',upcomingSchedules:[],activeAssignments:[]}:endpoint==='attendance'?[{attendance_date:'2026-11-12',time_in:'08:00',time_out:'17:00',total_work_hours:9,attendance_status:'Present',verification_status:'Verified',remarks:'Approved attendance record'}]:[];
 res.end(JSON.stringify({success:true,data,pagination:{page:1,total:Array.isArray(data)?data.length:0,totalPages:1}}));return;
 }
  if(url.pathname==='/'||url.pathname==='/unassigned'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  let file=url.pathname==='/workforce/ui.js'?'views/workforce/ui.js':path.join('public',url.pathname);
  const resolved=path.resolve(file);assert.ok(resolved.startsWith(path.resolve('public')+path.sep)||resolved===path.resolve('views/workforce/ui.js'));
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'image/png');res.end(await readFile(file));
 }catch(e){res.statusCode=500;res.end('Test fixture failure');console.error(e.message);}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const [name,width,height,url]of [['desktop',1366,900,'/'],['mobile',390,700,'/'],['unassigned',1366,900,'/unassigned']]){
  const tempRoot=path.resolve(os.tmpdir());const profile=await mkdtemp(path.join(tempRoot,'buildora-worker-ui-'));
  try{
   const browser=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--user-data-dir='+profile,'--dump-dom','--virtual-time-budget=15000',`--window-size=${width},${height}`,`http://127.0.0.1:${server.address().port}${url}`],{windowsHide:true,stdio:['ignore','pipe','pipe']});
   let output='';browser.stdout.on('data',data=>{output+=data;});browser.stderr.resume();const timeout=setTimeout(()=>browser.kill(),45000);
   try{await new Promise((resolve,reject)=>{browser.once('error',reject);browser.once('exit',resolve);});const result=output.match(/<output id="uiResult"[^>]*>([^<]+)<\/output>/)?.[1];assert.equal(result,'UI_PASS',name+': '+result);console.log('PASS:',name,'Worker navigation, records, profile guidance, accessibility and responsive layout.');}
   finally{clearTimeout(timeout);}
  }finally{const target=path.resolve(profile);assert.equal(path.dirname(target),tempRoot);assert.ok(path.basename(target).startsWith('buildora-worker-ui-'));await rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
 }
 assert.ok(requests.every(r=>r.method==='GET'));

 console.log('PASS: Worker portal remained read-only. API fixtures used; no database changes.');
}finally{await new Promise(resolve=>server.close(resolve));}
