import {guardAccountField,addPasswordToggle,clearPasswords} from '/js/password-fields.js';
import { createElement, confirmAction } from '/workforce/ui.js';
import { formatClock, formatManilaTime, validateWorkTimes, syncDateTimePickers } from '/js/date-time.js';
(() => {
'use strict';
const $=id=>document.getElementById(id), API='/workforce/api/', csrf=$('csrf').value;
const titles={dashboard:'Workforce overview',workers:'Worker management',attendance:'Attendance management',schedules:'Worker schedules',assignments:'Project assignments',skills:'Skills & qualifications',inventory:'Stock levels & reservations','safety-reviews':'Worker injury reviews',reports:'Workforce reports'};
const descriptions={dashboard:'Monitor your workforce, daily shifts, and attendance reviews.',workers:'Maintain your crew roster and employment records.',attendance:'Approve or reject attendance before the separate payroll module processes salaries.',schedules:'Plan worker shifts and manage schedule status.',assignments:'Manage worker placements across existing projects.',skills:'Maintain skill profiles, proficiency, and worker qualifications.',inventory:'Track working stock levels and manually reserve materials for projects.','safety-reviews':'Review worker injuries, medical attention needs, and active work restrictions reported by Safety.',reports:'Review database statistics and export attendance summaries.'};
let section='dashboard',kind='workers',page=1,totalPages=0,rows=[],lookup={workers:[],projects:[],skills:[]},editing=null,report=null,version=0,returnFocus=null,modalKind=null,canCreateWorkerAccount=false,accountSaving=false;
const defs={
 'safety-reviews':{columns:[['worker_name','Worker'],['project_name','Project'],['incident_title','Incident'],['injury_severity','Injury severity'],['incident_status','Incident status'],['work_restrictions','Work restrictions']],fields:[]},
 inventory:{columns:[['sku','SKU'],['item_name','Item'],['category','Category'],['quantity_on_hand','On hand'],['quantity_reserved','Reserved'],['quantity_available','Available'],['unit','Unit'],['reorder_level','Reorder at'],['stock_status','Stock status']],fields:[['sku','SKU','text',true,50],['item_name','Item name','text',true,150],['category','Category','text',false,100],['unit','Unit (e.g. bags, pcs)','text',true,30],['quantity_on_hand','Quantity on hand','number',true],['reorder_level','Low stock alert level','number',true]]},
 reservations:{columns:[['sku','SKU'],['item_name','Item'],['project_name','Project / work area'],['quantity','Quantity'],['reserved_for','Reserved for'],['reserved_date','Date'],['status','Status'],['notes','Notes']],fields:[]},
 workers:{columns:[['worker_name','Worker'],['worker_code','Code'],['employment_type','Employment'],['hire_date','Hire date'],['employment_status','Status']],fields:[['first_name','First name','text',true,100],['last_name','Last name','text',true,100],['middle_name','Middle name','text',false,100],['contact_number','Contact number','tel',false,20],['date_of_birth','Date of birth','date'],['hire_date','Hire date','date',true],['employment_type','Employment type',['Daily','Regular','Contractual'],true],['address','Address','textarea']]},
 attendance:{columns:[['worker_name','Worker'],['attendance_date','Date'],['time_in','Time in'],['time_out','Time out'],['total_work_hours','Hours'],['attendance_status','Attendance'],['verification_status','Review']],fields:[]},
 schedules:{columns:[['worker_name','Worker'],['work_date','Date'],['start_time','Start'],['end_time','End'],['shift_type','Shift'],['schedule_status','Status']],fields:[['worker_id','Worker','workers',true],['work_date','Work date','date',true],['start_time','Start time','time',true],['end_time','End time','time',true],['shift_type','Shift',['Morning','Afternoon','Night'],true],['schedule_status','Status',['Scheduled','Completed','Cancelled'],true],['notes','Notes','textarea']]},
 assignments:{columns:[['worker_name','Worker'],['project_name','Project'],['start_date','Start'],['end_date','End'],['assignment_status','Status']],fields:[['worker_id','Worker','workers',true],['project_id','Project','projects',true],['assignment_date','Assignment date','date',true],['start_date','Start date','date',true],['end_date','End date','date'],['assignment_status','Status',['Assigned','In Progress','Completed','Cancelled'],true],['notes','Notes','textarea']]},
 'worker-skills':{columns:[['worker_name','Worker'],['skill_name','Skill'],['proficiency_level','Proficiency'],['years_experience','Years of experience']],fields:[['worker_id','Worker','workers',true],['skill_id','Skill','skills',true],['proficiency_level','Proficiency',['Beginner','Intermediate','Advanced'],true],['years_experience','Years of experience','number',true]]},
 skills:{columns:[['skill_name','Skill'],['description','Description']],fields:[['skill_name','Skill name','text',true,100],['description','Description','textarea']]},
 certifications:{columns:[['worker_name','Worker'],['certification_name','Qualification'],['issuing_organization','Issuer'],['issue_date','Issued'],['expiration_date','Expires'],['certification_status','Status']],fields:[['worker_id','Worker','workers',true],['certification_name','Certification name','text',true,150],['certificate_number','Certificate number','text',false,100],['issuing_organization','Issuing organization','text',false,150],['issue_date','Issue date','date',true],['expiration_date','Expiration date','date'],['certification_status','Status',['Active','Expired','Revoked'],true],['remarks','Remarks','textarea']]}
};
const el = createElement;
let notificationPage=1, notificationPages=1, notificationVersion=0, newestNotificationId=null;
let notificationAlertTimer;
function showNotificationAlert() {
 $('notificationAlertText').textContent='New attendance or worker injury needs HR review. Open notifications for details.';
 $('notificationAlert').hidden=false;
 clearTimeout(notificationAlertTimer);
 notificationAlertTimer=setTimeout(()=>$('notificationAlert').hidden=true,12000);
}
$('dismissNotificationAlert').onclick=()=>{clearTimeout(notificationAlertTimer);$('notificationAlert').hidden=true;};
$('openNotificationAlert').onclick=()=>{$('notificationAlert').hidden=true;$('notificationPopup').showPopover();};
async function loadNotifications() {
 const request=++notificationVersion;
 $('notificationPrevious').disabled=$('notificationNext').disabled=true;
 $('notificationList').replaceChildren(el('p','text-xs text-slate-500','Loading notifications...'));
 try {
  const result=await api('notifications?page='+notificationPage);
  if(request!==notificationVersion)return;
  notificationPages=Math.max(1,result.pagination.totalPages);
  if(notificationPage>notificationPages){notificationPage=notificationPages;return loadNotifications();}
  const latest=Number(result.newest_id || 0);
  if(newestNotificationId!==null && latest>newestNotificationId)showNotificationAlert();
  newestNotificationId=Math.max(newestNotificationId || 0,latest);
  const count=result.pagination.total;
  $('notificationCount').hidden=count===0;
  $('notificationCount').textContent=count>99?'99+':String(count);
  $('notificationButton').setAttribute('aria-label','Notifications: '+count+' items needing HR review');
  $('notificationList').replaceChildren();
  if(!result.data.length)$('notificationList').append(el('p','text-sm text-slate-500','No attendance or injury alerts needing HR review.'));
  result.data.forEach(row=>{
   const item=el('button','notification-item',row.detail);item.type='button';
   item.onclick=()=>{ $('notificationPopup').hidePopover(); if(row.destination==='safety-reviews'){navigate('safety-reviews');$('workerFilter').value=String(row.worker_id);page=1;loadRecords().catch(failure);$('pageTitle').focus();return;} navigate('attendance'); $('workerFilter').value=String(row.worker_id); $('dateFilter').value=row.attendance_date; page=1; loadRecords().catch(failure); $('pageTitle').focus(); };
   $('notificationList').append(item);
  });
  $('notificationPage').textContent='Page '+notificationPage+' of '+notificationPages;
  $('notificationPrevious').disabled=notificationPage<=1;
  $('notificationNext').disabled=notificationPage>=notificationPages;
 } catch(e) {
  if(request!==notificationVersion)return;
  $('notificationPage').textContent='';
  $('notificationList').replaceChildren(el('p','text-sm text-slate-500',e.message));
  const retry=el('button','btn','Retry');retry.type='button';retry.onclick=loadNotifications;$('notificationList').append(retry);
 }
}
$('notificationPopup').addEventListener('toggle',event=>{
 $('notificationButton').setAttribute('aria-expanded',String(event.newState==='open'));
 if(event.newState==='open'){$('notificationAlert').hidden=true;notificationPage=1;loadNotifications();}
});
$('notificationPrevious').onclick=()=>{if(notificationPage>1){notificationPage--;loadNotifications();}};
$('notificationNext').onclick=()=>{if(notificationPage<notificationPages){notificationPage++;loadNotifications();}};
loadNotifications();
setInterval(()=>{if(!document.hidden)loadNotifications();},15000);
function message(text){$('toast').textContent=text;$('toast').classList.remove('hidden');clearTimeout(message.timer);message.timer=setTimeout(()=>$('toast').classList.add('hidden'),5000);}
function failure(e){$('error').textContent=e.message;$('error').classList.remove('hidden');}
async function api(path,method='GET',data){const r=await fetch(API+path,{method,credentials:'same-origin',headers:{Accept:'application/json',...(method!=='GET'?{'Content-Type':'application/json'}:{})},...(method!=='GET'?{body:JSON.stringify({...data,_csrf:csrf})}:{})});if(!r.headers.get('content-type')?.includes('application/json'))throw Error(r.status===403?'Access denied or form token expired. Reload the page.':'Session expired or server unavailable. Reload and sign in.');const result=await r.json();if(!r.ok||!result.success)throw Error(result.message||'Request failed.');return result;}
function name(w){return [w.first_name,w.middle_name,w.last_name].filter(Boolean).join(' ');}
function closeNav(){$('sidebar').classList.add('-translate-x-full');$('overlay').classList.add('hidden');$('menu').setAttribute('aria-expanded','false');}
async function lookups(){lookup=(await api('lookups')).data;const selected=$('workerFilter').value;$('workerFilter').replaceChildren(new Option('All workers',''));lookup.workers.forEach(w=>$('workerFilter').add(new Option(`${name(w)} · ${w.worker_code}`,w.id)));$('workerFilter').value=selected;}
function table(target,columns,data,actions){const t=el('table','w-full text-[13px] text-left');const head=el('thead');const tr=el('tr');columns.forEach(([,label])=>tr.append(el('th','',label)));if(actions)tr.append(el('th','','Actions'));head.append(tr);t.append(head);const body=el('tbody');if(!data.length){const r=el('tr'),c=el('td','text-center text-slate-500 py-12','No records match this view.');c.colSpan=columns.length+(actions?1:0);c.className='empty-state';const heading=el('strong','','No records to display');const hint=el('p','','Try changing or resetting the filters. New records will appear here when added by your workforce team.');c.replaceChildren(heading,hint);r.append(c);body.append(r);}data.forEach(row=>{const r=el('tr');columns.forEach(([key])=>{let value=row[key];if(key==='worker_name'&&!value)value=name(row);if(['time_in','time_out'].includes(key)&&value)value=formatManilaTime(value);if(['start_time','end_time'].includes(key)&&value)value=formatClock(value);const c=el('td');if(/status$/.test(key)){c.append(el('span','badge '+(['Active','Verified','Completed','Present'].includes(value)?'good':['Rejected','Inactive','Expired','Revoked','Cancelled','Terminated','Absent'].includes(value)?'bad':'warn'),value||'—'));}else c.textContent=value??'—';r.append(c);});if(actions){const c=el('td');const group=el('div','flex flex-wrap gap-2');actions(row,group);c.append(group);r.append(c);}body.append(r);});t.append(body);$(target).replaceChildren(t);}
function action(group,label,fn){const b=el('button','btn',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){failure(e);}finally{b.disabled=false;}};group.append(b);}
async function deleteRecord(row){const attendance=kind==='attendance',resource=kind;if(!(await confirmAction('Delete this '+(attendance?'pending attendance record':resource==='assignments'?'project assignment':'schedule')+' for '+(row.worker_name||'this worker')+'? This cannot be undone.',{title:'Delete record?',confirmText:'Delete'})))return;await api(resource+'/'+row.id,'DELETE');message('Record deleted.');await loadRecords();if(attendance)await loadNotifications();}
function actions(row,g){
if(kind==='safety-reviews'){action(g,'View details',()=>viewSafetyReview(row));return;}
if(kind==='inventory'){action(g,'Reserve stock',async()=>{const amount=Number(window.prompt(`Available: ${Number(row.quantity_on_hand)-Number(row.quantity_reserved)} ${row.unit}. Quantity to reserve?`));if(!Number.isSafeInteger(amount)||amount<1)return;const project=window.prompt('Project or work area for this reservation?');if(!project?.trim())return;const reservedFor=window.prompt('Reserved for (optional name or crew):')||'';await api('inventory/reservations','POST',{item_id:row.id,quantity:amount,project_name:project.trim(),reserved_for:reservedFor});message('Stock reserved.');await loadRecords();});action(g,'Edit stock',()=>openForm(row));return;}
if(kind==='reservations'){if(row.status==='Reserved')action(g,'Release',async()=>{if(!(await confirmAction(`Release ${row.quantity} ${row.item_name} from ${row.project_name}?`,{title:'Release reservation?',confirmText:'Release'})))return;await api(`inventory/reservations/${row.id}/release`,'PATCH',{});message('Reservation released.');await loadRecords();});return;}
if(kind==='schedules'||(kind==='attendance'&&row.verification_status==='Pending'))action(g,'Delete',()=>deleteRecord(row));
if(kind==='workers'){g.classList.add('worker-row-actions');action(g,'View',()=>details(row));action(g,'Edit',()=>openForm(row));if(row.account_linked||row.user_id!=null)g.append(el('span','badge good','Account Linked'));else if(canCreateWorkerAccount)action(g,'Create Account',()=>openAccount(row));else{const note=el('span','text-[11px] text-slate-500','No login account');note.title='Account creation requires users.manage. Contact your System Administrator.';g.append(note);}if(row.employment_status!=='Terminated')action(g,row.employment_status==='Active'?'Deactivate':'Reactivate',async()=>{const status=row.employment_status==='Active'?'Inactive':'Active';if(!(await confirmAction(`Set ${name(row)} to ${status}?`)))return;await api(`workers/${row.id}/status`,'PATCH',{employment_status:status});message('Worker status updated.');await loadRecords();});}else if(kind==='attendance'){if(row.verification_status==='Pending')for(const status of ['Verified','Rejected'])action(g,status==='Verified'?'Approve for payroll':'Reject',async()=>{if(!(await confirmAction(`${status==='Verified'?'Approve':'Reject'} attendance for ${row.worker_name || 'this worker'} on ${row.attendance_date}${status==='Verified'?' for use by the payroll module':''}?`,{title:status==='Verified'?'Approve attendance?':'Reject attendance?',confirmText:status==='Verified'?'Approve':'Reject'})))return;await api(`attendance/${row.id}/verify`,'PATCH',{verification_status:status});message('Attendance reviewed.');await loadRecords();await loadNotifications();});else g.append(el('span','text-xs text-slate-400','Reviewed'));}else{action(g,'Edit',()=>openForm(row));if(kind==='assignments')action(g,'Delete',()=>deleteRecord(row));if(['skills','worker-skills','certifications'].includes(kind))action(g,'Remove',async()=>{if(!(await confirmAction('Remove this record? Linked skill records cannot be removed.')))return;await api(`${kind}/${row.id}`,'DELETE');message('Record removed.');await lookups();await loadRecords();});}}
function resetRecordFilters(){$('filters').reset();for(const id of ['search','workerFilter','dateFilter','statusFilter'])$(id).value='';page=1;syncDateTimePickers($('filters'));}
function navigate(next,updateHash=true){if(!titles[next])next='dashboard';section=next;version++;$('mainContent').scrollTop=0;$('error').classList.add('hidden');$('pageTitle').textContent=titles[next];$('breadcrumb').textContent=titles[next];$('description').textContent=descriptions[next];$('overview').classList.toggle('hidden',next!=='dashboard');$('reports').classList.toggle('hidden',next!=='reports');$('records').classList.toggle('hidden',['dashboard','reports'].includes(next));$('add').classList.toggle('hidden',['dashboard','attendance','reports','notifications','safety-reviews','reservations'].includes(next));document.querySelectorAll('[data-page]').forEach(b=>b.setAttribute('aria-current',b.dataset.page===next?'page':'false'));closeNav();if(updateHash)history.replaceState(null,'','#'+next);if(next==='dashboard')loadDashboard().catch(failure);else if(next==='reports')loadReports().catch(failure);else setKind(next==='skills'?'worker-skills':next);}
function setKind(value){kind=value;page=1;rows=[];$('tabs').classList.toggle('hidden',!['skills','inventory'].includes(section));document.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('hidden',section==='inventory'?!b.dataset.kind.startsWith('inventory'):section==='skills'&&b.dataset.kind.startsWith('inventory')));document.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('primary',b.dataset.kind===kind));$('filters').reset();$('searchLabel').classList.toggle('hidden',!['workers','inventory'].includes(kind));$('searchLabel').firstChild.textContent=kind==='inventory'?'Search stock items':'Search workers';$('searchLabel').querySelector('input').placeholder=kind==='inventory'?'Name, SKU or category':'Name or worker code';$('workerLabel').classList.toggle('hidden',['workers','skills','notifications','inventory','reservations'].includes(kind));$('dateLabel').classList.toggle('hidden',!['attendance','schedules'].includes(kind));$('statusLabel').classList.toggle('hidden',kind!=='attendance');$('filters').classList.toggle('hidden',['skills','notifications','reservations'].includes(kind));$('add').textContent='+ Add '+({workers:'worker',schedules:'schedule',assignments:'assignment',skills:'skill','worker-skills':'worker skill',certifications:'qualification',inventory:'stock item'}[kind]||'record');loadRecords().catch(failure);}
async function loadRecords(){const v=++version,requestedKind=kind;const q=new URLSearchParams({page});if(['workers','inventory'].includes(kind))q.set('search',$('search').value.trim());else if(!['skills','notifications','reservations'].includes(kind))q.set('worker_id',$('workerFilter').value);if(['attendance','schedules'].includes(kind))q.set('date',$('dateFilter').value);if(kind==='attendance')q.set('status',$('statusFilter').value);$('table').replaceChildren(el('p','p-10 text-center text-slate-500','Loading records…'));$('previous').disabled=$('next').disabled=true;try{const path=kind==='reservations'?'inventory/reservations':kind;const r=await api(path+(kind==='reservations'?'':'?'+q));if(v!==version||kind!==requestedKind)return;totalPages=r.pagination?.totalPages||1;page=r.pagination?.page||1;if(page>Math.max(1,totalPages)){page=Math.max(1,totalPages);return loadRecords();}rows=r.data;if(requestedKind==='workers'){canCreateWorkerAccount=r.capabilities?.createWorkerAccount===true;}if(kind==='inventory')rows=rows.map(row=>({...row,quantity_available:Number(row.quantity_on_hand)-Number(row.quantity_reserved),stock_status:Number(row.quantity_on_hand)<=Number(row.reorder_level)?'Low stock':'Healthy'}));table('table',defs[kind].columns,rows,actions);$('pagination').textContent=kind==='reservations'?`${r.data.length} reservations`:`${r.pagination.total} records · Page ${page} of ${Math.max(1,totalPages)}`;$('previous').disabled=kind==='reservations'||page<=1;$('next').disabled=kind==='reservations'||page>=totalPages;}catch(e){if(v!==version)return;rows=[];$('table').replaceChildren(el('p','p-10 text-center text-[#DC2626]','Records could not be loaded. Use Refresh to retry.'));$('pagination').textContent='Unable to load records';throw e;}}
function stat(target,label,value,sub){const card=el('article',target==='operations'?'rounded-lg bg-[#F3F6FA] border border-[#4778A8]/10 p-4':'card stat-card p-4');card.append(el('p','text-xs font-semibold text-slate-500',label),el('p','text-2xl font-bold mt-2 text-[#0B3768]',Number(value).toLocaleString()),el('p','text-[11px] text-slate-500 mt-1',sub));$(target).append(card);}
async function loadDashboard(){const v=++version;const [s,r,w]=await Promise.all([api('workers/statistics'),api('reports'),api('workers?page=1')]);if(v!==version||section!=='dashboard')return;$('stats').replaceChildren();for(const [key,label] of [['totalWorkers','Total workers'],['activeWorkers','Active workers'],['inactiveWorkers','Inactive workers'],['terminatedWorkers','Terminated workers']])stat('stats',label,s.data[key],'Current employment records');$('operations').replaceChildren();for(const [key,label,sub] of [['pendingAttendance','Pending reviews','All attendance awaiting HR review'],['scheduledToday','Scheduled shifts','Scheduled for today'],['openAssignments','Open assignments','Assigned or in progress'],['presentToday','Verified attendance','Present, late, or half day today']])stat('operations',label,r.data.operations[key],sub);$('updated').textContent='Updated '+new Date().toLocaleTimeString('en-PH',{timeZone:'Asia/Manila',hour12:true,hour:'2-digit',minute:'2-digit'});table('recent',defs.workers.columns,w.data.slice(0,5));}
function options(type,row,key){if(Array.isArray(type))return type.map(v=>[v,v]);if(type==='workers')return lookup.workers.filter(w=>!['schedules','assignments'].includes(modalKind)||w.employment_status==='Active'||w.id===row?.worker_id).map(w=>[w.id,`${name(w)} · ${w.worker_code} (${w.employment_status})`]);if(type==='projects')return lookup.projects.map(p=>[p.id,`${p.project_name} (${p.project_status})`]);if(type==='skills')return lookup.skills.map(s=>[s.id,s.skill_name]);return null;}
function setupAssignmentDate(form){
 if(editing)return;
 const workerSelect=form.elements.worker_id,dateInput=form.elements.work_date;
 dateInput.value='';
 const box=el('div','dt-assignment-context');
 const hint=el('p','dt-field-hint','Select a worker to use the start date of their project assignment.');hint.setAttribute('aria-live','polite');
 const label=el('label','','Project assignment'),select=el('select','field');select.id='scheduleAssignmentChoice';label.htmlFor=select.id;label.append(select);label.hidden=true;box.append(hint,label);
 dateInput.closest('label').after(box);
 let request=0,assignments=[];
 const apply=()=>{const assignment=assignments.find(row=>String(row.id)===select.value);if(!assignment)return;dateInput.value=assignment.start_date;syncDateTimePickers(form);dateInput.dispatchEvent(new Event('change',{bubbles:true}));hint.textContent='Work date filled from '+assignment.project_name+' (assignment start date). You can change it.';};
 select.onchange=apply;
 workerSelect.addEventListener('change',async()=>{
  const selected=workerSelect.value,token=++request;assignments=[];label.hidden=true;select.replaceChildren();dateInput.value='';syncDateTimePickers(form);
  if(!selected){hint.textContent='Select a worker to use their project assignment date.';return;}
  hint.textContent='Loading project assignments...';
  try{
   const result=await api('workers/'+selected+'/schedule-assignments');
   if(token!==request||!workerSelect.isConnected||!$('modal').open)return;
   assignments=result.data;
   if(!assignments.length){hint.textContent='No active project assignment found. Choose a work date manually.';return;}
   select.add(new Option('Select project assignment',''));
   assignments.forEach(row=>select.add(new Option(row.project_name+' - starts '+row.start_date,row.id)));
   if(assignments.length===1){select.value=String(assignments[0].id);if(!dateInput.value)apply();else hint.textContent='Assignment starts '+assignments[0].start_date+'. Your selected work date has been kept.';}
   else{label.hidden=false;hint.textContent='This worker has multiple project assignments. Select one to fill the work date, or choose a date manually.';}
  }catch(error){if(token===request&&workerSelect.isConnected&&$('modal').open)hint.textContent='Could not load assignment dates. Choose a work date manually or select the worker again to retry.';}
 });
}
function prepareFormUX(){
 const form=$('form'),field=key=>form.elements.namedItem(key);
 if(!['schedules','assignments'].includes(modalKind))return;
 if(modalKind==='assignments'){
  const start=field('start_date'),end=field('end_date');
  const update=()=>{end.min=start.value||'';end.setCustomValidity(end.value&&start.value&&end.value<start.value?'End date must be on or after the start date.':'');};
  start.addEventListener('change',update);end.addEventListener('change',update);update();
  const hint=el('span','dt-field-hint','Leave blank for an ongoing assignment.');end.after(hint);
  return;
 }
 setupAssignmentDate(form);
 const start=field('start_time'),end=field('end_time'),shift=field('shift_type');
 const guide=el('div','dt-form-guide','Choose a shift shortcut or set your own hours. All times use Philippine time.');
 const presets=el('div','dt-shift-presets'),duration=el('span','dt-duration');duration.setAttribute('aria-live','polite');
 const update=()=>{
  if(!start.value||!end.value){duration.textContent='Select a start and end time.';return;}
  const data={start_time:start.value,end_time:end.value,shift_type:shift.value};
  try{validateWorkTimes(data,'schedule');const mins=value=>Number(value.slice(0,2))*60+Number(value.slice(3,5));let diff=mins(end.value)-mins(start.value);if(diff<0)diff+=1440;duration.textContent=Math.floor(diff/60)+'h '+(diff%60)+'m scheduled'+(end.value<start.value?' - Ends the next day':'');end.setCustomValidity('');}
  catch(error){duration.textContent=error.message;end.setCustomValidity('');}
 };
 for(const [label,type,a,b] of [['Morning: 8 AM - 5 PM','Morning','08:00','17:00'],['Afternoon: 1 - 10 PM','Afternoon','13:00','22:00'],['Night: 10 PM - 6 AM','Night','22:00','06:00']]){
  const btn=el('button','btn',label);btn.type='button';btn.onclick=()=>{start.value=a;end.value=b;shift.value=type;syncDateTimePickers(form);update();};presets.append(btn);
 }
 guide.append(presets,duration);$('fields').prepend(guide);
 [start,end,shift].forEach(input=>input.addEventListener('change',update));update();
}
function showDialog(){prepareFormUX();syncDateTimePickers($('modal'));returnFocus=document.activeElement;$('modal').showModal();document.body.style.overflow='hidden';}
function closeDialog(){if(accountSaving)return;clearPasswords($('form'));$('modal').close();document.body.style.overflow='';returnFocus?.focus();}
function viewSafetyReview(row){
 editing=null;modalKind='safety-reviews';$('fields').replaceChildren();$('formError').textContent='';
 $('modalTitle').textContent='Worker injury — HR review';$('save').classList.add('hidden');$('cancel').textContent='Close';
 const note=el('p','sm:col-span-2 text-xs text-slate-500','Review medical leave and return-to-work needs with the worker and Safety Officer. Safety incident records are read-only here; attendance and leave are not changed automatically.');
 $('fields').append(note);
 for(const [label,value] of [['Worker',row.worker_name+' · '+row.worker_code],['Project',row.project_name],['Incident',row.incident_title],['Date (Philippine time)',row.incident_date],['Incident status',row.incident_status],['Injury severity',row.injury_severity],['Medical attention required',Number(row.medical_attention_required)?'Yes':'No'],['Injury details',row.injury_description],['Active work restrictions',row.work_restrictions||'No active restrictions recorded'],['Incident description',row.incident_description],['Worker remarks',row.remarks]]){
  const field=el('div','sm:col-span-2');field.append(el('p','text-xs font-semibold text-slate-500',label),el('p','text-sm mt-1',value||'—'));$('fields').append(field);
 }
 showDialog();
}
async function openForm(row=null){await lookups();$('save').textContent='Save record';editing=row;modalKind=kind;$('fields').replaceChildren();$('formError').textContent='';$('modalTitle').textContent=(row?'Edit ':'Add ')+({workers:'worker',schedules:'schedule',assignments:'assignment',skills:'skill','worker-skills':'worker skill',certifications:'qualification',inventory:'stock item'}[kind]||'record');$('save').classList.remove('hidden');$('cancel').textContent='Cancel';for(const [key,label,type,required,max] of defs[kind].fields){const l=el('label','text-xs font-semibold'+(type==='textarea'?' sm:col-span-2':''),label+(required?' *':''));let input;const choices=options(type,row,key);if(choices){input=el('select','field');input.add(new Option('Select '+label.toLowerCase(),''));choices.forEach(([value,label])=>input.add(new Option(label,value)));}else{input=el(type==='textarea'?'textarea':'input','field');if(type!=='textarea')input.type=type;else{input.rows=3;input.maxLength=5000;}if(max)input.maxLength=max;if(type==='number'){input.min='0';input.max='2147483647';input.step='1';}}input.name=key;input.required=!!required;if(row)input.value=row[key]??'';else if(type==='date'&&['hire_date','work_date','assignment_date','start_date','issue_date'].includes(key))input.value=today();else if(choices&&Array.isArray(type))input.value=type[0];else if(type==='number')input.value=0;l.append(input);$('fields').append(l);}showDialog();}
function details(row){editing=null;modalKind=null;$('modalTitle').textContent='Worker details';$('save').classList.add('hidden');$('cancel').textContent='Done';$('formError').textContent='';$('fields').replaceChildren();for(const key of ['worker_code','first_name','middle_name','last_name','contact_number','address','date_of_birth','hire_date','employment_type','employment_status']){const block=el('div','border-b pb-3');block.append(el('p','text-xs text-slate-500 capitalize',key.replaceAll('_',' ')),el('p','text-sm font-semibold mt-1 break-words',row[key]||'—'));$('fields').append(block);}showDialog();}
function openAccount(row){
 if(!canCreateWorkerAccount||row.account_linked||row.user_id!=null)return;
 editing=row;modalKind='worker-account';$('fields').replaceChildren();$('formError').textContent='';
 $('modalTitle').textContent='Create Worker Account';$('save').classList.remove('hidden');$('save').textContent='Create Account';$('cancel').textContent='Cancel';
 const summary=el('div','sm:col-span-2 rounded-lg bg-slate-50 border p-3');summary.append(el('p','text-sm font-semibold',name(row)),el('p','text-xs text-slate-500 mt-1',row.worker_code+' ? Links to this existing profile. Worker access is read-only.'));$('fields').append(summary);
 for(const [key,label,type] of [['email','Email address','email'],['password','Initial password','password'],['password_confirmation','Confirm password','password']]){
  const wrap=el('label','text-xs font-semibold'+(key==='email'?' sm:col-span-2':''),label+' *'),input=el('input','field');input.name=key;input.type=type;input.required=true;
  if(type==='email'){input.autocomplete='off';input.maxLength=255;input.spellcheck=false;input.setAttribute('autocapitalize','none');}else{input.autocomplete='section-new-account new-password';input.minLength=6;input.maxLength=72;}
  guardAccountField(input);wrap.append(input);$('fields').append(wrap);if(type==='password')addPasswordToggle(input);
 }
 $('fields').append(el('p','sm:col-span-2 text-xs text-slate-500','Use at least 6 characters, up to 72 UTF-8 bytes. Share the initial password privately with the worker.'));
 showDialog();
}
$('form').onsubmit=async e=>{
 e.preventDefault();if(!modalKind||$('save').disabled)return;
 $('form').querySelectorAll('input[readonly]').forEach(input=>input.readOnly=false);if(!$('form').reportValidity())return;
 const saveKind=modalKind,id=editing?.id,isAccount=saveKind==='worker-account';
 $('save').disabled=true;$('save').textContent='Saving...';$('formError').textContent='';
 try{
  const data=Object.fromEntries(new FormData(e.currentTarget));
  if(saveKind==='schedules')validateWorkTimes(data,'schedule');
  if(isAccount&&data.password!==data.password_confirmation)throw Error('Password confirmation does not match.');
  if(isAccount&&new TextEncoder().encode(data.password).length>72)throw Error('Password must not exceed 72 UTF-8 bytes.');
  accountSaving=isAccount;if(isAccount)$('save').textContent='Creating account?';
  const result=await api(isAccount?'workers/'+id+'/account':saveKind+(id?'/'+id:''),isAccount?'POST':id?'PUT':'POST',data);
  accountSaving=false;closeDialog();message(isAccount?result.message:'Record saved successfully.');
  await lookups();if(!['dashboard','reports'].includes(section))await loadRecords();
 }catch(e){if($('modal').open)$('formError').textContent=e.message;else failure(e);}
 finally{accountSaving=false;$('save').disabled=false;$('save').textContent=isAccount?'Create Account':'Save record';}
};
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
async function loadReports(){const v=++version;$('export').disabled=true;report=null;$('reportInfo').textContent='Generating report…';for(const id of ['workforceReport','attendanceReport','dailyReport'])$(id).replaceChildren();try{const r=await api('reports?'+new URLSearchParams({from:$('from').value,to:$('to').value}));if(v!==version||section!=='reports')return;report=r.data;table('workforceReport',[['employment_type','Employment'],['employment_status','Status'],['total','Workers']],report.workforce);table('attendanceReport',[['attendance_status','Attendance'],['verification_status','Review'],['total','Records'],['hours','Recorded hours']],report.attendance);table('dailyReport',[['attendance_date','Date'],['records','Records'],['verified','Verified'],['verified_hours','Verified hours']],report.daily);$('reportInfo').textContent=`${report.from} – ${report.to} · Workforce composition is current. Recorded hours include all review states; daily verified hours include verified records only.`;$('export').disabled=false;}catch(e){if(v!==version)return;$('reportInfo').textContent='Unable to generate report';throw e;}}
$('export').onclick=()=>{if(!report)return;const csv=arr=>arr.map(row=>row.map(value=>'"'+String(value??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');const content=csv([['BUILDORA workforce report',report.from,report.to],[],['Employment type','Status','Workers'],...report.workforce.map(r=>[r.employment_type,r.employment_status,r.total]),[],['Attendance','Verification','Records','Recorded hours'],...report.attendance.map(r=>[r.attendance_status,r.verification_status,r.total,r.hours]),[],['Date','Records','Verified','Verified hours'],...report.daily.map(r=>[r.attendance_date,r.records,r.verified,r.verified_hours])]);const url=URL.createObjectURL(new Blob(['\uFEFF'+content],{type:'text/csv;charset=utf-8;'}));const a=el('a');a.href=url;a.download=`buildora-workforce-${report.from}-${report.to}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
const icons={dashboard:'▦',workers:'♙',attendance:'◷',schedules:'▦',assignments:'▤',skills:'☆',inventory:'▣','safety-reviews':'!',reports:'▥'};for(const [key,title] of Object.entries(titles)){const b=el('button','nav');b.dataset.page=key;b.type='button';const icon=el('span','text-sm leading-none w-4 shrink-0 text-center',icons[key]);icon.setAttribute('aria-hidden','true');b.append(icon,el('span','',({notifications:'Notifications',dashboard:'Dashboard',workers:'Workers',attendance:'Attendance',schedules:'Schedules',assignments:'Assignments',skills:'Skills & qualifications',inventory:'Stock & reservations','safety-reviews':'Safety reviews',reports:'Reports'})[key]));b.onclick=()=>navigate(key);$('navigation').append(b);}
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>setKind(b.dataset.kind));$('menu').onclick=()=>{$('sidebar').classList.remove('-translate-x-full');$('overlay').classList.remove('hidden');$('menu').setAttribute('aria-expanded','true');};$('overlay').onclick=closeNav;$('close').onclick=$('cancel').onclick=closeDialog;$('modal').addEventListener('cancel',e=>{if(accountSaving){e.preventDefault();return;}clearPasswords($('form'));document.body.style.overflow='';});$('modal').onclick=e=>{if(e.target===$('modal')){const r=$('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();}};document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNav();});$('add').onclick=()=>openForm().catch(failure);$('filters').onsubmit=e=>{e.preventDefault();page=1;loadRecords().catch(failure);};$('resetFilters').onclick=()=>{resetRecordFilters();loadRecords().catch(failure);};$('previous').onclick=()=>{if(page>1){page--;loadRecords().catch(failure);}};$('next').onclick=()=>{if(page<totalPages){page++;loadRecords().catch(failure);}};$('refresh').onclick=async()=>{if($('refresh').disabled)return;const label=$('refresh').textContent;$('refresh').disabled=true;$('refresh').textContent='Refreshing...';$('error').classList.add('hidden');try{await lookups();if(section==='dashboard')await loadDashboard();else if(section==='reports')await loadReports();else {resetRecordFilters();await loadRecords();}}catch(e){failure(e);}finally{$('refresh').disabled=false;$('refresh').textContent=label;}};$('reportFilter').onsubmit=e=>{e.preventDefault();loadReports().catch(failure);};$('clock').textContent=new Date().toLocaleDateString('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'});$('to').value=today();$('from').value=today().slice(0,7)+'-01';window.addEventListener('hashchange',()=>navigate(location.hash.slice(1),false));lookups().catch(failure);navigate(location.hash.slice(1)||'dashboard');setInterval(()=>{if(section==='dashboard'&&!document.hidden&&!$('modal').open)loadDashboard().catch(failure);},60000);
})();
