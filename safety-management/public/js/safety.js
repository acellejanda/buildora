(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const escape = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = { token: '', data: null, kind: 'dashboard', rows: [], total: 0, page: 1, pageSize: 12, archived: false, editing: null, search: '', notifications: [], notificationFilter: null, readNotifications: new Set(), notificationStoreKey: '', notificationLoading: false, notificationFetched: false, projectAlerts: [], projectSeenKey: '' };
  const base = '/api/safety';
  const btn = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#d8d5cd] bg-white px-3.5 py-2 text-xs font-bold text-[#25323d] shadow-sm transition hover:border-[#ba931c] hover:bg-[#fcf9ed] disabled:opacity-40';
  const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#25323d] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#34434f]';
  const warning = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#f2b705] px-4 py-2.5 text-sm font-extrabold text-[#25323d] shadow-sm transition hover:bg-[#ffd13b]';
  const safeKind = () => state.data?.kinds[state.kind];
  const me = () => state.data?.user;

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...opts,
      headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(!['GET', 'HEAD'].includes(opts.method || 'GET') ? { 'X-CSRF-Token': state.token } : {}), ...(opts.headers || {}) }
    });
    if (res.status === 401) { location.href = '/login'; throw new Error('Session expired.'); }
    const result = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(result.message || 'Request failed.');
    return result;
  }

  let toastTimeout;
  function closeToast() {
    clearTimeout(toastTimeout);
    $('#toast').classList.add('hidden');
  }
  function toast(message, isError = false) {
    if (!message) return;
    const el = $('#toast');
    const icon = $('#toast-icon');
    el.classList.toggle('border-rose-300', isError);
    el.classList.toggle('border-emerald-300', !isError);
    icon.classList.toggle('bg-rose-100', isError);
    icon.classList.toggle('text-rose-700', isError);
    icon.classList.toggle('bg-emerald-100', !isError);
    icon.classList.toggle('text-emerald-700', !isError);
    icon.innerHTML = isError
      ? '<path d="M12 8v5m0 4h.01M10.3 3.9 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>'
      : '<path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/>';
    $('#toast-title').textContent = isError ? 'Action failed' : 'Success';
    $('#toast-message').textContent = message;
    el.setAttribute('role', isError ? 'alert' : 'status');
    el.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(closeToast, isError ? 6500 : 4200);
  }
  // Route errors to the same visible top-right message area; never scroll the page.
  function notice(message) { if (message) toast(message, true); }
  function statusText(v) {
    const str = String(v || '—');
    const bad = /Critical|Failed|Rejected|Expired|Lost|Damaged|Cancelled|Overdue/.test(str);
    const good = /Passed|Resolved|Closed|Completed|Returned|Active/.test(str);
    const color = bad ? 'border-red-300 bg-red-50 text-red-800' : good ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-amber-300 bg-amber-50 text-amber-900';
    return `<span class="inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${color}">${escape(str)}</span>`;
  }
  function displayValue(key, v) {
    if (v === null || v === undefined || v === '') return '—';
    if (key === 'project_id') return state.data?.lookups.projects.find(p => p.id === Number(v))?.name || `Project #${v}`;
    if (key === 'worker_id') return state.data?.lookups.workers.find(w => w.id === Number(v))?.name || `Worker #${v}`;
    if (['assigned_to', 'conducted_by', 'reported_by', 'issued_by', 'investigated_by', 'created_by', 'inspected_by'].includes(key)) return state.data?.lookups.users.find(u => u.id === Number(v))?.name || `User #${v}`;
    const raw = String(v);
    return raw.length > 90 ? raw.slice(0, 87) + '…' : raw;
  }
  const visibleFields = kind => {
    const d = state.data.kinds[kind];
    const always = {
      incidents: ['incident_title', 'project_id', 'incident_type', 'severity_level', 'incident_date', 'incident_status'],
      inspections: ['inspection_type', 'project_id', 'inspection_date', 'inspection_status'],
      hazards: ['hazard_title', 'project_id', 'severity_level', 'hazard_status'],
      actions: ['action_title', 'assigned_to', 'priority_level', 'due_date', 'action_status'],
      trainings: ['training_title', 'training_date', 'training_type', 'training_status'],
      ppe: ['ppe_name', 'worker_id', 'issue_date', 'quantity', 'issuance_status'],
      certifications: ['certification_name', 'worker_id', 'issue_date', 'expiration_date', 'certification_status']
    };
    return (always[kind] || d.fields.map(f => f.name).slice(0, 5)).map(key => d.fields.find(f => f.name === key)).filter(Boolean);
  };

  const iconPaths = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
    incidents: '<path d="m12 3 9 16H3L12 3Z"/><path d="M12 9v4m0 3h.01"/>',
    inspections: '<path d="M9 3h6l1 3h3v15H5V6h3l1-3Z"/><path d="m8 13 3 3 5-6"/>',
    hazards: '<path d="M12 2 2 20h20L12 2Z"/><path d="M12 9v4m0 3h.01"/>',
    actions: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    trainings: '<path d="m3 7 9-4 9 4-9 4-9-4Z"/><path d="M5 9v8c4 3 10 3 14 0V9M21 7v9"/>',
    ppe: '<path d="M4 14v-3a8 8 0 0 1 16 0v3M2 14h20v4H2zM8 11V5m8 6V5"/>',
    certifications: '<rect x="5" y="2" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h5m-5 9v3l4-2 4 2v-3"/>'
  };
  const ico = (key, cls = 'h-[18px] w-[18px]') => `<svg aria-hidden="true" class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${iconPaths[key] || iconPaths.dashboard}</svg>`;
  const closeMobile = () => {
    $('#sidebar').classList.add('-translate-x-full');
    $('#sidebar-backdrop').classList.add('hidden');
    $('#mobile-toggle').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('overflow-hidden');
  };
  const openMobile = () => {
    $('#sidebar').classList.remove('-translate-x-full');
    $('#sidebar-backdrop').classList.remove('hidden');
    $('#mobile-toggle').setAttribute('aria-expanded', 'true');
    document.body.classList.add('overflow-hidden');
  };
  function drawNav() {
    const nav = $('#nav');
    const savedScroll = nav.scrollTop;
    const sections = [['dashboard', 'Dashboard'], ...Object.entries(state.data.kinds).map(([key, v]) => [key, v.title])];
    nav.innerHTML = sections.map(([key, title], index) => {
      const active = state.kind === key;
      const group = index === 1 ? '<span class="mt-4 block px-4 pb-2 pt-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Safety operations</span>' : '';
      const iconClass = 'h-[17px] w-[17px] shrink-0 ' + (active ? 'text-[#f2b705]' : 'text-slate-400');
      const unread = unreadNotifications(key).length;
      const badge = unread ? `<span class="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#d15936] px-1 py-0.5 text-[10px] font-extrabold leading-4 text-white">${unread > 99 ? '99+' : unread}</span>` : '';
      const link = `<button type="button" data-kind="${escape(key)}" aria-current="${active ? 'page' : 'false'}" class="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border-l-[3px] px-3 py-2.5 text-left text-[13px] font-semibold transition ${active ? 'border-[#f2b705] bg-[#394752] text-white shadow-sm' : 'border-transparent text-[#c0cbd3] hover:bg-white/10 hover:text-white'}">${ico(key, iconClass)}<span class="min-w-0 flex-1 truncate">${escape(title)}</span></button>`;
      if (key === 'dashboard') return group + link;
      // Keep the section notification bell visible for read history.
      const hasNotifications = state.notifications.some(n => n.kind === key);
      const bell = hasNotifications ? `<button type="button" data-notify-kind="${escape(key)}" aria-label="${escape(title)} notifications (${unread} unread)" title="${escape(title)} notifications" class="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center gap-0.5 rounded-lg px-1.5 text-[#f2b705] transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b705]"><svg aria-hidden="true" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>${badge}</button>` : '';
      return group + `<div class="flex w-full items-center gap-0.5">${link}${bell}</div>`;
    }).join('');
    nav.scrollTop = savedScroll;
    nav.querySelectorAll('[data-kind]').forEach(x => x.addEventListener('click', () => { closeMobile(); openKind(x.dataset.kind); }));
    nav.querySelectorAll('[data-notify-kind]').forEach(x => x.addEventListener('click', () => { closeMobile(); toggleNotifications(x.dataset.notifyKind); }));
  }
  // UI-only notification center. Source: authorized /api/safety/<kind> records;
  // read-state persists per user in this browser, not across devices.
  const notificationWindowMs = 14 * 24 * 60 * 60 * 1000;
  const statusLabels = { incidents: 'incident_status', inspections: 'inspection_status', hazards: 'hazard_status', actions: 'action_status', trainings: 'training_status', ppe: 'issuance_status', certifications: 'certification_status' };
  const titleKeys = { incidents: 'incident_title', inspections: 'inspection_type', hazards: 'hazard_title', actions: 'action_title', trainings: 'training_title', ppe: 'ppe_name', certifications: 'certification_name' };
  const dateOf = value => {
    if (!value) return null;
    const result = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(result.getTime()) ? null : result;
  };
  const unreadNotifications = kind => state.notifications.filter(n => (!kind || n.kind === kind) && !state.readNotifications.has(n.key));
  const notificationCount = count => count > 99 ? '99+' : String(count);
  const formatNotifyDate = d => d ? d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Safety record';
  const isClosed = v => /^(Closed|Resolved|Completed|Cancelled|Returned|Replaced|Passed|Revoked)$/i.test(String(v || ''));

  function notificationFromRow(kind, row) {
    if (kind === 'workers') {
      return {
        key: `workers:${row.id}`,
        kind,
        title: 'New worker added',
        message: row.name,
        priority: false,
        date: new Date(Number(row.created_ms))
      };
    }
    const changed = dateOf(row.updated_at || row.created_at);
    const created = dateOf(row.created_at);
    const recent = changed && (Date.now() - changed.getTime() <= notificationWindowMs) && (Date.now() >= changed.getTime() - 60 * 60 * 1000);
    const status = String(row[statusLabels[kind]] || '');
    const label = state.data.kinds[kind].title;
    const detail = String(row[titleKeys[kind]] || `${label} #${row.id}`);
    let priority = false;
    let message = '';
    let type = 'update';
    if (kind === 'incidents' && ['High', 'Critical'].includes(row.severity_level) && !isClosed(status)) {
      priority = true; message = `${row.severity_level} severity · ${status || 'Open'}`;
    } else if (kind === 'hazards' && ['High', 'Critical'].includes(row.severity_level) && !isClosed(status)) {
      priority = true; message = `${row.severity_level} hazard · ${status || 'Reported'}`;
    } else if (kind === 'actions' && !isClosed(status) && row.due_date) {
      const due = dateOf(row.due_date);
      if (due && due.getTime() < Date.now()) { priority = true; message = `Corrective action overdue · ${status || 'Pending'}`; }
    } else if (kind === 'ppe' && ['Lost', 'Damaged'].includes(String(row.ppe_condition || ''))) {
      priority = true; message = `PPE condition: ${row.ppe_condition}`;
    } else if (kind === 'certifications' && row.expiration_date && status !== 'Revoked') {
      const expiry = dateOf(row.expiration_date);
      const days = expiry ? Math.ceil((expiry.getTime() - Date.now()) / (24 * 60 * 60 * 1000)) : null;
      if (days !== null && days <= 30) { priority = true; message = days < 0 ? 'Certification expired' : `Certification expires in ${days} day${days === 1 ? '' : 's'}`; }
    }
    if (!recent && !priority) return null;
    if (!message) {
      type = (created && changed && Math.abs(created.getTime() - changed.getTime()) < 3000) ? 'created' : 'updated';
      message = `${label} record ${type}${status ? ' · ' + status : ''}`;
    }
    const dateText = changed ? changed.toISOString() : '';
    return { key: `${kind}:${row.id}:${dateText}:${status}`, kind, title: detail, message, priority, date: changed, recordId: row.id };
  }
  function loadNotificationReadState() {
    const user = state.data.user;
    state.notificationStoreKey = `buildora-safety-notifications-read-v1:${user.id}:${user.email || ''}`;
    try {
      const raw = JSON.parse(localStorage.getItem(state.notificationStoreKey) || '[]');
      state.readNotifications = new Set(Array.isArray(raw) ? raw.filter(k => typeof k === 'string').slice(-1500) : []);
    } catch { state.readNotifications = new Set(); }
  }
  function saveNotificationReadState() {
    try { localStorage.setItem(state.notificationStoreKey, JSON.stringify([...state.readNotifications].slice(-1500))); }
    catch { /* Local storage may be disabled by browser policy. */ }
  }
  function markNotificationRead(keys) {
    for (const key of keys) state.readNotifications.add(key);
    saveNotificationReadState();
    // Preserve the selected filter: in Unread, only the clicked item disappears.
    renderNotificationCenter();
  }
  function notificationPanelVisible() { return !$('#notification-panel').classList.contains('hidden'); }
  function closeNotifications() {
    $('#notification-panel').classList.add('hidden');
    $('#main-notification-button').setAttribute('aria-expanded', 'false');
  }
  function toggleNotifications(kind = null) {
    if (notificationPanelVisible() && state.notificationFilter === kind) { closeNotifications(); return; }
    state.notificationFilter = kind;
    $('#notification-panel').classList.remove('hidden');
    $('#main-notification-button').setAttribute('aria-expanded', 'true');
    renderNotificationCenter();
    if (!state.notificationFetched && !state.notificationLoading) void refreshNotifications();
  }
  let notificationView = 'unread';
  function renderNotificationCenter() {
    if (!state.data) return;
    const unread = unreadNotifications();
    const count = $('#main-notification-count');
    count.textContent = notificationCount(unread.length);
    count.classList.toggle('hidden', unread.length === 0);
    $('#main-notification-button').setAttribute('aria-label', `Safety notifications (${unread.length} unread)`);
    const section = state.notifications.filter(n => !state.notificationFilter || n.kind === state.notificationFilter);
    const filtered = section.filter(n => notificationView === 'all' || (notificationView === 'unread' ? !state.readNotifications.has(n.key) : state.readNotifications.has(n.key)));
    $('#notification-heading').textContent = state.notificationFilter ? `${state.data.kinds[state.notificationFilter]?.title || 'Projects'} notifications` : 'Notifications';
    $('#notification-subtitle').textContent = `${section.length} notifications · ${section.filter(n => !state.readNotifications.has(n.key)).length} unread${state.notificationLoading ? ' · Refreshing…' : ''}`;
    $('#notifications-mark-all').textContent = state.notificationFilter ? 'Mark section as read' : 'Mark all as read';
    $('#notifications-mark-all').disabled = !section.some(n => !state.readNotifications.has(n.key));
    const filters = $('#notification-status-filters');
    if (filters) filters.querySelectorAll('[data-notification-view]').forEach(b => {
      const active = b.dataset.notificationView === notificationView;
      b.setAttribute('aria-pressed', String(active));
      b.classList.toggle('bg-[#25323d]', active);
      b.classList.toggle('text-white', active);
      b.classList.toggle('bg-white', !active);
      b.classList.toggle('text-[#25323d]', !active);
    });
    $('#notification-list').innerHTML = filtered.length ? filtered.slice(0, 50).map(n => {
      const isRead = state.readNotifications.has(n.key);
      return `<article class="mb-1 rounded-lg border border-[#e8e3d8] ${isRead ? 'bg-[#f5f4f0]' : 'bg-white'} p-3">
      <div class="flex items-start gap-2.5"><span class="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${isRead ? 'bg-[#e6e8e8] text-[#69747a]' : 'bg-[#f8edca] text-[#92701a]'}">${ico(n.kind, 'h-[16px] w-[16px]')}</span><div class="min-w-0 flex-1"><p class="break-words text-[12px] ${isRead ? 'font-medium' : 'font-extrabold'} text-[#25323d]">${escape(n.title)} ${isRead ? '<span class="text-[10px] text-[#738088]">· Read</span>' : '<span class="text-[10px] text-[#a27613]">· New</span>'}</p><p class="mt-1 break-words text-[11px] leading-4 text-[#5b6871]">${escape(n.message)}</p><p class="mt-1 text-[10px] font-semibold text-[#849099]">${escape(state.data.kinds[n.kind]?.title || (n.kind === 'workers' ? 'Workforce Management' : 'Projects'))} · ${escape(formatNotifyDate(n.date))}</p></div></div>
      <div class="mt-2 flex items-center justify-end gap-2">${isRead ? '' : `<button type="button" data-notif-read="${escape(n.key)}" class="rounded-md px-2 py-1.5 text-[11px] font-bold text-[#68737a] hover:bg-[#ecebe7]">Mark as read</button>`}${n.kind === 'workers' ? '' : `<button type="button" data-notif-view="${escape(n.key)}" class="rounded-md bg-[#25323d] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#394752]">View section</button>`}</div></article>`;
    }).join('') : '<p class="px-4 py-9 text-center text-xs text-[#68737a]">No notifications in this view.</p>';
    drawNav();
  }
  async function refreshNotifications() {
    if (!state.data || state.notificationLoading) return;
    state.notificationLoading = true;
    $('#notification-subtitle').textContent = 'Checking safety updates…';
    const kinds = Object.keys(state.data.kinds);
    if (state.data.canManage) kinds.push('workers');
    const results = await Promise.allSettled(kinds.map(kind => api(kind === 'workers'
      ? `${base}/worker-notifications`
      : `${base}/${kind}?page=1&pageSize=12`)));
    let anySuccess = false;
    const found = [];
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      if (result.status !== 'fulfilled') {
        if (kinds[i] === 'workers') {
          found.push(...state.notifications.filter(n => n.kind === 'workers'));
        }
        continue;
      }
      anySuccess = true;
      for (const row of (result.value.rows || [])) {
        const notification = notificationFromRow(kinds[i], row);
        if (notification) found.push(notification);
      }
    }
    if (anySuccess) {
      state.notifications = [...found, ...state.projectAlerts].sort((a, b) => (b.priority - a.priority) || ((b.date?.getTime() || 0) - (a.date?.getTime() || 0))).slice(0, 70);
      state.notificationFetched = true;
    }
    state.notificationLoading = false;
    renderNotificationCenter();
    if (!anySuccess && notificationPanelVisible()) $('#notification-subtitle').textContent = 'Could not load safety updates. Select Refresh to retry.';
  }
  function notificationListClick(event) {
    const read = event.target.closest('[data-notif-read]');
    const view = event.target.closest('[data-notif-view]');
    if (read) {
      event.preventDefault();
      event.stopPropagation();
      // Mark only the clicked notification; it disappears only from Unread.
      const key = read.dataset.notifRead;
      if (!key) return;
      markNotificationRead([key]);
      return;
    }
    if (view) {
      const n = state.notifications.find(item => item.key === view.dataset.notifView);
      if (!n) return;
      markNotificationRead([n.key]);
      closeNotifications();
      void openKind(n.kind === 'projects' ? 'dashboard' : n.kind);
    }
  }
  function renderActions() {
    const div = $('#actions'); div.innerHTML = '';
    if (state.kind === 'dashboard') {
      if (state.data.kinds.hazards?.canCreate) div.innerHTML = `<button data-act="create-hazard" class="${warning}">${ico('hazards')} Report a hazard</button>`;
      else div.innerHTML = `<button data-act="refresh" class="${btn}">${ico('dashboard')} Refresh dashboard</button>`;
      return;
    }
    const canAdd = safeKind()?.canCreate;
    div.innerHTML = `
      ${state.data.canManage ? `<button data-act="archive-toggle" class="${btn}">${state.archived ? '← Active records' : 'Archive'}</button>` : ''}
      ${!state.archived ? `<a class="${btn}" href="${base}/${state.kind}/export" download="buildora-${state.kind}.csv" title="Export safety records">Export CSV</a>` : ''}
      <button data-act="print" class="${btn}">Print page</button>
      ${canAdd && !state.archived ? `<button data-act="add" class="${warning}">+ Add record</button>` : ''}`;
  }
  function trackProjects(projects) {
    const user = state.data.user || {};
    const key = `buildora-projects-seen-v1:${user.id}`;
    state.projectSeenKey = key;
    const ids = projects.map(p => String(p.id));
    try {
      const previous = JSON.parse(localStorage.getItem(key) || 'null');
      if (Array.isArray(previous)) {
        const seen = new Set(previous);
        for (const project of projects) {
          if (!seen.has(String(project.id))) {
            const alertKey = `projects:${project.id}`;
            if (!state.projectAlerts.some(n => n.key === alertKey)) state.projectAlerts.push({key: alertKey, kind: 'projects', title: project.name, message: 'New project available to your account', priority: true, date: new Date(), recordId: project.id});
          }
        }
      }
      localStorage.setItem(key, JSON.stringify(ids));
    } catch { /* Storage may be unavailable. */ }
  }
  async function refreshProjectVisibility() {
    if (!state.data) return;
    try {
      const fresh = await api(`${base}/bootstrap`);
      state.data.lookups.projects = fresh.lookups.projects;
      trackProjects(state.data.lookups.projects || []);
      if (state.kind === 'dashboard') renderDashboard();
      await refreshNotifications();
    } catch (e) { console.warn('Project visibility refresh failed:', e); }
  }
  function showAllProjects() {
    const projects = [...(state.data?.lookups?.projects || [])].sort((a,b)=>Number(b.id)-Number(a.id));
    let overlay = $('#projects-overlay');
    if (!overlay) {
      overlay = document.createElement('div'); overlay.id='projects-overlay';
      overlay.className='fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4';
      overlay.innerHTML='<section role="dialog" aria-modal="true" aria-label="All visible projects" class="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl bg-white p-5 shadow-xl"><div class="mb-3 flex items-center justify-between"><h2 class="text-lg font-extrabold">All visible projects</h2><button id="close-projects" class="rounded-lg border px-3 py-2 text-sm font-bold">Close ✕</button></div><input id="project-search" type="search" class="mb-3 w-full rounded-lg border px-3 py-2" placeholder="Search projects…"><div id="projects-full-list" class="min-h-0 flex-1 space-y-2 overflow-y-auto"></div></section>';
      document.body.appendChild(overlay);
      overlay.addEventListener('click',e=>{if(e.target===overlay || e.target.closest('#close-projects'))overlay.remove()});
      overlay.querySelector('#project-search').addEventListener('input',render);
    }
    function render(){const q=overlay.querySelector('#project-search').value.toLowerCase();const matched=projects.filter(p=>p.name.toLowerCase().includes(q));overlay.querySelector('#projects-full-list').innerHTML=matched.map(p=>`<div class="rounded-lg border border-[#e1ddd2] p-3 text-sm">${escape(p.name)}</div>`).join('') || '<p class="text-sm text-gray-500">No matching projects</p>';}
    render(); overlay.querySelector('#project-search').focus();
  }
  document.addEventListener('click', e => { if (e.target.closest('#view-all-projects')) showAllProjects(); });
  function renderDashboard() {
    const stats = state.data.summary.counts || {};
    const cards = [
      ['incidents', 'Incidents'], ['hazards', 'Hazard reports'], ['inspections', 'Inspections'], ['actions', 'Corrective actions'],
      ['trainings', 'Safety training'], ['ppe', 'PPE issuance'], ['certifications', 'Certifications']
    ].filter(([k]) => k in state.data.kinds);
    $('#stats').innerHTML = cards.map(([k, title], index) => `<button type="button" data-open="${k}" aria-label="View ${escape(title)}" class="group relative flex min-h-[92px] items-center justify-between gap-3 overflow-hidden rounded-xl border border-[#dad8d1] bg-[#fcfbf9] px-4 py-3 text-left shadow-sm transition hover:border-[#d3ab3a] hover:bg-white hover:shadow-md"><span aria-hidden="true" class="absolute inset-y-3 left-0 w-[3px] rounded-r ${k === 'incidents' ? 'bg-[#bd684c]' : k === 'hazards' ? 'bg-[#f2b705]' : 'bg-[#25323d]'}"></span><span class="min-w-0 flex-1"><span class="block text-[11px] font-semibold leading-4 text-[#64717b]">${escape(title)}</span><span class="mt-1.5 block text-[27px] font-extrabold leading-none tabular-nums tracking-tight text-[#25323d]">${Number(stats[k] || 0).toLocaleString()}</span></span><span aria-hidden="true" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${index < 2 ? 'bg-[#f9edcc] text-[#92701a]' : 'bg-[#e8ebec] text-[#25323d]'} transition group-hover:scale-105">${ico(k, 'h-[18px] w-[18px]')}</span></button>`).join('');
    $('#quick-links').innerHTML = cards.map(([key, title]) => `<button type="button" data-open="${key}" class="group flex min-h-[50px] items-center gap-2.5 rounded-lg border border-[#e2dfd7] bg-white px-3 py-2 text-left text-[12px] font-semibold text-[#25323d] transition hover:border-[#caa134] hover:bg-[#fffcf3]"><span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#f3f1ea] text-[#52616b] group-hover:bg-[#f9edcc] group-hover:text-[#93701b]">${ico(key, 'h-4 w-4')}</span><span class="min-w-0 flex-1">${escape(title)}</span><span aria-hidden="true" class="text-[#9a8b67]">→</span></button>`).join('');
    const recent = state.data.summary.recent || [];
    $('#recent-activity').innerHTML = recent.length ? recent.map(a => `<div class="flex gap-2.5 border-b border-[#eeeae3] py-2.5 last:border-0"><span aria-hidden="true" class="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#d8a821] ring-4 ring-[#fbf3da]"></span><div class="min-w-0"><p class="text-[13px] font-bold text-[#25323d]">${escape(a.action)}</p><p class="mt-1 break-words text-xs leading-5 text-[#68737a]">${escape(a.description || 'Safety record updated')}</p><p class="mt-1 text-[11px] text-[#889299]">${escape(a.actor || 'System')} · ${escape(a.created_at)}</p></div></div>`).join('') : '<div class="rounded-xl border border-dashed border-[#d8d5cd] bg-[#faf9f6] px-4 py-6 text-center"><p class="text-sm font-bold text-[#50606b]">No recent activity</p><p class="mt-1 text-xs leading-5 text-[#76818a]">Activity is shown here when available to your role.</p></div>';
    const projects = state.data.lookups?.projects || [];
    const newIds = new Set(state.projectAlerts.filter(n => !state.readNotifications.has(n.key)).map(n => String(n.recordId)));
    $('#scope-summary').textContent = `${projects.length} ${projects.length === 1 ? 'project' : 'projects'} available to this account`;
    const visibleProjects = [...projects].sort((a,b) => Number(b.id) - Number(a.id)).slice(0, 5);
    $('#scope-projects').innerHTML = visibleProjects.length ? visibleProjects.map(p => `<div class="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#e1ddd2] bg-[#faf8f2] px-3 py-2 text-xs font-semibold text-[#52616b]"><span class="min-w-0 truncate" title="${escape(p.name)}">${escape(p.name)}</span>${newIds.has(String(p.id)) ? '<span class="shrink-0 rounded bg-[#f9edcc] px-2 py-1 text-[#91680e]">NEW</span>' : ''}</div>`).join('') : '<p class="text-xs leading-5 text-[#68737a]">No assigned projects yet.</p>';
    const viewAll = $('#view-all-projects');
    if (viewAll) { viewAll.textContent = `View all ${projects.length} projects →`; viewAll.classList.toggle('hidden', projects.length === 0); }
    $('#dashboard-updated').textContent = 'Updated ' + new Date().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    $('#dashboard-section').classList.remove('hidden');
    $('#records-section').classList.add('hidden');
  }

  function rowButtons(row) {
    const rid = Number(row.id);
    if (state.archived) return state.data.canManage ? `<div class="flex flex-wrap gap-2 whitespace-nowrap"><button data-action="restore" data-id="${rid}" class="${btn}">Restore</button><button data-action="purge" data-id="${rid}" class="${btn} text-red-700">Delete permanently</button></div>` : '—';
    const canEdit = state.data.canManage || (safeKind().canCreate && (row.reported_by === me().id) && (state.kind === 'incidents' ? row.incident_status === 'Reported' : row.hazard_status === 'Reported'));
    return `<div class="flex flex-wrap gap-2 whitespace-nowrap">${canEdit ? `<button data-action="edit" data-id="${rid}" class="${btn}">Edit</button>` : ''}${state.data.canManage ? `<button data-action="archive" data-id="${rid}" class="${btn}">Archive</button>` : ''}</div>`;
  }
  function renderRows() {
    const fields = visibleFields(state.kind);
    const rows = state.rows.filter(row => !state.search || Object.values(row).some(v => String(v ?? '').toLowerCase().includes(state.search)));
    $('#table-head').innerHTML = '<tr><th class="whitespace-nowrap px-5 py-3.5">ID</th>' + fields.map(f => `<th class="whitespace-nowrap px-5 py-3.5">${escape(f.label)}</th>`).join('') + '<th class="whitespace-nowrap px-5 py-3.5">Actions</th></tr>';
    $('#table-body').innerHTML = rows.length ? rows.map(row => `<tr class="align-top transition hover:bg-[#fffaf0]"><td class="whitespace-nowrap px-5 py-4 font-extrabold text-[#59646c]">${escape(row.id)}</td>${fields.map(f => {
      const text = displayValue(f.name, row[f.name]);
      const value = f.type === 'select' && /(status|severity|priority|condition)/.test(f.name) ? statusText(text) : escape(text);
      return `<td class="max-w-[275px] px-5 py-4 leading-6 text-[#39454e]">${value}</td>`;
    }).join('')}<td class="px-5 py-3">${rowButtons(row)}</td></tr>`).join('') : `<tr><td colspan="${fields.length + 2}" class="p-12 text-center text-sm text-[#5d6870]">${state.search ? 'No matching records on this page.' : 'No records yet. Use Add record if your role permits it.'}</td></tr>`;
    $('#section-count').textContent = `${state.total.toLocaleString()} ${state.archived ? 'archived' : 'active'} ${state.total === 1 ? 'record' : 'records'} · ${state.archived ? 'Archive view' : 'Live database'}`;
    const start = state.total ? (state.page - 1) * state.pageSize + 1 : 0;
    const end = Math.min(state.total, state.page * state.pageSize);
    $('#paging-label').textContent = `Showing ${start}–${end} of ${state.total} · Page ${state.page}`;
    $('#prev').disabled = state.page <= 1;
    $('#next').disabled = state.page * state.pageSize >= state.total;
    $('#records-section').classList.remove('hidden'); $('#dashboard-section').classList.add('hidden');
  }
  async function loadRecords() {
    if (state.kind === 'dashboard') return;
    const path = state.archived ? `${state.kind}/archived` : state.kind;
    try {
      const data = await api(`${base}/${path}?page=${state.page}&pageSize=${state.pageSize}`);
      state.rows = data.rows; state.total = data.total; state.page = data.page;
      renderRows(); renderActions();
    } catch (e) { notice(e.message); }
  }
  async function openKind(kind) {
    if (kind !== 'dashboard' && !state.data.kinds[kind]) return;
    state.kind = kind; state.page = 1; state.archived = false; state.search = ''; $('#search').value = '';
    $('#page-title').textContent = kind === 'dashboard' ? document.body.dataset.dashboard.split('-').map(x => x[0].toUpperCase() + x.slice(1)).join(' ') + ' Dashboard' : state.data.kinds[kind].title;
    $('#page-subtitle').textContent = kind === 'dashboard' ? 'Live records and safety operations available to your account.' : 'Review safety records, track progress and manage the actions permitted for your role.';
    $('#breadcrumb').textContent = kind === 'dashboard' ? 'Dashboard' : state.data.kinds[kind].title;
    $('#section-title').textContent = kind === 'dashboard' ? 'Records' : state.data.kinds[kind].title;
    notice(''); drawNav(); renderActions();
    if (kind === 'dashboard') { try { state.data.summary = await api(`${base}/summary`); } catch (e) { notice(e.message); } renderDashboard(); }
    else await loadRecords();
  }

  function editorFields(row) {
    const kind = safeKind();
    let fields = kind.fields;
    if (!state.data.canManage) fields = fields.filter(f => !['incident_status', 'hazard_status', 'investigated_by', 'assigned_to', 'immediate_action', 'investigation_findings', 'preventive_measures', 'corrective_action'].includes(f.name));
    return fields.map(field => {
      let raw = row?.[field.name];
      if (field.type === 'datetime-local' && raw) raw = String(raw).replace(' ', 'T').slice(0, 16);
      if (field.type === 'date' && raw) raw = String(raw).slice(0, 10);
      if (field.type === 'time' && raw) raw = String(raw).slice(0, 5);
      const label = `<label for="fld-${escape(field.name)}" class="mb-2 block text-[13px] font-bold text-[#39444d]">${escape(field.label)}${field.required ? ' <span class="text-red-700">*</span>' : ''}</label>`;
      const attrs = `name="${escape(field.name)}" id="fld-${escape(field.name)}" ${field.required ? 'required' : ''} class="w-full min-h-11 rounded-lg border border-[#d8d5cd] bg-white px-3.5 py-2.5 text-sm text-[#25323d] outline-none transition focus:border-[#b68b12] focus:ring-2 focus:ring-[#f2b705]/20"`;
      let control = '';
      if (['project', 'worker', 'user', 'select'].includes(field.type)) {
        const options = field.type === 'select' ? field.options.map(x => ({ id: x, name: x })) : state.data.lookups[field.type === 'project' ? 'projects' : field.type === 'worker' ? 'workers' : 'users'];
        control = `<select ${attrs}><option value="">${field.required ? 'Choose ' + escape(field.label) : 'Optional'}</option>${(options || []).map(o => `<option value="${escape(o.id)}" ${String(o.id) === String(raw) ? 'selected' : ''}>${escape(o.name)}</option>`).join('')}</select>`;
      } else if (field.type === 'textarea') {
        control = `<textarea ${attrs} rows="3" maxlength="10000">${escape(raw ?? '')}</textarea>`;
      } else {
        const typ = field.type === 'positive-int' ? 'number' : field.type;
        control = `<input ${attrs} type="${escape(typ)}" value="${escape(raw ?? '')}" ${typ === 'number' ? 'min="1" step="1"' : ''} ${field.max ? `maxlength="${field.max}"` : ''}>`;
      }
      return `<div class="${field.type === 'textarea' ? 'sm:col-span-2' : ''}">${label}${control}</div>`;
    }).join('');
  }
  function openEditor(row = null) {
    if (!safeKind()?.canCreate) return;
    state.editing = row || null;
    $('#dialog-title').textContent = row ? `Edit ${safeKind().title.toLowerCase()} #${row.id}` : `New ${safeKind().title.toLowerCase()}`;
    $('#form-fields').innerHTML = editorFields(row);
    $('#form-error').textContent = ''; $('#editor').showModal();
  }
  async function saveForm(event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const data = {};
    const fields = event.currentTarget.querySelectorAll('[name]');
    for (const field of fields) {
      if (!field.value && !field.required) { if (state.editing) data[field.name] = null; continue; }
      data[field.name] = field.value;
    }
    const id = state.editing?.id;
    const action = id ? 'PUT' : 'POST';
    const save = $('#save'); save.disabled = true; $('#form-error').textContent = '';
    try {
      const result = await api(`${base}/${state.kind}${id ? '/' + id : ''}`, { method: action, body: JSON.stringify(data) });
      $('#editor').close(); toast(result.message); state.page = 1;
      state.data.summary = await api(`${base}/summary`); await loadRecords(); void refreshNotifications();
    } catch (e) { $('#form-error').textContent = e.message; } finally { save.disabled = false; }
  }
  async function rowAction(act, id) {
    const row = state.rows.find(r => String(r.id) === String(id));
    if (!row) return;
    if (act === 'edit') { openEditor(row); return; }
    const details = {
      archive: ['DELETE', `${base}/${state.kind}/${id}`, 'Archive this record? You can restore it later.'],
      restore: ['POST', `${base}/${state.kind}/${id}/restore`, 'Restore this record?'],
      purge: ['DELETE', `${base}/${state.kind}/${id}/permanent`, 'Permanently delete this record? This cannot be undone.']
    }[act];
    if (!details || !confirm(details[2])) return;
    if (act === 'purge' && !confirm('Final confirmation: permanently delete this record from MySQL?')) return;
    try { const result = await api(details[1], { method: details[0] }); toast(result.message); await loadRecords(); void refreshNotifications(); }
    catch (e) { notice(e.message); }
  }
  function printTable() {
    const fields = visibleFields(state.kind);
    const title = state.data.kinds[state.kind].title;
    const rows = state.rows.filter(row => !state.search || Object.values(row).some(v => String(v ?? '').toLowerCase().includes(state.search)));
    $('#print-region').innerHTML = `<div class="mb-5 border-b-4 border-[#26333d] pb-4"><h1 class="text-3xl font-extrabold">BUILDORA</h1><p class="mt-1 text-sm font-semibold">Safety Management · ${escape(title)} ${state.archived ? '(Archive)' : ''}</p><p class="mt-1 text-xs">Printed ${escape(new Date().toLocaleString())} · Page ${state.page} · ${rows.length} records in print view</p></div>
      <table class="w-full table-auto border-collapse text-left text-xs"><thead><tr class="border-b-2 border-black"><th class="p-2">ID</th>${fields.map(f => `<th class="p-2">${escape(f.label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr class="break-inside-avoid border-b border-slate-300"><td class="p-2">${escape(row.id)}</td>${fields.map(f => `<td class="break-words p-2">${escape(displayValue(f.name, row[f.name]))}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p class="mt-8 border-t border-slate-300 pt-2 text-xs">Generated from actual database records. This printout includes the currently loaded page, not the complete database.</p>`;
    window.print();
  }
  function actionsClick(event) {
    const a = event.target.closest('[data-act]'); if (!a) return;
    switch (a.dataset.act) {
      case 'create-hazard': openKind('hazards').then(() => openEditor()); break;
      case 'add': openEditor(); break;
      case 'refresh': openKind('dashboard'); break;
      case 'archive-toggle': state.archived = !state.archived; state.page = 1; loadRecords(); break;
      case 'print': printTable(); break;
    }
  }
  function showSignoutDialog() { $('#signout-dialog').showModal(); }
  function closeSignoutDialog() { if (!$('#confirm-signout').disabled) $('#signout-dialog').close(); }
  async function confirmSignOut() {
    const yes=$('#confirm-signout'), error=$('#signout-dialog-error');
    yes.disabled=true; error.classList.add('hidden');
    try { await api('/api/auth/logout', {method:'POST'}); location.assign('/login'); }
    catch(e) { error.textContent=e.message || 'Sign out failed'; error.classList.remove('hidden'); yes.disabled=false; }
  }
  async function boot() {
    $('#actions').addEventListener('click', actionsClick);
    $('#stats').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openKind(b.dataset.open); });
    $('#quick-links').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openKind(b.dataset.open); });
    $('#table-body').addEventListener('click', e => { const b = e.target.closest('[data-action]'); if (b) rowAction(b.dataset.action, b.dataset.id); });
    $('#prev').addEventListener('click', () => { if (state.page > 1) { state.page--; loadRecords(); } });
    $('#next').addEventListener('click', () => { if (state.page * state.pageSize < state.total) { state.page++; loadRecords(); } });
    $('#search').addEventListener('input', e => { state.search = e.target.value.trim().toLowerCase(); renderRows(); });
    $('#record-form').addEventListener('submit', saveForm);
    $('#close-editor').addEventListener('click', () => $('#editor').close());
    $('#editor').addEventListener('click', e => { if (e.target === $('#editor')) $('#editor').close(); });
    $('#cancel-editor').addEventListener('click', () => $('#editor').close());
    $('#signout').addEventListener('click', showSignoutDialog);
    $('#cancel-signout').addEventListener('click', closeSignoutDialog);
    $('#confirm-signout').addEventListener('click', confirmSignOut);
    $('#signout-dialog').addEventListener('click',e=>{if(e.target===$('#signout-dialog'))closeSignoutDialog();});
    $('#toast-close').addEventListener('click', closeToast);
    $('#main-notification-button').addEventListener('click', () => toggleNotifications(null));
    $('#notifications-close').addEventListener('click', closeNotifications);
    $('#notifications-refresh').addEventListener('click', () => void refreshNotifications());
    $('#notifications-mark-all').addEventListener('click', () => markNotificationRead(unreadNotifications(state.notificationFilter).map(n => n.key)));
    $('#notification-list').addEventListener('click', notificationListClick);
    $('#notification-status-filters').addEventListener('click', e => { const b=e.target.closest('[data-notification-view]'); if(b){notificationView=b.dataset.notificationView;renderNotificationCenter();} });
    document.addEventListener('click', e => { if (notificationPanelVisible() && !e.target.closest('#notification-anchor') && !e.target.closest('[data-notify-kind]')) closeNotifications(); });
    $('#mobile-toggle').addEventListener('click', () => $('#sidebar').classList.contains('-translate-x-full') ? openMobile() : closeMobile());
    $('#mobile-close').addEventListener('click', closeMobile);
    $('#sidebar-backdrop').addEventListener('click', closeMobile);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeNotifications(); closeMobile(); } });
    $('#page-size').addEventListener('change', e => { state.pageSize = Number(e.target.value) || 12; state.page = 1; state.search = ''; $('#search').value = ''; loadRecords(); });
    try {
      const csrf = await api('/api/auth/csrf'); state.token = csrf.token;
      state.data = await api(`${base}/bootstrap`);
      loadNotificationReadState();
      trackProjects(state.data.lookups?.projects || []);
      $('#user-avatar').textContent = String(state.data.user?.name || 'U').trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('');
      await openKind('dashboard');
      await refreshNotifications();
      window.setInterval(() => { if (document.visibilityState === 'visible') void refreshProjectVisibility(); }, 30000);
    } catch (e) { notice(e.message); }
  }
  boot();
})();
