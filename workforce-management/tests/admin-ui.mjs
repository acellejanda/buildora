// Real Admin template/scripts with isolated API fixtures; no database access.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import hbs from 'handlebars';
const csrf='b'.repeat(64),writes=[];
const test=`
const $=id=>document.getElementById(id),assert=(x,m)=>{if(!x)throw Error(m);};
const wait=async(fn,m)=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Timeout: '+m);};
const nav=async key=>{document.querySelector('[data-page="'+key+'"]').click();await wait(()=>$('content').getAttribute('aria-busy')==='false','page '+key);assert(document.querySelector('[data-page="'+key+'"]').getAttribute('aria-current')==='page','Active navigation');};
const action=label=>[...$('content').querySelectorAll('button')].find(b=>b.textContent===label);
const fill=(name,value)=>{const input=$('adminForm').elements.namedItem(name);assert(input,'Field '+name);input.value=value;};
const submit=async()=>{$('adminForm').requestSubmit();await wait(()=>!$('adminDialog').open,'modal saved');await wait(()=>$('content').getAttribute('aria-busy')==='false','saved table');};
try{
 await wait(()=>$('content').getAttribute('aria-busy')==='false','dashboard');assert(document.querySelectorAll('.admin-stat').length===4,'Real stats cards');
 await nav('users');assert(document.querySelectorAll('[data-account-group]').length===1,'Role Management has its own account table');assert(!document.querySelector('[data-account-group="workers"]'),'No workers on Role Management');
 assert(document.querySelector('[data-account-group="staff"]').textContent.includes('Test HR User'),'Staff account in staff table');
 assert(!document.querySelector('[data-account-group="staff"]').textContent.includes('Not linked'),'Staff table has no worker-link status');
 await nav('worker-accounts');assert($('pageTitle').textContent==='Workers Management','Worker page title');assert(!document.querySelector('[data-account-group="staff"]'),'No staff accounts on worker page');
 assert(document.querySelector('[data-account-group="workers"]').textContent.includes('Test Worker Account'),'Worker account in worker table');
 assert(document.querySelector('[data-account-group="workers"]').textContent.includes('TEST-11'),'Worker link shown');
 $('createUser').click();assert($('adminForm').elements.role_name.value==='Worker'&&$('adminForm').elements.role_name.disabled,'Workers Management creates Worker accounts');$('cancelDialog').click();
 await nav('users');$('createUser').focus();$('createUser').click();assert($('adminDialog').open,'Create modal');assert(![...$('adminForm').elements.role_name.options].some(o=>o.value==='Worker'),'Role Management creates staff accounts only');
 assert($('adminForm').elements.email.value===''&&$('adminForm').elements.password.value===''&&$('adminForm').elements.current_password.value==='','New form does not prefill admin credentials');
 assert($('adminForm').elements.email.readOnly&&$('adminForm').elements.current_password.readOnly,'Sensitive fields wait for deliberate input');
 assert($('adminForm').querySelectorAll('.password-toggle').length===3,'Show buttons for all three password fields');
 const currentPassword=$('adminForm').elements.current_password;
 currentPassword.value='Temporary-test';const toggle=currentPassword.parentElement.querySelector('.password-toggle');toggle.click();assert(currentPassword.type==='text'&&toggle.textContent==='Hide','Show password');toggle.click();assert(currentPassword.type==='password'&&currentPassword.value==='Temporary-test','Hide preserves typed value');currentPassword.value='';
 fill('name','UI Test User');fill('email','ui-worker@example.test');fill('role_name','HR Manager');fill('password','Test-password-123!');fill('password_confirmation','mismatch-value!');fill('current_password','Admin-password-123!');
 $('adminForm').requestSubmit();await wait(()=>$('formError').textContent.includes('does not match'),'Confirmation validation');
 fill('password_confirmation','Test-password-123!');await submit();assert(currentPassword.value===''&&currentPassword.type==='password','Password cleared and hidden on close');
 action('Edit').click();fill('name','Updated UI User');fill('role_name','Site Supervisor');fill('current_password','Admin-password-123!');await submit();
 action('Reset password').click();fill('password','New-password-123!');fill('password_confirmation','New-password-123!');fill('current_password','Admin-password-123!');await submit();
 await nav('workers');assert($('content').textContent.includes('Account Linked'),'Linked status');
 action('Create account').click();assert($('adminForm').elements.role_name.disabled&&$('adminForm').elements.role_name.value==='Worker','Worker role locked');
 fill('email','linked-ui@example.test');fill('password','Test-password-123!');fill('password_confirmation','Test-password-123!');fill('current_password','Admin-password-123!');await submit();
 action('Link existing').click();await wait(()=>!$('adminForm').elements.user_id.disabled,'eligible accounts');fill('user_id','51');fill('current_password','Admin-password-123!');await submit();
 await nav('roles');assert($('content').textContent.includes('users.manage'),'Permission matrix');assert(!$('content').querySelector('button'),'Shared grants read-only');
 await nav('activity');assert($('content').textContent.includes('USER_CREATED'),'Activity records');
 const search=$('content').querySelector('input[type=search]');search.value='USER_CREATED';search.form.requestSubmit();await wait(()=>$('content').getAttribute('aria-busy')==='false','activity search');
 await nav('users');$('createUser').click();$('cancelDialog').click();await wait(()=>!$('adminDialog').open,'Cancel');
 $('createUser').click();const e=new Event('cancel',{cancelable:true});$('adminDialog').dispatchEvent(e);await wait(()=>!$('adminDialog').open,'Escape');
 if(innerWidth<1024){$('menu').click();assert($('sidebar').classList.contains('open')&&!$('overlay').hidden,'Mobile navigation opens');$('overlay').click();assert(!$('sidebar').classList.contains('open')&&$('overlay').hidden,'Mobile navigation closes');}
 assert(document.documentElement.scrollWidth<=innerWidth+1,'No page horizontal overflow');
 $('createUser').click();const r=$('adminDialog').getBoundingClientRect();assert(r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1,'Modal fits viewport');$('cancelDialog').click();
 await nav('dashboard');$('uiResult').textContent='UI_PASS';
}catch(e){$('uiResult').textContent='UI_FAIL: '+e.message;}
`;
const html=hbs.compile(await readFile('views/workforce/admin.xian','utf8'))({name:'UI Test Administrator',csrfToken:csrf}).replace('</body>','<output id="uiResult" style="position:fixed;bottom:0;left:0;z-index:100">RUNNING</output><script type="module">'+test+'</script></body>');
const user={id:20,name:'Test HR User',email:'test-hr@example.test',roles:['HR Manager'],worker:null,manageable:true};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/admin/api/')){
   res.setHeader('Content-Type','application/json');const endpoint=url.pathname.slice('/admin/api/'.length);
   if(req.method!=='GET'){
    let text='';for await(const chunk of req)text+=chunk;const body=JSON.parse(text);assert.equal(body._csrf,csrf);assert.equal(body.current_password,'Admin-password-123!');
    writes.push({endpoint,method:req.method,body});res.statusCode=req.method==='POST'&&endpoint==='users'?201:200;res.end(JSON.stringify({success:true,message:'Test account operation completed.'}));return;
   }
   const data=endpoint==='stats'?{users:8,linked:2,unlinked:3,activity:5,roles:[{role_name:'Worker',total:3}]}:
    endpoint==='users'?(url.searchParams.get('group')==='workers'?[{...user,id:21,name:'Test Worker Account',email:'worker-account@example.test',roles:['Worker'],worker:{id:11,worker_code:'TEST-11'}}]:[user]):endpoint==='workers'?[{id:10,worker_code:'TEST-10',first_name:'Unlinked',last_name:'Worker',user_id:null,email:null},{id:11,worker_code:'TEST-11',first_name:'Linked',last_name:'Worker',user_id:51,email:'linked@example.test'}]:
    endpoint==='roles'?[{id:1,role_name:'System Administrator',description:'Manages accounts',permissions:[{permission_name:'users.manage',module_name:'Shared Core'}]}]:
    endpoint==='available-worker-users'?[{id:51,name:'Unlinked account',email:'unlinked@example.test'}]:
    [{id:1,actor:'Test Administrator',action:'USER_CREATED',record_id:20,description:'Created Worker login.',created_at:'2026-11-11T00:00:00.000Z',ip_address:'127.0.0.1'}];
   res.end(JSON.stringify({success:true,data,pagination:{page:1,total:Array.isArray(data)?data.length:0,totalPages:1},hasMore:false}));return;
  }
  if(url.pathname==='/admin'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  const file=url.pathname==='/workforce/ui.js'?'views/workforce/ui.js':path.join('public',url.pathname),resolved=path.resolve(file);
  assert.ok(resolved.startsWith(path.resolve('public')+path.sep)||resolved===path.resolve('views/workforce/ui.js'));
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'image/png');res.end(await readFile(file));
 }catch(e){res.statusCode=500;res.end('UI fixture failed');console.error(e.message);}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 for(const [name,width,height]of [['desktop',1366,900],['mobile',390,740]]){
  const tempRoot=path.resolve(os.tmpdir()),profile=await mkdtemp(path.join(tempRoot,'buildora-admin-ui-'));
  try{
   const args=['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--user-data-dir='+profile,'--dump-dom','--virtual-time-budget=15000',`--window-size=${width},${height}`];
   if(name==='desktop')args.push('--screenshot='+path.join(tempRoot,'buildora-admin-desktop-preview.png'));
   args.push(`http://127.0.0.1:${server.address().port}/admin`);
   const browser=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',args,{windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';browser.stdout.on('data',data=>{output+=data;});browser.stderr.resume();const timeout=setTimeout(()=>browser.kill(),45000);
   try{await new Promise((resolve,reject)=>{browser.once('error',reject);browser.once('exit',resolve);});const result=output.match(/<output id="uiResult"[^>]*>([^<]+)<\/output>/)?.[1];assert.equal(result,'UI_PASS',name+': '+result);console.log('PASS:',name,'Admin sidebar, tables, search, create/edit/reset/link forms, validation, dialog sizing, and mobile navigation.');}finally{clearTimeout(timeout);}
  }finally{const target=path.resolve(profile);assert.equal(path.dirname(target),tempRoot);assert.ok(path.basename(target).startsWith('buildora-admin-ui-'));await rm(target,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
 }
 for(const write of writes){assert.ok(!Object.keys(write.body).some(k=>!['_csrf','current_password','name','email','role_name','password','password_confirmation','worker_id','user_id'].includes(k)));if(write.body.worker_id)assert.equal(write.body.role_name,'Worker');}
 assert.equal(writes.length,10);console.log('PASS: All Admin UI writes preserve CSRF and expected payload fields; API fixtures only, no database changes.');
}finally{await new Promise(resolve=>server.close(resolve));}
