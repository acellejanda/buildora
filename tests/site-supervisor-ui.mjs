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
const testScript = `
const $=id=>document.getElementById(id);
const assert=(v,m)=>{if(!v)throw Error(m);};
const visible=e=>!e.hidden&&getComputedStyle(e).display!=='none'&&e.getClientRects().length>0;
const wait=async(fn,m)=>{for(let i=0;i<250;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Timeout: '+m);};
const nav=async page=>{$('navigation').querySelector('[data-page="'+page+'"]').click();await wait(()=>$('content').getAttribute('aria-busy')==='false'&&!$('content').textContent.startsWith('Loading'),'navigation '+page);assert(document.querySelector('[data-page="'+page+'"]').getAttribute('aria-current')==='page','Active menu '+page);};
try{
 await wait(()=>$('content').getAttribute('aria-busy')==='false'&&!$('refresh').disabled,'initial data');
 if(location.pathname==='/unassigned'){
  await nav('attendance');assert(!visible($('recordAttendance')),'No attendance action without project assignment');
  $('recordAttendance').dispatchEvent(new MouseEvent('click',{bubbles:true}));assert(!$('attendanceDialog').open,'No unauthorized modal');
 }else{
  await nav('schedules');assert($('pageTitle').textContent==='Work schedules','Schedule title');
  assert(!visible($('recordAttendance')),'Record Attendance hidden on schedules');
  $('recordAttendance').dispatchEvent(new MouseEvent('click',{bubbles:true}));assert(!$('attendanceDialog').open,'Schedule page cannot open attendance modal');
  assert($('content').textContent.includes('10:30 PM')&&$('content').textContent.includes('6:15 AM'),'12-hour schedule times: '+$('content').textContent);
  assert($('content').textContent.includes('Read-only schedules'),'Read-only explanation');
  assert(!$('content').querySelector('button.primary:not([type="submit"])'),'No schedule create/edit action');
  for(const page of ['workers','assignments','reports','dashboard']){await nav(page);assert(!visible($('recordAttendance')),'No attendance action on '+page);}
  await nav('attendance');assert(visible($('recordAttendance')),'Attendance action visible on attendance page');
  $('recordAttendance').click();await wait(()=>$('attendanceDialog').open&&!$('attendanceWorker').disabled,'eligible workers');
  assert($('saveAttendance').disabled,'Choose a worker before submitting');
  assert($('attendanceDialog').querySelectorAll('.dt-time select').length===6,'Two hour-minute-AM/PM pickers');
  assert($('attendanceDialog').querySelector('.dt-calendar'),'Calendar control');
  const bounds=$('attendanceDialog').getBoundingClientRect(),footer=document.querySelector('.attendance-footer').getBoundingClientRect();
  assert(bounds.left>=0&&bounds.right<=innerWidth&&bounds.top>=0&&bounds.bottom<=innerHeight+1,'Dialog fits viewport');
  assert(footer.bottom<=innerHeight+1,'Modal actions remain visible');
  $('cancelAttendance').click();await wait(()=>!$('attendanceDialog').open,'cancel modal');
  await wait(()=>document.activeElement===$('recordAttendance'),'return keyboard focus');
  $('recordAttendance').click();await wait(()=>$('attendanceDialog').open&&!$('attendanceWorker').disabled,'reopen modal');
  location.hash='schedules';await wait(()=>$('pageTitle').textContent==='Work schedules','hash navigation');assert(!$('attendanceDialog').open,'Navigation closes attendance modal');
  await nav('attendance');$('recordAttendance').click();await wait(()=>!$('attendanceWorker').disabled,'worker selection');
  $('attendanceWorker').value='11';$('attendanceWorker').dispatchEvent(new Event('change'));
  const pick=(id,values)=>{$(id).closest('.dt-time').querySelectorAll('select').forEach((s,i)=>{s.value=values[i];s.dispatchEvent(new Event('change',{bubbles:true}));});};
  pick('timeIn',['08','00','AM']);pick('timeOut',['07','00','AM']);
  $('attendanceForm').requestSubmit();await wait(()=>$('attendanceError').textContent.includes('later than'),'reversed-time validation');assert($('attendanceDialog').open,'Validation keeps form open');
  $('attendanceStatus').value='Absent';$('attendanceStatus').dispatchEvent(new Event('change'));assert($('timeIn').disabled&&$('timeOut').disabled,'Absent disables time fields');
  $('attendanceStatus').value='Present';$('attendanceStatus').dispatchEvent(new Event('change'));pick('timeIn',['08','00','AM']);pick('timeOut',['05','00','PM']);
  $('attendanceForm').requestSubmit();await wait(()=>!$('attendanceDialog').open,'successful submit');
  await nav('schedules');assert(!visible($('recordAttendance')),'Action stays hidden after attendance submission');
 }
 assert(document.documentElement.scrollWidth<=innerWidth+1,'No page-level horizontal overflow');
 $('uiResult').textContent='UI_PASS';
}catch(e){$('uiResult').textContent='UI_FAIL: '+e.message;}
`;
const template = hbs.compile(await readFile('views/workforce/site-supervisor.xian', 'utf8'));
const html = template({ name: 'UI Test Supervisor', csrfToken: csrf }).replace('</body>', '<output id="uiResult" style="position:fixed;bottom:0;left:0;z-index:100">RUNNING</output><script type="module">' + testScript + '</script></body>');
const row = { id: 11, worker_name: 'Test Worker', first_name: 'Test', last_name: 'Worker', worker_code: 'TEST-11', work_date: '2026-11-11', start_time: '22:30:00', end_time: '06:15:00', shift_type: 'Night', schedule_status: 'Scheduled', employment_status: 'Active' };
const server = createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/workforce/api/supervisor/')){
   const endpoint=url.pathname.split('/').at(-1);requests.push({method:req.method,endpoint});
   res.setHeader('Content-Type','application/json');
   if(req.method==='POST'){
    let text='';for await(const chunk of req)text+=chunk;const data=JSON.parse(text);
    assert.equal(endpoint,'attendance');assert.equal(data._csrf,csrf);assert.equal(data.worker_id,'11');assert.equal(data.time_in,'08:00');assert.equal(data.time_out,'17:00');assert.equal(data.attendance_status,'Present');
    res.statusCode=201;res.end(JSON.stringify({success:true,message:'Test attendance submitted for HR review.'}));return;
   }
   const unassigned=req.headers.referer?.includes('/unassigned');
   const data=endpoint==='context'?{assigned:!unassigned,projects:unassigned?[]:[{id:1,project_name:'Test Project',project_status:'Active'}]}:
    endpoint==='dashboard'?{assignedWorkers:1,attendance:{records:1,present:1,pending:1,verified_hours:8},scheduledToday:1,pendingTasks:0,upcomingSchedules:[row],tasks:[],today:'2026-11-11'}:
    endpoint==='reports'?{from:'2026-11-01',to:'2026-11-11',attendance:[],daily:[],progress:[]}:
    endpoint==='eligible-workers'||endpoint==='workers'||endpoint==='schedules'?[row]:[];
   res.end(JSON.stringify({success:true,data,pagination:{page:1,total:Array.isArray(data)?data.length:0,totalPages:1},hasMore:false}));return;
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
  const tempRoot=path.resolve(os.tmpdir());const profile=await mkdtemp(path.join(tempRoot,'buildora-supervisor-ui-'));
  try{
   const browser=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--user-data-dir='+profile,'--dump-dom','--virtual-time-budget=15000',`--window-size=${width},${height}`,`http://127.0.0.1:${server.address().port}${url}`],{windowsHide:true,stdio:['ignore','pipe','pipe']});
   let output='';browser.stdout.on('data',data=>{output+=data;});browser.stderr.resume();const timeout=setTimeout(()=>browser.kill(),45000);
   try{await new Promise((resolve,reject)=>{browser.once('error',reject);browser.once('exit',resolve);});const result=output.match(/<output id="uiResult"[^>]*>([^<]+)<\/output>/)?.[1];assert.equal(result,'UI_PASS',name+': '+result);console.log('PASS:',name,'real Supervisor navigation, action visibility, modal, controls, validation and layout.');}
   finally{clearTimeout(timeout);}
  }finally{const target=path.resolve(profile);assert.equal(path.dirname(target),tempRoot);assert.ok(path.basename(target).startsWith('buildora-supervisor-ui-'));await rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
 }
 assert.equal(requests.filter(r=>r.method==='POST').length,2);
 assert.ok(requests.filter(r=>r.method!=='GET').every(r=>r.endpoint==='attendance'));
 console.log('PASS: Only Attendance submissions were made; schedule operations stayed read-only. API fixtures used; no database changes.');
}finally{await new Promise(resolve=>server.close(resolve));}
