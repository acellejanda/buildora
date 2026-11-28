import { createElement } from '/workforce/ui.js';
import { formatClock, formatManilaTime } from '/js/date-time.js';
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const paths = {
      dashboard: ['My dashboard', 'Your attendance, upcoming shifts, and assigned work.'],
      profile: ['My profile', 'Your account, personal information, and employment details.'],
      attendance: ['My attendance', 'Your attendance history and verification status.'],
      schedules: ['My schedule', 'Your recorded shifts, dates, and schedule changes.'],
      assignments: ['My assignments', 'Your assigned projects and individual tasks.'],
      skills: ['My skills', 'Your recorded skills, proficiency, and qualifications.'],
      notifications: ['Notifications', 'Recent updates from your schedule, assignments, tasks, and attendance records.']
    };
    const icons = {
      dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
      profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
      attendance: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      schedules: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
      assignments: '<rect x="4" y="6" width="16" height="15" rx="2"/><path d="M9 6V3h6v3M8 12h8M8 16h5"/>',
      skills: '<path d="m12 3 3 6 6 1-4.5 4.5L18 21l-6-3-6 3 1.5-6.5L3 10l6-1z"/>',
      notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
      menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', refresh: '<path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-2l2 3M4 16l2 3a7 7 0 0 0 12-2"/>'
    };
    function icon(key) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
      svg.innerHTML = icons[key]; // Static, application-owned SVG paths only.
      svg.classList.add('shrink-0');
      return svg;
    }
    const node = createElement;
    function button(label, callback, primary = false) { const b = node('button', 'button' + (primary ? ' primary' : ''), label); b.type = 'button'; b.onclick = callback; return b; }
    let current = paths[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
    let identity = null, selected = '', page = 1, filters = {}, requestId = 0;
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const date = value => value ? new Date(String(value).slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-PH', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }) : '—';
    const time = formatManilaTime;
    const clock = formatClock;
    const number = value => Number(value).toLocaleString('en-PH', { maximumFractionDigits: 2 });
    const api = async path => {
      const response = await fetch('/workforce/api/me/' + path, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Your session expired or the server is unavailable. Reload and sign in again.');
      const result = await response.json();
      if (!response.ok || !result.success) { const e = Error(result.message || 'Unable to load your records.'); e.code = result.code; throw e; }
      return result;
    };
    function showError(e) {
      $('error').textContent = e.message; $('error').classList.remove('hidden');
      if (e.code === 'PROFILE_NOT_LINKED') { identity = { ...identity, linked: false, profile: null }; $('missingProfile').classList.remove('hidden'); $('content').replaceChildren(); }
    }
    function closeNav(restore = false) {
      $('sidebar').classList.add('-translate-x-full'); $('overlay').classList.add('hidden'); $('menu').setAttribute('aria-expanded', 'false');
      if (restore) $('menu').focus();
    }
    function navigate(key, tab = '') {
      if (!paths[key]) key = 'dashboard';
      current = key; selected = tab || (key === 'assignments' ? 'assignments' : key === 'skills' ? 'skills' : key); page = 1; filters = {};
      history.replaceState(null, '', '#' + key); $('pageTitle').textContent = paths[key][0]; $('pageDescription').textContent = paths[key][1]; $('mainContent').scrollTop = 0;
      document.querySelectorAll('[data-page]').forEach(b => b.setAttribute('aria-current', b.dataset.page === key ? 'page' : 'false'));
      closeNav(); render();
    }
    function pill(value) {
      return node('span', 'pill ' + (['Present','Verified','Active','Completed','Advanced'].includes(value) ? 'good' : ['Rejected','Absent','Cancelled','Expired','Revoked','Removed','Inactive','Terminated'].includes(value) ? 'bad' : ['Pending','Scheduled','Assigned','In Progress','Late','Half Day'].includes(value) ? 'warn' : ''), value || '—');
    }
    function empty(title, description) { const state = node('div', 'p-8 text-center'); state.append(node('p', 'font-semibold', title), node('p', 'text-xs text-slate-500 mt-2', description)); return state; }
    function table(columns, rows, emptyText) {
      const wrap = node('div', 'overflow-x-auto'), t = node('table', 'w-full min-w-[560px]'), head = node('thead'), heading = node('tr'), body = node('tbody');
      columns.forEach(([, label]) => heading.append(node('th', '', label))); head.append(heading); t.append(head);
      if (!rows.length) { wrap.append(empty(emptyText || 'No records yet', 'Records will appear when they are added by your workforce team.')); return wrap; }
      rows.forEach(row => { const tr = node('tr'); columns.forEach(([key, , format]) => { const td = node('td', 'max-w-xs break-words'); const value = row[key]; if (format === 'status') td.append(pill(value)); else td.textContent = format ? format(value, row) : value ?? '—'; tr.append(td); }); body.append(tr); });
      t.append(body); wrap.append(t); return wrap;
    }
    function panel(title, content, go) {
      const box = node('article', 'card'), header = node('div', 'px-4 py-3 border-b flex flex-wrap justify-between items-center gap-2'); header.append(node('h2', 'text-sm font-semibold', title));
      if (go) { const link = button('View all', () => navigate(go)); link.className = 'text-xs font-semibold text-[#0B3768] hover:underline'; header.append(link); }
      box.append(header, content); return box;
    }
    function profile() {
      const grid = node('div', 'grid xl:grid-cols-2 gap-4');
      const group = (title, fields) => { const list = node('dl', 'p-4 grid sm:grid-cols-2 gap-4'); fields.forEach(([label, value]) => { const field = node('div', 'min-w-0'); field.append(node('dt', 'text-xs text-slate-500', label), node('dd', 'text-sm font-medium mt-1 break-words', value || '—')); list.append(field); }); grid.append(panel(title, list)); };
      group('Signed-in account', [['Name', identity.account.name], ['Email', identity.account.email], ['Role', 'Worker'], ['Worker profile', identity.linked ? 'Linked' : 'Not linked — contact HR']]);
      if (identity.profile) { const p = identity.profile;
        group('Personal information', [['Worker code', p.worker_code], ['Full name', [p.first_name,p.middle_name,p.last_name].filter(Boolean).join(' ')], ['Contact number', p.contact_number], ['Date of birth', date(p.date_of_birth)], ['Address', p.address]]);
        group('Employment details', [['Employment type', p.employment_type], ['Employment status', p.employment_status], ['Hire date', date(p.hire_date)]]);
      }
      $('content').append(grid, node('p', 'text-xs text-slate-500', 'Contact HR to correct your personal or employment records.'));
    }
    async function dashboard(version) {
      const result = await api('dashboard'); if (version !== requestId) return;
      const d = result.data; $('content').replaceChildren();
      const stats = node('div', 'grid sm:grid-cols-2 xl:grid-cols-4 gap-4');
      for (const [label, value, detail] of [['Verified work hours', d.attendance.verified_hours, 'Attendance · this month'], ['Attended days', d.attendance.attended_days, 'Verified present, late, or half day'], ['Upcoming shifts', d.upcomingShifts, 'Scheduled today and later'], ['Assigned projects', d.activeProjects, 'Assigned or in progress']]) {
        const card = node('article', 'card p-4 border-t-2 border-t-[#FBBF24]'); card.append(node('p', 'text-xs font-medium text-slate-500', label), node('p', 'text-2xl font-bold mt-2', number(value)), node('p', 'text-[11px] text-slate-500 mt-1', detail)); stats.append(card);
      }
      const summary = node('div', 'grid sm:grid-cols-3 gap-3');
      for (const [label, value, detail] of [['Pending attendance',d.attendance.pending_records,'This month, awaiting verification'],['Open tasks',d.openTasks,'Assigned or in progress'],['Verified accomplishments',d.workSummary.verified_records,'This month · '+number(d.workSummary.verified_hours)+' work hours']]) { const item = node('div','rounded-lg bg-[#F3F6FA] p-4'); item.append(node('p','text-xs text-slate-500',label),node('p','text-xl font-bold mt-2',number(value)),node('p','text-[11px] text-slate-500 mt-1',detail)); summary.append(item); }
      const summaryWrap = node('div', 'p-4'); summaryWrap.append(summary,node('p','text-[11px] text-slate-500 mt-3','Reporting period: '+date(d.from)+' – '+date(d.today)+'. Attendance hours and accomplishment hours are separate records.'));
      const grid = node('div', 'grid xl:grid-cols-2 gap-4');
      grid.append(panel('Next scheduled shifts', table([['work_date','Date',date],['start_time','Start',clock],['end_time','End',clock],['shift_type','Shift']],d.upcomingSchedules,'No upcoming shifts'), 'schedules'));
      grid.append(panel('Current project assignments', table([['project_name','Project'],['location','Location'],['start_date','Start',date],['assignment_status','Status','status']],d.activeAssignments,'No current project assignments'), 'assignments'));
      $('content').append(stats,panel('My work summary',summaryWrap),grid,node('p','text-[11px] text-slate-500','Updated '+new Date().toLocaleTimeString('en-PH',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit'})+' · Manila time'));
    }
    const columns = {
      attendance: [['attendance_date','Date',date],['time_in','Time in',time],['time_out','Time out',time],['total_work_hours','Hours',number],['attendance_status','Attendance','status'],['verification_status','Review','status'],['remarks','Remarks']],
      schedules: [['work_date','Date',date],['start_time','Start',clock],['end_time','End',clock],['shift_type','Shift'],['schedule_status','Status','status'],['notes','Notes']],
      assignments: [['project_name','Project'],['project_code','Code'],['location','Location'],['start_date','Start',date],['end_date','End',date],['assignment_status','Assignment','status'],['project_status','Project status','status'],['notes','Notes']],
      tasks: [['task_name','Task'],['project_name','Project'],['task_description','Description'],['due_date','Due',date],['priority','Priority'],['assignment_status','My assignment','status'],['task_status','Task status','status'],['progress_percentage','Task progress',v=>number(v)+'%'],['remarks','Remarks']],
      skills: [['skill_name','Skill'],['proficiency_level','Proficiency','status'],['years_experience','Years of experience'],['description','Description']],
      qualifications: [['certification_name','Qualification'],['issuing_organization','Issuer'],['certificate_number','Certificate no.'],['issue_date','Issued',date],['expiration_date','Expires',date],['certification_status','Recorded status','status'],['remarks','Remarks']]
    };
    const statuses = { attendance:['Present','Absent','Late','Half Day','On Leave'], schedules:['Scheduled','Completed','Cancelled'], assignments:['Assigned','In Progress','Completed','Cancelled'], tasks:['Assigned','In Progress','Completed','Removed'] };
    function filterForm() {
      const form = node('form', 'workforce-filter p-4 border-b flex flex-wrap items-end gap-3');
      const select = (key, title, values) => { const label = node('label', 'text-xs font-semibold', title), input = node('select', 'field'); input.name = key; input.add(new Option('All', '')); values.forEach(v=>input.add(new Option(v,v))); input.value=filters[key]||''; label.append(input); form.append(label); };
      if (['attendance','schedules'].includes(selected)) { const label=node('label','text-xs font-semibold','Date'),input=node('input','field'); input.type='date';input.name='date';input.value=filters.date||'';label.append(input);form.append(label); }
      if (statuses[selected]) select('status','Status',statuses[selected]);
      if (selected==='attendance') select('verification','Verification',['Pending','Verified','Rejected']);
      form.append(button('Apply filters',()=>{},true),button('Reset',()=>{filters={};page=1;render();}));form.querySelector('button').type='submit';
      form.onsubmit=e=>{e.preventDefault();filters=Object.fromEntries(new FormData(form));page=1;render();};
      return form;
    }
    function activity(rows) {
      const feed=node('div','divide-y');
      if (!rows.length) return empty('No updates yet','Updates appear when your schedule, attendance, or assignments change.');
      rows.forEach(row=>{const item=node('article','p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3'),text=node('div','min-w-0'),heading=node('div','flex items-center gap-2 flex-wrap'); heading.append(node('h2','text-sm font-semibold',row.category+' update'),pill(row.status));text.append(heading,node('p','text-sm mt-2 break-words',row.detail),node('p','text-xs text-slate-500 mt-1','Record date: '+date(row.record_date)+' · Updated '+new Date(row.updated_at).toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'})));item.append(text,button('View '+row.category.toLowerCase(),()=>navigate(row.destination,row.category==='Task'?'tasks':'')));feed.append(item);});
      return feed;
    }
    async function list(version) {
      const result=await api(selected+'?'+new URLSearchParams({page,...filters}));if(version!==requestId)return;
      const pg=result.pagination;if(page>Math.max(1,pg.totalPages)){page=Math.max(1,pg.totalPages);render();return;}
      $('content').replaceChildren();
      if (['assignments','skills'].includes(current)) { const tabs=node('div','flex flex-wrap gap-2'); const values=current==='assignments'?[['assignments','Projects'],['tasks','My tasks']]:[['skills','Recorded skills'],['qualifications','Qualifications']]; for(const [key,label]of values){const b=button(label,()=>{selected=key;page=1;filters={};render();},selected===key);b.dataset.tab=key;b.setAttribute('aria-pressed',String(selected===key));tabs.append(b);}$('content').append(tabs); }
      if(current==='notifications')$('content').append(node('p','text-xs text-slate-500','Activity from your existing records, newest update first. This feed does not track read or unread messages.'));
      const box=node('section','card');if(statuses[selected])box.append(filterForm());
      box.append(current==='notifications'?activity(result.data):table(columns[selected],result.data,'No '+({attendance:'attendance records',schedules:'scheduled shifts',assignments:'project assignments',tasks:'assigned tasks',skills:'recorded skills',qualifications:'recorded qualifications'}[selected])+' found'));
      const footer=node('div','px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3'),controls=node('div','flex gap-2'),prev=button('Previous',()=>{page--;render();}),next=button('Next',()=>{page++;render();}); prev.disabled=page<=1;next.disabled=page>=pg.totalPages;controls.append(prev,next);footer.append(node('p','text-xs text-slate-500',pg.total+' records · Page '+pg.page+' of '+Math.max(1,pg.totalPages)),controls);box.append(footer);$('content').append(box);
      if(selected==='qualifications')$('content').append(node('p','text-xs text-slate-500','The recorded status is shown alongside the expiration date. Contact HR if an expired qualification needs updating.'));
      if(selected==='tasks')$('content').append(node('p','text-xs text-slate-500','Task progress describes the task as a whole; your individual assignment status is shown separately.'));
    }
    async function render() {
      const version=++requestId; $('error').classList.add('hidden');$('missingProfile').classList.toggle('hidden',identity?.linked!==false);$('content').setAttribute('aria-busy','true');$('content').replaceChildren(node('p','text-sm text-slate-500 p-5','Loading your records…'));
      try {
        if(!identity)return;
        if(current==='profile'){$('content').replaceChildren();profile();return;}
        if(!identity.linked){$('content').replaceChildren();return;}
        if(current==='dashboard')await dashboard(version);else await list(version);
      }catch(e){if(version!==requestId)return;$('content').replaceChildren(empty('Records could not be loaded','Use Refresh to try again.'));showError(e);}
      finally{if(version===requestId)$('content').setAttribute('aria-busy','false');}
    }
    async function refresh() {
      $('refresh').disabled=true;
      try {identity=(await api('profile')).data;await render();}
      catch(e){$('content').replaceChildren();showError(e);$('content').setAttribute('aria-busy','false');}
      finally{$('refresh').disabled=false;}
    }
    for(const [key,[title]]of Object.entries(paths)){const b=node('button','nav-item');b.type='button';b.dataset.page=key;b.append(icon(key),node('span','',key==='dashboard'?'Dashboard':title));b.onclick=()=>navigate(key);$('navigation').append(b);}
    $('menu').append(icon('menu'));$('refresh').prepend(icon('refresh'));
    $('today').textContent=date(day);$('refresh').onclick=refresh;
    $('menu').onclick=()=>{$('sidebar').classList.remove('-translate-x-full');$('overlay').classList.remove('hidden');$('menu').setAttribute('aria-expanded','true');$('navigation').querySelector('button').focus();};
    $('overlay').onclick=()=>closeNav(true);
    document.addEventListener('keydown',e=>{if($('menu').getAttribute('aria-expanded')!=='true')return;if(e.key==='Escape'){closeNav(true);return;}if(e.key==='Tab'){const links=[...$('sidebar').querySelectorAll('button,a[href]')];const first=links[0],last=links.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
    window.matchMedia('(min-width:1024px)').addEventListener('change',()=>closeNav());
    window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)));
    navigate(current);refresh();
    setInterval(()=>{if(!document.hidden&&identity?.linked&&current==='dashboard')render();},60000);
  })();
