const $=s=>document.querySelector(s);let config,token,kind='overview',rows=[],all={},editing=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,opts={}){const r=await fetch(url,{...opts,headers:{'Content-Type':'application/json','X-Safety-Token':token||'',...opts.headers}});const d=await r.json();if(!r.ok)throw Error(d.message||'Request failed');return d;}
const notify=m=>$('#notice').textContent=m;
function showLogin(message = '') {
  config = null;
  token = null;
  $('#workspace').hidden = true;
  $('#logout').hidden = true;
  $('#add').hidden = true;
  $('#login-error').textContent = message;
  notify('');
  if ($('#editor').open) $('#editor').close();
  document.body.classList.add('login-open');
  if (!$('#login').open) $('#login').showModal();
}

async function boot() {
  try {
    const d = await api('/api/safety/config');
    config = d.records;
    token = d.token;
    if ($('#login').open) $('#login').close();
    document.body.classList.remove('login-open');
    $('#login-error').textContent = '';
    $('#workspace').hidden = false;
    $('#logout').hidden = false;
    await load();
  } catch (e) {
    showLogin(e.message === 'Please login first' ? '' : e.message);
  }
}

$('#login').addEventListener('cancel', e => e.preventDefault());

async function load(){notify('Loading safety recordsΓÇª');$('#add').hidden=true;try{all=Object.fromEntries(await Promise.all(Object.keys(config).map(async k=>[k,(await api('/api/safety/'+k)).rows])));rows=all[kind==='overview'?'incidents':kind];render();notify('');}catch(e){notify(e.message);$('#tbody').innerHTML='';$('#count').textContent='Records unavailable. Select a section to retry.';}}
function render(){const overview=kind==='overview',k=overview?'incidents':kind;$('#title').textContent=overview?'Safety overview':config[k].title;$('#table-title').textContent=overview?'Recent incidents':config[k].title;$('#add').hidden=overview;$('#stats').hidden=!overview;$('#stats').innerHTML=[['Incidents',all.incidents.length,'Recorded events'],['Open hazards',all.hazards.filter(r=>!['Resolved','Closed'].includes(r.hazard_status)).length,'Requiring attention'],['Inspections',all.inspections.length,'Site safety checks'],['Scheduled training',all.training.filter(r=>r.training_status==='Scheduled').length,'Upcoming sessions']].map(([l,n,s])=>`<div class="stat"><span>${l}</span><strong>${n}</strong><small>${s}</small></div>`).join('');renderTable();}
function renderTable(){const k=kind==='overview'?'incidents':kind;const fs=config[k].fields;const title=fs.find(f=>/title$|ppe_name|inspection_type/.test(f.name));const status=fs.find(f=>/status$/.test(f.name));const date=fs.find(f=>/date$/.test(f.name));const cols=['id',title?.name,'project_id','worker_id','severity_level',date?.name,status?.name].filter((v,i,a)=>v&&a.indexOf(v)===i&&(v==='id'||fs.some(f=>f.name===v)));const q=$('#search').value.toLowerCase();const list=rows.filter(r=>Object.values(r).some(v=>String(v??'').toLowerCase().includes(q)));$('#thead').innerHTML='<tr>'+cols.map(c=>'<th>'+esc(c.replaceAll('_',' '))+'</th>').join('')+'<th>Action</th></tr>';$('#tbody').innerHTML=list.length?list.map(r=>'<tr>'+cols.map(c=>'<td>'+(c===status?.name||c==='severity_level'?`<span class="badge ${esc(r[c])}">${esc(r[c])}</span>`:esc(r[c]))+'</td>').join('')+`<td><button data-edit="${r.id}">Edit</button></td></tr>`).join(''):`<tr><td colspan="${cols.length+1}" style="text-align:center;padding:60px">${q?'No matching records.':'No records yet. Add your first record to get started.'}</td></tr>`;$('#count').textContent=list.length+' records shown';}
function openForm(id=null){editing=id;const k=kind==='overview'?'incidents':kind,r=rows.find(r=>r.id===id)||{};$('#form-title').textContent=(id?'Edit ':'Add ')+config[k].title.toLowerCase();$('#form-error').textContent='';$('#fields').innerHTML=config[k].fields.map(f=>{let v=r[f.name]??'';if(f.type==='date')v=String(v).slice(0,10);if(f.type==='datetime-local')v=String(v).replace(' ','T').slice(0,16);const a=`name="${f.name}" ${f.required?'required':''} ${f.max?'maxlength="'+f.max+'"':''}`;let input=f.options?`<select ${a}>${f.options.map(o=>`<option ${v===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`:f.type==='textarea'?`<textarea ${a} rows="3">${esc(v)}</textarea>`:`<input ${a} type="${f.type}" value="${esc(v)}" ${f.type==='number'?'min="1" step="1"':''}>`;return `<label>${esc(f.label)}${f.required?' *':''}${input}${f.type==='number'?'<small>Use an existing linked record ID.</small>':''}</label>`;}).join('');$('#editor').showModal();}
$('#nav').onclick=e=>{const b=e.target.closest('[data-kind]');if(!b||!config)return;kind=b.dataset.kind;$('#nav .active')?.classList.remove('active');b.classList.add('active');$('#search').value='';load();};$('#search').oninput=renderTable;$('#add').onclick=()=>openForm();$('#tbody').onclick=e=>{const b=e.target.closest('[data-edit]');if(b)openForm(Number(b.dataset.edit));};$('#close').onclick=$('#cancel').onclick=()=>$('#editor').close();
$('#record-form').onsubmit=async e=>{e.preventDefault();$('#save').disabled=true;try{const k=kind==='overview'?'incidents':kind;await api('/api/safety/'+k+(editing?'/'+editing:''),{method:editing?'PUT':'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});$('#editor').close();await load();notify('Record saved successfully.');}catch(e){$('#form-error').textContent=e.message;}finally{$('#save').disabled=false;}};
$('#login-form').onsubmit = async e => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  button.disabled = true;
  button.textContent = 'Signing in...';
  $('#login-error').textContent = '';

  try {
    await api('/api/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(e.target)))
    });
    e.target.reset();
    await boot();
  } catch (error) {
    $('#login-error').textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Sign in';
  }
};

$('#logout').onclick=async()=>{try{await api('/api/logout',{method:'POST'});location.reload();}catch(e){notify(e.message);}};boot();