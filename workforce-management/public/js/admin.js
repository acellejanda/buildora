import {guardAccountField,addPasswordToggle,clearPasswords} from '/js/password-fields.js';
import { createElement as el } from '/workforce/ui.js';
const $ = id => document.getElementById(id);
const pages = {
  dashboard: ['Dashboard', 'Account access, worker links, and recent administration.'],
  users: ['Role Management', 'Manage staff, manager, and supervisor login accounts.'],
  'worker-accounts': ['Workers Management', 'Create and manage worker login accounts and view their profile links.'],
  workers: ['Worker Account Linking', 'Connect an existing worker profile to a Worker login without duplicating records.'],
  roles: ['Roles & Permissions', 'Existing shared roles and their database-backed permissions.'],
  activity: ['Account Activity', 'Administrative actions recorded in the existing audit log.']
};
let current = 'dashboard', page = 1, search = '', version = 0, modal = null, saving = false, returnFocus;
const accountGroups={staff:{page:1,search:''},workers:{page:1,search:''}};
const roles = ['HR Manager', 'Site Supervisor', 'Worker'];
const formatDate = value => value ? new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }) : '—';

async function api(path, method = 'GET', data) {
  const response = await fetch('/admin/api/' + path, { method, credentials: 'same-origin', headers: { Accept: 'application/json', ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) }, ...(data ? { body: JSON.stringify({ ...data, _csrf: $('csrf').value }) } : {}) });
  if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Your session expired or the service is unavailable. Reload and sign in again.');
  const result = await response.json();
  if (!response.ok || !result.success) throw Error(result.message || 'The request could not be completed.');
  return result;
}
const button = (title, action, primary = false) => { const b = el('button', 'button' + (primary ? ' primary' : ''), title); b.type = 'button'; b.onclick = action; return b; };
const adminIcons={dashboard:'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8m6 3a4 4 0 0 1 4 4v2m-3-17a4 4 0 0 1 0 8', 'worker-accounts':'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8m7-1h6m-3-3v6',workers:'M8 7h12M8 12h12M8 17h12M3 7h.01M3 12h.01M3 17h.01',roles:'M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5',activity:'M3 12h4l3-8 4 16 3-8h4'};
for(const b of document.querySelectorAll('#navigation [data-page]')){const path=adminIcons[b.dataset.page];if(!path)continue;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [key,value]of Object.entries({viewBox:'0 0 24 24',width:'17',height:'17',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);const shape=document.createElementNS(svg.namespaceURI,'path');shape.setAttribute('d',path);svg.append(shape);b.prepend(svg);}
function error(e) { $('error').textContent = e.message; $('error').hidden = false; }
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => { $('toast').hidden = true; }, 6000); }
function note(text) { return el('p', 'admin-note', text); }
function closeNav(restore = false) { $('sidebar').classList.remove('open'); $('overlay').hidden = true; $('menu').setAttribute('aria-expanded', 'false'); if (restore) $('menu').focus(); }
function navigate(key) {
  if (saving) return;
  closeDialog(); current = pages[key] ? key : 'dashboard'; page = 1; search = '';
  if(['users','worker-accounts'].includes(current))for(const state of Object.values(accountGroups)){state.page=1;state.search='';}
  history.replaceState(null, '', '#' + current);
  $('pageTitle').textContent = pages[current][0]; $('pageDescription').textContent = pages[current][1];
  $('createUser').hidden = !['users','worker-accounts'].includes(current);
  $('createUser').textContent=current==='worker-accounts'?'+ Create worker account':'+ Create role account';
  document.querySelectorAll('[data-page]').forEach(b => b.setAttribute('aria-current', b.dataset.page === current ? 'page' : 'false'));
  $('mainContent').scrollTop = 0; closeNav(); render();
}
function badges(values) { const wrap = el('div', 'admin-role-list'); if (!values.length) wrap.append(el('span', '', 'None assigned')); values.forEach(value => wrap.append(el('span', 'pill', value))); return wrap; }
function table(columns, rows, actions) {
  const wrap = el('div', 'admin-table');
  if (!rows.length) { wrap.append(el('p', 'admin-empty', 'No records match this view.')); return wrap; }
  const t = el('table'), head = el('thead'), tr = el('tr'), body = el('tbody');
  columns.forEach(([, title]) => tr.append(el('th', '', title))); if (actions) tr.append(el('th', '', 'Actions')); head.append(tr); t.append(head);
  rows.forEach(row => {
    const tr = el('tr');
    columns.forEach(([key, , format]) => { const td = el('td'); const value = format ? format(row[key], row) : row[key] ?? '—'; if (value instanceof Node) td.append(value); else td.textContent = value; tr.append(td); });
    if (actions) { const td = el('td'), group = el('div', 'admin-actions'); actions(row, group); td.append(group); tr.append(td); }
    body.append(tr);
  });
  t.append(body); wrap.append(t); return wrap;
}
function panel(title, content) { const card = el('section', 'card'), heading = el('div', 'admin-panel-title'); heading.append(el('h2', '', title)); card.append(heading, content); return card; }
function searchForm() {
  const form = el('form', 'admin-search'), label = el('label', '', 'Search'), input = el('input', 'field');
  input.type = 'search'; input.value = search; input.name = 'search'; input.placeholder = current === 'workers' ? 'Worker name or code' : current === 'activity' ? 'Action, description, or administrator' : 'Name or email';
  label.append(input); const apply = button('Search', () => {}, true); apply.type = 'submit';
  form.append(label, apply, button('Clear', () => { search = ''; page = 1; render(); }));
  form.onsubmit = e => { e.preventDefault(); search = input.value.trim(); page = 1; render(); }; return form;
}
function pagination(pg,onPage=nextPage=>{page=nextPage;render();}) {
  const row = el('div', 'admin-pagination'), actions = el('div');
  const previous = button('Previous', () => onPage(pg.page-1)), next = button('Next', () => onPage(pg.page+1));
  previous.disabled = pg.page <= 1; next.disabled = pg.page >= pg.totalPages;
  actions.append(previous, next); row.append(el('span', '', `${pg.total} records · Page ${pg.page} of ${Math.max(1, pg.totalPages)}`), actions); return row;
}
async function renderAccountGroups(token){
 const keys=[current==='worker-accounts'?'workers':'staff'];
 const results=await Promise.all(keys.map(group=>api('users?'+new URLSearchParams({group,...accountGroups[group]}))));
 if(token!==version)return;
 let retry=false;
 results.forEach((result,i)=>{const state=accountGroups[keys[i]],max=Math.max(1,result.pagination.totalPages);if(state.page>max){state.page=max;retry=true;}});
 if(retry)return render();
 const cards=results.map((result,i)=>{
  const group=keys[i],state=accountGroups[group];
  const card=panel(group==='staff'?'Staff & role accounts':'Worker login accounts',el('div'));card.dataset.accountGroup=group;
  const explanation=el('p','account-group-description',group==='staff'?'Administrators, managers, supervisors, and other staff accounts.':'Worker accounts and their linked workforce profiles.');card.append(explanation);
  const form=el('form','admin-search'),label=el('label','',group==='staff'?'Search staff accounts':'Search worker accounts'),input=el('input','field');
  input.type='search';input.name='search';input.value=state.search;input.placeholder=group==='staff'?'Staff name or email':'Worker name or email';
  label.append(input);const apply=button('Search',()=>{},true);apply.type='submit';
  form.append(label,apply,button('Clear',()=>{state.search='';state.page=1;render();}));
  form.onsubmit=event=>{event.preventDefault();state.search=input.value.trim();state.page=1;render();};card.append(form);
  const columns=[['name','Name'],['email','Login email']];
  if(group==='staff')columns.push(['roles','Roles',badges]);
  else columns.push(['worker','Worker profile',value=>el('span','pill '+(value?'good':'warn'),value?.worker_code||'Not linked')]);
  card.append(table(columns,result.data,(row,actions)=>{
   if(!row.manageable){actions.append(el('span','','Protected shared account'));return;}
   actions.append(button('Edit',()=>openUser(row)),button('Reset password',()=>openReset(row)));
  }),pagination(result.pagination,nextPage=>{state.page=nextPage;render();}));return card;
 });
 $('content').replaceChildren(...cards);
}
async function render() {
  const token = ++version; $('error').hidden = true; $('content').setAttribute('aria-busy', 'true'); $('content').replaceChildren(el('p', 'admin-empty', 'Loading records…'));
  try {
    if (current === 'dashboard') {
      const [stats, activity] = await Promise.all([api('stats'), api('activity?page=1')]); if (token !== version) return;
      const grid = el('div', 'admin-stats');
      for (const [key, title] of [['users', 'User accounts'], ['linked', 'Linked worker profiles'], ['unlinked', 'Workers without a login'], ['activity', 'Recorded admin actions']]) { const card = el('article', 'admin-stat'); card.append(el('strong', '', Number(stats.data[key]).toLocaleString('en-PH')), el('span', '', title)); grid.append(card); }
      $('content').replaceChildren(grid, panel('Account roles', table([['role_name', 'Existing role'], ['total', 'Assigned accounts']], stats.data.roles)), panel('Recent administrative activity', table([['created_at', 'Manila time', formatDate], ['actor', 'Administrator'], ['action', 'Action'], ['description', 'Details']], activity.data.slice(0, 5))), note('Activation and deactivation are unavailable: the existing users table has no account-status field. Administrator accounts and shared role grants are protected from changes in this Workforce console.'));
      return;
    }
    if (current === 'roles') {
      const result = await api('roles'); if (token !== version) return;
      $('content').replaceChildren(note('These are the existing shared role definitions. Assign Workforce roles through Role Management. Shared permission grants and Administrator-role assignments are not edited here.'), panel('Roles & permissions', table([['role_name', 'Role'], ['description', 'Responsibility'], ['permissions', 'Existing permissions', values => badges(values.map(p => p.permission_name))]], result.data))); return;
    }
    if(['users','worker-accounts'].includes(current)){await renderAccountGroups(token);return;}
    const result = await api(current + '?' + new URLSearchParams({ page, search })); if (token !== version) return;
    if (page > Math.max(1, result.pagination.totalPages)) { page = Math.max(1, result.pagination.totalPages); return render(); }
    const card = el('section', 'card'); card.append(searchForm());
    if (current === 'workers') {
      card.append(table([['worker_code', 'Worker code'], ['first_name', 'Worker', (v, r) => v + ' ' + r.last_name], ['email', 'Login email'], ['user_id', 'Account status', value => el('span', 'pill ' + (value ? 'good' : 'warn'), value ? 'Account Linked' : 'Not linked')]], result.data, (row, group) => {
        if (row.user_id) group.append(el('span', 'pill good', 'Account Linked'));
        else group.append(button('Create account', () => openUser(null, row)), button('Link existing', () => openLink(row).catch(error)));
      }));
      $('content').replaceChildren(note('Choose an existing worker. Creating or linking an account preserves the worker record. Existing links cannot be overwritten or moved.'), card);
    } else {
      card.append(table([['created_at', 'Manila time', formatDate], ['actor', 'Administrator'], ['action', 'Action'], ['record_id', 'Account ID'], ['description', 'Details'], ['ip_address', 'IP address']], result.data));
      $('content').replaceChildren(note('Activity is read from the existing audit_logs table. Passwords and password hashes are never written to these entries.'), card);
    }
    card.append(pagination(result.pagination));
  } catch (e) { if (token === version) { $('content').replaceChildren(el('p', 'admin-empty', 'Records could not be loaded. Use Refresh to retry.')); error(e); } }
  finally { if (token === version) $('content').setAttribute('aria-busy', 'false'); }
}

function field(key, title, type = 'text', { value = '', required = true, options, full = false } = {}) {
  const label = el('label', full ? 'full' : '', title + (required ? ' *' : ''));
  const input = el(options ? 'select' : 'input', 'field'); input.name = key; input.id = 'admin-' + key; input.required = required;
  if (options) { input.add(new Option('Select ' + title.toLowerCase(), '')); options.forEach(([v, text]) => input.add(new Option(text, v))); }
  else { input.type = type; if (type === 'password') { input.autocomplete = key === 'current_password' ? 'off' : 'section-new-account new-password'; input.minLength = key === 'current_password' ? 1 : 6; input.maxLength = 72; } else { input.maxLength = 255; input.autocomplete = 'off'; } if (type === 'email') { input.spellcheck = false; input.setAttribute('autocapitalize', 'none'); } }
  input.value = value;
  if(type==='email'||type==='password'){
   if(type==='password'||!value)guardAccountField(input);
   input.placeholder=type==='email'?'Enter the new account email':key==='current_password'?'Enter your administrator password':'Enter a new password';
  }
  label.append(input);$('dialogFields').append(label);
  if(type==='password')addPasswordToggle(input);
  return input;
}
function prepare(title, details, state) {
  $('adminForm').autocomplete='off';
  modal = state; $('dialogTitle').textContent = title; $('dialogFields').replaceChildren(); $('formError').textContent = ''; $('saveDialog').textContent = 'Save'; $('saveDialog').disabled = false;
  const p = el('p', 'full', details); $('dialogFields').append(p);
}
function reveal() {
  field('current_password', 'Confirm your administrator password', 'password', { full: true });
  $('dialogFields').append(el('p','full admin-password-hint','For confirmation, type your administrator password. It is not the new account password.'));
  returnFocus = document.activeElement; $('adminDialog').showModal();
}
function closeDialog() {
  if (saving) return;
  clearPasswords($('adminForm'));
  if ($('adminDialog').open) $('adminDialog').close(); modal = null;
}
function openUser(user = null, worker = null) {
  const workerOnly=!!worker||!!user?.roles?.includes('Worker')||current==='worker-accounts';
  prepare(user ? 'Edit user account' : 'Create login account', worker ? `Link to ${worker.first_name} ${worker.last_name} (${worker.worker_code}). No new worker profile will be created.` : 'Assign one existing Workforce role. System Administrator and unrelated roles cannot be assigned here.', { type: user ? 'edit' : 'create', user, worker, workerOnly });
  field('name', 'Full name', 'text', { value: user?.name || (worker ? worker.first_name + ' ' + worker.last_name : '') });
  field('email', 'Login email', 'email', { value: user?.email || '' });
  const role = field('role_name', 'Role', 'text', { options: roles.filter(r=>workerOnly?r==='Worker':r!=='Worker').map(r => [r, r]), value: workerOnly ? 'Worker' : user?.roles?.[0] || '' });
  if (workerOnly || user?.worker) { role.value = 'Worker'; role.disabled = true; }
  if (!user) {
    field('password', 'Initial password', 'password'); field('password_confirmation', 'Confirm initial password', 'password');
    $('dialogFields').append(el('p', 'full', 'Use 6+ characters, up to 72 UTF-8 bytes. Share the initial password privately.'));
  }
  reveal();
}
function openReset(user) {
  prepare('Reset account password', `Set a new password for ${user.email}. The current session store will be asked to sign out this account's existing sessions.`, { type: 'reset', user });
  field('password', 'New password', 'password'); field('password_confirmation', 'Confirm new password', 'password'); reveal();
}
async function openLink(worker) {
  prepare('Link existing Worker account', `Select an unlinked Worker login for ${worker.first_name} ${worker.last_name} (${worker.worker_code}).`, { type: 'link', worker });
  const searchLabel = el('label', 'full', 'Find an unlinked Worker login'), input = el('input', 'field'); input.type = 'search'; input.placeholder = 'Search account name or email'; searchLabel.append(input); $('dialogFields').append(searchLabel);
  const hint = el('p', 'full', 'Loading unlinked Worker accounts…'); $('dialogFields').append(hint);
  const select = field('user_id', 'Worker login account', 'text', { options: [], full: true }); select.disabled = true;
  let request = 0;
  const load = async () => {
    const v = ++request; select.disabled = true;
    try {
      const result = await api('available-worker-users?' + new URLSearchParams({ search: input.value.trim() }));
      if (v !== request || modal?.type !== 'link' || modal.worker.id !== worker.id) return;
      select.replaceChildren(new Option('Select an unlinked Worker login', '')); result.data.forEach(u => select.add(new Option(`${u.name} — ${u.email}`, u.id))); select.disabled = !result.data.length;
      hint.textContent = result.hasMore ? 'First 50 matches. Refine the search to find your account.' : result.data.length ? `${result.data.length} eligible Worker accounts.` : 'No eligible account found. Create a new Worker account or refine your search.';
      $('saveDialog').disabled = !result.data.length;
    } catch (e) { if (v === request && modal?.type === 'link') { $('formError').textContent = e.message; $('saveDialog').disabled = true; } }
  };
  input.addEventListener('input', () => { clearTimeout(input.timer); input.timer = setTimeout(load, 250); });
  reveal(); await load();
}
$('adminForm').onsubmit = async e => {
  e.preventDefault(); if (saving || !modal) return;
  $('adminForm').querySelectorAll('input[readonly]').forEach(input=>input.readOnly=false);
  if(!$('adminForm').reportValidity())return;
  const state = modal, data = Object.fromEntries(new FormData(e.currentTarget)); $('formError').textContent = '';
  try {
    if (data.password !== undefined && data.password !== data.password_confirmation) throw Error('Password confirmation does not match.');
    if (data.password && new TextEncoder().encode(data.password).length > 72) throw Error('The password must not exceed 72 UTF-8 bytes.');
    if (state.type === 'create' || state.type === 'edit') { if (state.workerOnly || state.worker || state.user?.worker) data.role_name = 'Worker'; if (state.worker) data.worker_id = state.worker.id; }
    const endpoint = state.type === 'link' ? `workers/${state.worker.id}/link` : state.type === 'reset' ? `users/${state.user.id}/password` : state.type === 'edit' ? `users/${state.user.id}` : 'users';
    saving = true; $('saveDialog').disabled = true; $('saveDialog').textContent = 'Saving…'; $('adminForm').setAttribute('aria-busy', 'true');
    const result = await api(endpoint, state.type === 'edit' ? 'PUT' : 'POST', data);
    saving = false; closeDialog(); toast(result.message); await render();
  } catch (e) { $('formError').textContent = e.message; }
  finally { saving = false; $('saveDialog').disabled = false; $('saveDialog').textContent = 'Save'; $('adminForm').removeAttribute('aria-busy'); }
};
document.querySelectorAll('[data-page]').forEach(b => { b.onclick = () => navigate(b.dataset.page); });
$('createUser').onclick = () => openUser(); $('refresh').onclick = render; $('closeDialog').onclick = $('cancelDialog').onclick = closeDialog;
$('adminDialog').addEventListener('cancel', e => { if (saving) e.preventDefault(); else closeDialog(); });
$('adminDialog').addEventListener('close', () => { clearPasswords($('adminForm')); if (returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus(); else $('pageTitle').focus(); });
$('menu').onclick = () => { $('sidebar').classList.add('open'); $('overlay').hidden = false; $('menu').setAttribute('aria-expanded', 'true'); $('navigation').querySelector('button').focus(); };
$('overlay').onclick = () => closeNav(true);
document.addEventListener('keydown', e => {
  if ($('menu').getAttribute('aria-expanded') !== 'true') return;
  if (e.key === 'Escape') { closeNav(true); return; }
  if (e.key === 'Tab') { const items = [...$('sidebar').querySelectorAll('button')], first = items[0], last = items.at(-1); if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
});
window.matchMedia('(min-width:1024px)').addEventListener('change', () => closeNav());
window.addEventListener('hashchange', () => navigate(location.hash.slice(1)));
navigate(location.hash.slice(1));

window.addEventListener('workforce-notification-open',event=>{if(event.detail.destination==='activity')navigate('activity');});
