const $=s=>document.querySelector(s);let config,token,kind='overview',rows=[],all={},editing=null,page=1,pageSize=10,archived=false,dashboardFilter=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,opts={}){const r=await fetch(url,{...opts,headers:{'Content-Type':'application/json','X-Safety-Token':token||'',...opts.headers}});const d=await r.json();if(r.status===401){window.location.replace('/login');throw Error('Session expired. Redirecting to Buildora login.');}if(!r.ok)throw Error(d.message||'Request failed');return d;}
const notify=m=>$('#notice').textContent=m;
async function boot() {
  // The ERP's shared /login page owns sign-in; Safety never opens its own login dialog.
  const safetyLogin = $('#login');
  if (safetyLogin?.open) safetyLogin.close();
  if (safetyLogin) safetyLogin.hidden = true;
  document.body.classList.remove('login-open');
  try {
    const d = await api('/api/safety/config');
    config = d.records;
    token = d.token;
    $('#workspace').hidden = false;
    const logout = $('#logout');
    if (logout) logout.hidden = false;
    $('#sidebar-logout').hidden = false;
    $('#account-email').textContent = d.user?.email || d.user?.name || 'Safety Officer';
    await load();
  } catch (e) {
    if (window.location.pathname !== '/login') {
      // A signed-in account without the Safety role must not be granted access.
      $('#workspace').hidden = true;
      notify(e.message);
    }
  }
}

async function load(){notify('Loading safety recordsΓÇª');$('#add').hidden=true;try{all=Object.fromEntries(await Promise.all(Object.keys(config).map(async k=>[k,(await api('/api/safety/'+k)).rows])));rows=archived?(await api('/api/safety/'+(kind==='overview'?'incidents':kind)+'/archive')).rows:all[kind==='overview'?'incidents':kind];render();renderNotifications();notify('');}catch(e){notify(e.message);$('#tbody').innerHTML='';$('#count').textContent='Records unavailable. Select a section to retry.';}}
// Notification counts are derived from currently loaded Safety records (not persisted read/unread state).
const attentionRules = [
 {key:'incidents',label:'Incidents',filter:r=>['critical','high'].includes(String(r.severity_level||'').toLowerCase())},
 {key:'hazards',label:'Hazard reports',filter:r=>!['resolved','closed'].includes(String(r.hazard_status||'').toLowerCase())},
 {key:'inspections',label:'Inspections',filter:r=>['pending','failed','overdue'].includes(String(r.inspection_status||'').toLowerCase())},
 {key:'training',label:'Safety training',filter:r=>String(r.training_status||'').toLowerCase()==='scheduled'},
 {key:'ppe',label:'PPE issuances',filter:r=>['pending','overdue'].includes(String(r.issuance_status||r.ppe_status||'').toLowerCase())},
 {key:'actions',label:'Corrective actions',filter:r=>['pending','open','overdue','in progress'].includes(String(r.action_status||'').toLowerCase())}
];
function renderNotifications(){
 const notices=attentionRules.map(rule=>({...rule,count:(all[rule.key]||[]).filter(rule.filter).length}));
 for(const notice of notices){
  const badge=document.querySelector(`[data-nav-count="${notice.key}"]`);
  if(!badge)continue;
  badge.hidden=notice.count===0;
  badge.classList.toggle('hidden',notice.count===0);
  badge.textContent=notice.count>99?'99+':String(notice.count);
 }
 const active=notices.filter(n=>n.count>0);
 const total=active.reduce((n,item)=>n+item.count,0);
 const counter=$('#safety-notification-count');
 counter.hidden=total===0;counter.classList.toggle('hidden',total===0);
 counter.textContent=total>99?'99+':String(total);
 $('#safety-notification-list').innerHTML=active.length?active.map(n=>`<button type="button" data-notification-kind="${n.key}" class="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-left hover:bg-orange-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"><span class="text-sm font-medium text-slate-700">${esc(n.label)}<small class="block text-xs font-normal text-slate-500">${n.count} item${n.count===1?'':'s'} needing attention</small></span><span class="rounded-full bg-orange-100 px-2 py-1 text-xs font-bold text-orange-800">${n.count}</span></button>`).join(''):'<p class="p-4 text-sm text-slate-500">No current Safety alerts.</p>';
}
const notificationToggle=$('#safety-notification-toggle');
const notificationPanel=$('#safety-notification-panel');
notificationToggle.addEventListener('click',()=>{
 const open=notificationPanel.hidden;
 notificationPanel.hidden=!open;
 notificationToggle.setAttribute('aria-expanded',String(open));
});
document.addEventListener('click',e=>{
 if(!e.target.closest('#safety-notification-root')){
  notificationPanel.hidden=true;notificationToggle.setAttribute('aria-expanded','false');
 }
});
$('#safety-notification-list').addEventListener('click',e=>{
 const button=e.target.closest('[data-notification-kind]');if(!button)return;
 const nav=[...document.querySelectorAll('#nav [data-kind]')].find(b=>b.dataset.kind===button.dataset.notificationKind);
 if(nav)nav.click();
 notificationPanel.hidden=true;notificationToggle.setAttribute('aria-expanded','false');
});

const analyticsNumber = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const analyticsBars = (items, color='bg-orange-500') => {
 const max = Math.max(1,...items.map(x=>x[1]));
 return items.map(([label,count])=>`<div><div class="mb-1 flex justify-between gap-2 text-[11px]"><span class="font-medium text-slate-600">${esc(label)}</span><strong class="text-slate-800">${count}</strong></div><div class="h-1.5 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full ${color}" style="width:${Math.max(0,Math.min(100,100*count/max))}%"></div></div></div>`).join('');
};
function renderAnalytics(){
 const incidents=all.incidents||[], hazards=all.hazards||[], inspections=all.inspections||[], training=all.training||[], actions=all.actions||[], ppe=all.ppe||[];
 const severityNames=['Critical','High','Medium','Low'];
 const severity=severityNames.map(name=>[name,incidents.filter(r=>String(r.severity_level||'').toLowerCase()===name.toLowerCase()).length]);
 const other=incidents.length-severity.reduce((sum,x)=>sum+x[1],0);
 if(other>0)severity.push(['Other / unclassified',other]);
 $('#analytics-severity').innerHTML=incidents.length?analyticsBars(severity,'bg-orange-500'):'<p class="text-sm text-slate-400">No incident data yet.</p>';
 const now=new Date();const months=Array.from({length:6},(_,i)=>{const date=new Date(now.getFullYear(),now.getMonth()-5+i,1);return {key:`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`,label:date.toLocaleString(undefined,{month:'short'})};});
 const monthly=months.map(m=>({...m,count:incidents.filter(r=>{const raw=r.incident_date||r.created_at||'';const d=new Date(raw);return !Number.isNaN(d.getTime())&&`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`===m.key;}).length}));
 const top=Math.max(1,...monthly.map(m=>m.count));
 $('#analytics-monthly').innerHTML=`<div class="flex h-20 items-end gap-2 border-b border-slate-100 pb-1">${monthly.map(m=>`<div class="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"><span class="text-xs font-semibold text-slate-700">${m.count}</span><div class="w-full max-w-12 rounded-t-md bg-blue-500" style="height:${Math.max(m.count?8:2,Math.round(m.count/top*43))}px"></div><span class="text-[11px] text-slate-500">${esc(m.label)}</span></div>`).join('')}</div>`;
 const actionCounts=new Map();actions.forEach(r=>{const s=String(r.action_status||r.status||'Unspecified').trim()||'Unspecified';actionCounts.set(s,(actionCounts.get(s)||0)+1)});
 $('#analytics-actions').innerHTML=actions.length?analyticsBars([...actionCounts.entries()].sort((a,b)=>b[1]-a[1]),'bg-emerald-500'):'<p class="text-sm text-slate-400">No corrective actions yet.</p>';
 $('#analytics-activity').innerHTML=analyticsBars([['Incidents',incidents.length],['Hazard reports',hazards.length],['Inspections',inspections.length],['Training sessions',training.length],['PPE issuances',ppe.length],['Corrective actions',actions.length]],'bg-sky-500');
}
function render(){
 const overview=kind==='overview',k=overview?'incidents':kind;
 $('#title').textContent=overview?'Safety Dashboard':config[k].title;
 $('#table-title').textContent=overview?'Recent incidents':config[k].title;
 $('#add').hidden=overview||archived;
 $('#stats').hidden=!overview||archived;
 $('#safety-analytics').hidden=!overview||archived;
 const stats=[
 ['Incidents',(all.incidents||[]).length,'Recorded events','bg-orange-50 border-orange-200 text-orange-800','bg-orange-100','shield','incidents','all'],
 ['Open hazards',(all.hazards||[]).filter(r=>!['resolved','closed'].includes(String(r.hazard_status||'').toLowerCase())).length,'Require attention','bg-amber-50 border-amber-200 text-amber-800','bg-amber-100','hazard','hazards','open'],
 ['Inspections',(all.inspections||[]).length,'Site safety checks','bg-blue-50 border-blue-200 text-blue-800','bg-blue-100','inspection','inspections','all'],
 ['Scheduled training',(all.training||[]).filter(r=>String(r.training_status||'').toLowerCase()==='scheduled').length,'Upcoming sessions','bg-emerald-50 border-emerald-200 text-emerald-800','bg-emerald-100','training','training','scheduled']
 ];
 const kpiIcons={"shield": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"h-5 w-5\"><path d=\"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z\"/><path d=\"m9 12 2 2 4-4\"/></svg>", "hazard": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"h-5 w-5\"><path d=\"m10.3 3.9-8.2 14A2 2 0 0 0 3.8 21h16.4a2 2 0 0 0 1.7-3.1l-8.2-14a2 2 0 0 0-3.4 0Z\"/><path d=\"M12 9v4\"/><path d=\"M12 17h.01\"/></svg>", "inspection": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"h-5 w-5\"><rect x=\"5\" y=\"4\" width=\"14\" height=\"18\" rx=\"2\"/><path d=\"M9 4.5h6M9 13l2 2 4-4\"/></svg>", "training": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"h-5 w-5\"><path d=\"m2 10 10-5 10 5-10 5-10-5Z\"/><path d=\"M6 12v5c4 3 8 3 12 0v-5M22 10v6\"/></svg>"};
 $('#stats').innerHTML=stats.map(([label,count,detail,theme,iconBg,icon,target,filter])=>`<button type="button" data-kpi-kind="${target}" data-kpi-filter="${filter}" aria-label="View ${esc(label)} records" class="w-full cursor-pointer rounded-xl border px-3 py-2.5 text-left shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${theme}"><div class="flex items-start justify-between gap-2"><span class="text-sm font-semibold">${esc(label)}</span><span aria-hidden="true" class="flex h-7 w-7 items-center justify-center rounded-lg text-base font-bold ${iconBg}">${kpiIcons[icon]||""}</span></div><strong class="mt-1 block text-2xl font-extrabold">${analyticsNumber(count)}</strong><small class="block text-[11px] opacity-75">${esc(detail)} · View records</small></button>`).join('');
 if(overview&&!archived)renderAnalytics();
 renderTable();
}
function renderTable(){
 const k=kind==='overview'?'incidents':kind,fs=config[k].fields;
 const title=fs.find(f=>/title$|ppe_name|inspection_type/.test(f.name));
 const status=fs.find(f=>/status$/.test(f.name));const date=fs.find(f=>/date$/.test(f.name));
 const cols=['id',title?.name,'project_id','worker_id','severity_level',date?.name,status?.name].filter((v,i,a)=>v&&a.indexOf(v)===i&&(v==='id'||fs.some(f=>f.name===v)));
 const q=$('#search').value.toLowerCase();const list=rows.filter(r=>{const matchText=Object.values(r).some(v=>String(v??'').toLowerCase().includes(q));if(!matchText)return false;if(dashboardFilter==='open')return !['resolved','closed'].includes(String(r.hazard_status||'').toLowerCase());if(dashboardFilter==='scheduled')return String(r.training_status||'').toLowerCase()==='scheduled';return true;});
 const pages=Math.max(1,Math.ceil(list.length/pageSize));page=Math.min(page,pages);
 const visible=list.slice((page-1)*pageSize,page*pageSize);
 $('#thead').innerHTML='<tr>'+cols.map(c=>'<th class="bg-gray-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">'+esc(c.replaceAll('_',' '))+'</th>').join('')+'<th class="bg-gray-50 px-4 py-2">Actions</th></tr>';
 $('#tbody').innerHTML=visible.length?visible.map(r=>'<tr class="border-t border-gray-100 hover:bg-gray-50">'+cols.map(c=>'<td class="px-4 py-2.5 text-slate-700">'+esc(r[c])+'</td>').join('')+`<td class="px-4 py-2.5"><div class="flex flex-wrap gap-2">${archived?`<button class="rounded-md bg-green-600 px-3 py-1.5 font-medium text-white hover:bg-green-700 disabled:opacity-50" data-restore="${r.id}">Restore</button><button class="rounded-md bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700 disabled:opacity-50" data-permanent="${r.id}">Delete permanently</button>`:`<button class="rounded-md bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50" data-view="${r.id}">View</button><button class="rounded-md bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700 disabled:opacity-50" data-edit="${r.id}">Edit</button><button class="rounded-md bg-orange-600 px-3 py-1.5 font-medium text-white hover:bg-orange-700 disabled:opacity-50" data-delete="${r.id}">Archive</button>`}</div></td></tr>`).join(''):`<tr><td colspan="${cols.length+1}" class="px-5 py-10 text-center">No records found.</td></tr>`;
 $('#count').textContent=`${list.length} records · ${visible.length} displayed`;
 $('#page-info').textContent=`Page ${page} of ${pages}`;$('#prev-page').disabled=page===1;$('#next-page').disabled=page===pages;
 $('#archive-toggle').textContent=archived?'Back to records':'Archive';
}
function openForm(id=null){editing=id;const k=kind==='overview'?'incidents':kind,r=rows.find(r=>r.id===id)||{};$('#form-title').textContent=(id?'Edit ':'Add ')+config[k].title.toLowerCase();$('#form-error').textContent='';$('#fields').innerHTML=config[k].fields.map(f=>{let v=r[f.name]??'';if(f.type==='date')v=String(v).slice(0,10);if(f.type==='datetime-local')v=String(v).replace(' ','T').slice(0,16);const a=`name="${f.name}" ${f.required?'required':''} ${f.max?'maxlength="'+f.max+'"':''}`;let input=f.options?`<select ${a}>${f.options.map(o=>`<option ${v===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`:f.type==='textarea'?`<textarea ${a} rows="3">${esc(v)}</textarea>`:`<input ${a} type="${f.type}" value="${esc(v)}" ${f.type==='number'?'min="1" step="1"':''}>`;input=input.replace(/<(input|select|textarea)\b/,'<$1 class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2.5 font-normal text-slate-800 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"');return `<label class="block text-sm font-semibold text-slate-700">${esc(f.label)}${f.required?' *':''}${input}${f.type==='number'?'<small>Use an existing linked record ID.</small>':''}</label>`;}).join('');$('#editor').showModal();}
$('#nav').onclick=e=>{const b=e.target.closest('[data-kind]');if(!b||!config)return;kind=b.dataset.kind;archived=false;dashboardFilter=null;page=1;$('#nav .active')?.classList.remove('active','bg-slate-700','text-orange-300','border-l-[3px]','border-orange-400');b.classList.add('active','bg-slate-700','text-orange-300','border-l-[3px]','border-orange-400');$('#search').value='';load();};$('#search').oninput=()=>{page=1;renderTable();};
// KPI cards reuse the same navigation and table renderer as the sidebar.
$('#stats').addEventListener('click', e => {
 const card=e.target.closest('[data-kpi-kind]');
 if(!card||!config)return;
 const destination=card.dataset.kpiKind;
 const navButton=[...document.querySelectorAll('#nav [data-kind]')].find(b=>b.dataset.kind===destination);
 if(!navButton)return;
 navButton.click();
 dashboardFilter=card.dataset.kpiFilter==='all'?null:card.dataset.kpiFilter;
 // load() is async; its renderTable() reads dashboardFilter after the API resolves.
});
$('#prev-page').onclick=()=>{page=Math.max(1,page-1);renderTable();};$('#next-page').onclick=()=>{page++;renderTable();};
$('#archive-toggle').onclick=async()=>{archived=!archived;page=1;await load();};$('#add').onclick=()=>openForm();$('#tbody').onclick=async e=>{
 const b=e.target.closest('button');if(!b)return;const k=kind==='overview'?'incidents':kind;
 if(b.dataset.edit) return openForm(Number(b.dataset.edit));
 if(b.dataset.delete&&!confirm('Move this record to archive?'))return;
 if(b.dataset.restore&&!confirm('Restore this record?'))return;
 let body;
 if (b.dataset.view) {
  const record = rows.find(
    r => r.id === Number(b.dataset.view)
  );

  if (!record) return;

  const existing = document.getElementById('safety-view-dialog');
  if (existing) existing.remove();

  const dialog = document.createElement('dialog');
  dialog.id = 'safety-view-dialog';
  dialog.className =
    'w-[min(94vw,760px)] max-h-[90vh] overflow-y-auto ' +
    'rounded-xl border border-slate-200 bg-white p-0 ' +
    'text-slate-800 shadow-2xl backdrop:bg-slate-900/60';

  const fields = Object.entries(record).map(([key, value]) => {
    const label = key
      .replaceAll('_', ' ')
      .replace(/\b\w/g, c => c.toUpperCase());

    const displayValue = value == null || value === ''
      ? 'Not provided'
      : String(value);

    return `
      <div class="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <dt class="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          ${esc(label)}
        </dt>
        <dd class="break-words text-sm font-medium text-slate-800">
          ${esc(displayValue)}
        </dd>
      </div>
    `;
  }).join('');

  dialog.innerHTML = `
    <div class="sticky top-0 flex items-center justify-between
                border-b border-slate-200 bg-white px-6 py-5">
      <div>
        <p class="text-xs font-semibold uppercase tracking-widest text-orange-600">
          Safety Management
        </p>
        <h2 class="mt-1 text-xl font-bold text-slate-800">
          Record Details #${esc(record.id)}
        </h2>
      </div>
      <button type="button" data-close-view
              class="rounded-lg bg-slate-100 px-4 py-2
                     text-slate-700 hover:bg-slate-200">
        Close
      </button>
    </div>

    <div class="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
      ${fields}
    </div>

    <div class="sticky bottom-0 flex justify-end
                border-t border-slate-200 bg-white px-6 py-4">
      <button type="button" data-close-view
              class="rounded-lg bg-slate-700 px-5 py-2.5
                     font-semibold text-white hover:bg-slate-800">
        Close Details
      </button>
    </div>
  `;

  document.body.appendChild(dialog);

  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-close-view]')) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => dialog.remove());

  dialog.showModal();
  return;
}
 const id = Number(b.dataset.delete || b.dataset.restore || b.dataset.permanent);
 if (!Number.isSafeInteger(id) || id <= 0) {
   notify('Invalid record ID.');
   return;
 }
 if(b.dataset.permanent){if(prompt('Permanent deletion cannot be undone. Type DELETE PERMANENTLY to confirm:')!=='DELETE PERMANENTLY')return;body=JSON.stringify({confirmation:'DELETE PERMANENTLY'});}
 b.disabled=true;
 try{await api(`/api/safety/${k}/${id}${b.dataset.restore?'/restore':b.dataset.permanent?'/permanent':''}`,{method:b.dataset.restore?'POST':'DELETE',...(body?{body}:{})});await load();notify('Record updated successfully.');}
 catch(error){notify(error.message);}finally{b.disabled=false;}
};$('#close').onclick=$('#cancel').onclick=()=>$('#editor').close();
$('#record-form').onsubmit=async e=>{e.preventDefault();$('#save').disabled=true;try{const k=kind==='overview'?'incidents':kind;await api('/api/safety/'+k+(editing?'/'+editing:''),{method:editing?'PUT':'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});$('#editor').close();await load();notify('Record saved successfully.');}catch(e){$('#form-error').textContent=e.message;}finally{$('#save').disabled=false;}};
$('#sidebar-logout').onclick=()=>{if(confirm('Sign out of Safety Management?'))$('#logout').click();};
$('#logout').onclick=async()=>{try{await api('/api/logout',{method:'POST'});window.location.replace('/login');}catch(e){notify(e.message);}};boot();
$('#export-csv').onclick=()=>{const k=kind==='overview'?'incidents':kind;const fields=['id',...config[k].fields.map(f=>f.name)];const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';const csv=[fields.join(','),...rows.map(r=>fields.map(f=>quote(r[f])).join(','))].join('\r\n');const a=document.createElement('a');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=`safety-${k}-${archived?'archive':'records'}.csv`;a.click();URL.revokeObjectURL(url);};
$('#print-records').onclick=()=>{const k=kind==='overview'?'incidents':kind;const fields=['id',...config[k].fields.map(f=>f.name)];const w=window.open('','_blank');if(!w){notify('Allow popups to print.');return;}w.document.write('<!doctype html><html><head><title>Safety '+esc(k)+'</title><style>body{font:12px Arial;margin:20px}h1{color:#17324d}table{border-collapse:collapse;width:100%}td,th{border:1px solid #aaa;padding:6px;text-align:left}th{background:#eee}@media print{@page{size:landscape;margin:12mm}}</style></head><body><h1>BUILDORA — Safety '+esc(k)+'</h1><p>Printed '+new Date().toLocaleString()+'</p><table><thead><tr>'+fields.map(f=>'<th>'+esc(f.replaceAll('_',' '))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+fields.map(f=>'<td>'+esc(r[f])+'</td>').join('')+'</tr>').join('')+'</tbody></table></body></html>');w.document.close();w.focus();w.print();};
