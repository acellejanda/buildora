// Real template/scripts in Edge; API fixtures only. No database access/writes.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import hbs from 'handlebars';

const csrf = 'a'.repeat(64);
const requests = [];
const testScript="\nconst $=id=>document.getElementById(id);\nconst assert=(v,m)=>{if(!v)throw Error(m);};\nconst wait=async(fn,m)=>{for(let i=0;i<250;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Timeout: '+m);};\ntry{\n const {confirmAction}=await import('/workforce/ui.js');\n const cancelled=confirmAction('Test attendance approval',{title:'Approve attendance?',confirmText:'Approve'});\n const confirmation=document.querySelector('.app-confirm-dialog');assert(confirmation.open,'App confirmation opens');\n const bounds=confirmation.getBoundingClientRect();assert(Math.abs((bounds.left+bounds.right)/2-innerWidth/2)<2&&Math.abs((bounds.top+bounds.bottom)/2-innerHeight/2)<2,'Confirmation centered in viewport');\n confirmation.querySelector('.app-confirm-actions button').click();assert(await cancelled===false,'Cancel does not approve');\n const accepted=confirmAction('Test attendance approval');document.querySelector('.app-confirm-actions .primary').click();assert(await accepted===true,'Confirm returns approval');\n\n await wait(()=>document.querySelector('[data-page=\"schedules\"]'),'navigation');\n await wait(()=>$('stats').children.length===4,'dashboard statistics');\n assert(!document.querySelector('.hr-quick-actions'),'No duplicate quick actions');\n assert(document.querySelector('.hr-operations-card'),'Operations card remains');\n document.querySelector('[data-page=\"schedules\"]').click();await wait(()=>$('table').querySelector('table'),'schedule records');\n $('add').click();await wait(()=>$('modal').open,'schedule form');\n const form=$('form');assert(form.elements.work_date.value==='','New schedule waits for worker assignment date');\n const chooseWorker=async(id)=>{form.elements.worker_id.value=id;form.elements.worker_id.dispatchEvent(new Event('change',{bubbles:true}));await wait(()=>!document.querySelector('.dt-assignment-context').textContent.includes('Loading'),'assignments loaded');};\n await chooseWorker('12');assert(form.elements.work_date.value==='','Multiple assignments need selection');\n const assignment=$('scheduleAssignmentChoice');assert(!assignment.parentElement.hidden,'Project choices shown');assignment.value='22';assignment.dispatchEvent(new Event('change',{bubbles:true}));assert(form.elements.work_date.value==='2026-12-20','Selected project start date filled');\n await chooseWorker('13');assert(form.elements.work_date.value==='','No assignment does not invent a work date');assert(document.querySelector('.dt-assignment-context').textContent.includes('manually'),'Manual fallback explained');\n await chooseWorker('11');assert(form.elements.work_date.value==='2026-12-15','Single assignment automatically supplies start date');\n [...document.querySelectorAll('.dt-shift-presets button')].find(b=>b.textContent.startsWith('Night')).click();\n assert(form.elements.start_time.value==='22:00'&&form.elements.end_time.value==='06:00'&&form.elements.shift_type.value==='Night','Night shortcut fills canonical times and shift');\n assert(document.querySelector('.dt-duration').textContent.includes('8h 0m')&&document.querySelector('.dt-duration').textContent.includes('next day'),'Night duration');\n $('fields').querySelector('.dt-calendar').click();await wait(()=>$('fields').querySelector('.dt-calendar-panel').matches(':popover-open'),'calendar in dialog');\n const calendar=$('fields').querySelector('.dt-calendar-panel');await wait(()=>calendar.querySelector('.dt-calendar-day:not(:disabled)'),'calendar days');assert(calendar.getBoundingClientRect().right<=innerWidth,'Calendar fits');\n calendar.querySelector('.dt-calendar-day:not(:disabled)').click();\n assert(form.elements.work_date.value,'Date selected');\n const dialog=$('modal').getBoundingClientRect(),save=$('save').getBoundingClientRect();assert(dialog.left>=0&&dialog.right<=innerWidth+1&&dialog.bottom<=innerHeight+1,'Dialog fits viewport');assert(save.bottom<=innerHeight+1,'Save remains visible');\n $('form').requestSubmit();await wait(()=>!$('modal').open,'schedule saved');\n document.querySelector('[data-page=\"assignments\"]').click();await wait(()=>$('pageTitle').textContent==='Project assignments','assignments');\n $('add').click();await wait(()=>$('modal').open,'assignment form');\n form.elements.start_date.value='2026-11-20';form.elements.start_date.dispatchEvent(new Event('change',{bubbles:true}));\n assert(form.elements.end_date.min==='2026-11-20','End date minimum follows start');\n form.elements.end_date.value='2026-11-19';form.elements.end_date.dispatchEvent(new Event('change',{bubbles:true}));assert(!form.elements.end_date.checkValidity(),'Reversed assignment dates rejected');\n $('cancel').click();assert(!$('modal').open,'Cancel closes');\n assert(document.documentElement.scrollWidth<=innerWidth+1,'No horizontal page overflow');\n document.querySelector('[data-page=\"dashboard\"]').click();await wait(()=>$('stats').children.length===4,'return to dashboard');await new Promise(r=>setTimeout(r,100));assert(document.documentElement.scrollWidth<=innerWidth+1,'Dashboard fits page');assert(document.querySelector('.hr-dashboard-grid').getBoundingClientRect().right<=innerWidth+1,'Dashboard panels fit viewport');\n $('uiResult').dataset.viewport=innerWidth+'x'+innerHeight; $('uiResult').textContent='UI_PASS';\n}catch(e){$('uiResult').textContent='UI_FAIL: '+e.message;}\n";
const template=hbs.compile(await readFile('views/workforce/hr-manager.xian','utf8'));
const html=template({name:'HR Test',csrfToken:csrf}).replace('</body>','<output id="uiResult" style="position:fixed;bottom:0;left:0;z-index:100">RUNNING</output><script type="module">'+testScript+'</script></body>');
const server = createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/workforce/api/')){
   const endpoint=url.pathname.split('/').at(-1);requests.push({method:req.method,endpoint});res.setHeader('Content-Type','application/json');
   if(req.method==='POST'){
    let text='';for await(const chunk of req)text+=chunk;const data=JSON.parse(text);
    assert.equal(endpoint,'schedules');assert.equal(data._csrf,csrf);assert.equal(data.worker_id,'11');assert.equal(data.start_time,'22:00');assert.equal(data.end_time,'06:00');assert.equal(data.shift_type,'Night');
    res.statusCode=201;res.end(JSON.stringify({success:true,message:'Saved'}));return;
   }
   if(endpoint==='schedule-assignments'){
    const workerId=url.pathname.split('/').at(-2);
    const data=workerId==='11'?[{id:21,project_name:'Test project',start_date:'2026-12-15',end_date:null}]:workerId==='12'?[{id:21,project_name:'Project A',start_date:'2026-12-15'},{id:22,project_name:'Project B',start_date:'2026-12-20'}]:[];
    res.end(JSON.stringify({success:true,data}));return;
   }
   const data=endpoint==='lookups'?{workers:[11,12,13].map(id=>({id,first_name:'Test',last_name:'Worker '+id,worker_code:'TEST-'+id,employment_status:'Active'})),projects:[{id:1,project_name:'Test project',project_status:'Active'}],skills:[]}:
    endpoint==='workers'?[]:endpoint==='statistics'?{totalWorkers:12,activeWorkers:10,inactiveWorkers:1,terminatedWorkers:1}:endpoint==='reports'?{operations:{pendingAttendance:3,scheduledToday:8,openAssignments:4,presentToday:6}}:[];
   res.end(JSON.stringify({success:true,data,newest_id:0,pagination:{page:1,total:0,totalPages:1}}));return;
  }
  if(url.pathname==='/'||url.pathname==='/unassigned'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  let file=url.pathname==='/workforce/ui.js'?'views/workforce/ui.js':path.join('public',url.pathname);
  const resolved=path.resolve(file);assert.ok(resolved.startsWith(path.resolve('public')+path.sep)||resolved===path.resolve('views/workforce/ui.js'));
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'image/png');res.end(await readFile(file));
 }catch(e){res.statusCode=500;res.end('Test fixture failure');console.error(e.message);}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
if(process.argv.includes('--screenshots'))await mkdir('artifacts',{recursive:true});
try{
 for(const [name,width,height,url]of [['desktop',1366,900,'/'],['mobile',390,700,'/']]){
  const tempRoot=path.resolve(os.tmpdir());const profile=await mkdtemp(path.join(tempRoot,'buildora-hr-forms-ui-'));
  try{
   const browser=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--user-data-dir='+profile,'--dump-dom',...(process.argv.includes('--screenshots')?['--screenshot='+path.resolve('artifacts/hr-dashboard-'+name+'.png')]:[]),'--virtual-time-budget=15000',`--window-size=${width},${height}`,`http://127.0.0.1:${server.address().port}${url}`],{windowsHide:true,stdio:['ignore','pipe','pipe']});
   let output='';browser.stdout.on('data',data=>{output+=data;});browser.stderr.resume();const timeout=setTimeout(()=>browser.kill(),45000);
   try{await new Promise((resolve,reject)=>{browser.once('error',reject);browser.once('exit',resolve);});const result=output.match(/<output id="uiResult"[^>]*>([^<]+)<\/output>/)?.[1];assert.equal(result,'UI_PASS',name+': '+result);console.log('Viewport:',name,output.match(/data-viewport="([^"]+)"/)?.[1]);console.log('PASS:',name,'HR calendar in dialog, shift presets, duration, form submission, date limits and layout.');}
   finally{clearTimeout(timeout);}
  }finally{const target=path.resolve(profile);assert.equal(path.dirname(target),tempRoot);assert.ok(path.basename(target).startsWith('buildora-hr-forms-ui-'));await rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
 }
 assert.equal(requests.filter(r=>r.method==='POST').length,2);
 assert.ok(requests.filter(r=>r.method!=='GET').every(r=>r.endpoint==='schedules'));
 console.log('PASS: Schedule form payloads verified against API fixtures; no database changes.');
}finally{await new Promise(resolve=>server.close(resolve));}
