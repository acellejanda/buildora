const ZONE = 'Asia/Manila';
const pad = value => String(value).padStart(2, '0');

export function manilaNow(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(now).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export function to24Hour(hour, minute, period) {
  if (!/^(0?[1-9]|1[0-2])$/.test(String(hour)) || !/^[0-5]\d$/.test(String(minute)) || !['AM', 'PM'].includes(period)) return '';
  return `${pad(Number(hour) % 12 + (period === 'PM' ? 12 : 0))}:${minute}`;
}

export function to12Hour(value) {
  const match = /^(\d{2}):([0-5]\d)(?::([0-5]\d))?$/.exec(value || '');
  if (!match || Number(match[1]) > 23) return null;
  const hour = Number(match[1]);
  return { hour: pad(hour % 12 || 12), minute: match[2], period: hour < 12 ? 'AM' : 'PM' };
}

// SQL TIME and DATEONLY values are wall-clock/calendar values, not UTC instants.
export function formatClock(value) {
  const p = to12Hour(value);
  return p ? `${Number(p.hour)}:${p.minute} ${p.period}` : '—';
}

export function formatManilaTime(value) {
  if (!value) return '—';
  if (to12Hour(value)) return formatClock(value);
  const text = String(value);
  const instant = new Date(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(text) ? text.replace(' ', 'T') + '+08:00' : value);
  return Number.isNaN(+instant) ? '—' : instant.toLocaleTimeString('en-PH', { timeZone: ZONE, hour: 'numeric', minute: '2-digit', hour12: true });
}

export function validCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1000 || month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function validateWorkTimes(data, mode) {
  const start = mode === 'attendance' ? data.time_in : data.start_time;
  const end = mode === 'attendance' ? data.time_out : data.end_time;
  if (mode === 'attendance' && ['Absent', 'On Leave'].includes(data.attendance_status)) {
    if (start || end) throw Error('Absent and On Leave records cannot contain work times.');
    return;
  }
  if (!to12Hour(start) || !to12Hour(end)) throw Error('Select both start and end times, including AM or PM.');
  if (start.slice(0, 5) === end.slice(0, 5)) throw Error('Start and end times must be different.');
  if (end < start && (mode === 'attendance' || data.shift_type !== 'Night')) {
    throw Error(mode === 'attendance' ? 'Time Out must be later than Time In on the same Manila date.' : 'End time must follow start time. Select Night for an overnight shift.');
  }
}

const controls = new WeakMap();
const defaults = new WeakMap();
let sequence = 0;
let installed = false;
function icon(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', kind === 'date' ? 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z' : 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z');
  svg.append(path); return svg;
}
function button(text, label, click) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'dt-shortcut'; b.textContent = text;
  b.setAttribute('aria-label', label); b.addEventListener('click', click); return b;
}
function changed(input) {
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}
function calendarFor(input, trigger, title) {
  const panel = document.createElement('div'); panel.className = 'dt-calendar-panel'; panel.setAttribute('popover', 'auto');
  panel.id = 'dt-calendar-' + (++sequence); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Choose ' + title);
  trigger.setAttribute('popovertarget', panel.id); trigger.setAttribute('aria-controls', panel.id); trigger.setAttribute('aria-expanded', 'false');
  let shown;
  const header = document.createElement('div'); header.className = 'dt-calendar-heading';
  const month = document.createElement('select'); month.setAttribute('aria-label', 'Month');
  Array.from({length:12},(_,i)=>new Date(2024,i,1).toLocaleDateString('en',{month:'long'})).forEach((name,i)=>month.append(new Option(name,String(i))));
  const year = document.createElement('input'); year.type='number'; year.min='1000';year.max='9999';year.setAttribute('aria-label','Year');
  const grid = document.createElement('div');grid.className='dt-calendar-grid';grid.setAttribute('role','group');grid.setAttribute('aria-label','Days');
  const pick = value => {input.value=value; changed(input);panel.hidePopover();input.focus();};
  function draw() {
    month.value=String(shown.getUTCMonth());year.value=String(shown.getUTCFullYear());grid.replaceChildren();
    ['Su','Mo','Tu','We','Th','Fr','Sa'].forEach(day=>{const label=document.createElement('span');label.textContent=day;grid.append(label);});
    for(let i=0;i<new Date(Date.UTC(shown.getUTCFullYear(),shown.getUTCMonth(),1)).getUTCDay();i++)grid.append(document.createElement('span'));
    const count=new Date(Date.UTC(shown.getUTCFullYear(),shown.getUTCMonth()+1,0)).getUTCDate();
    for(let day=1;day<=count;day++){
      const value=String(shown.getUTCFullYear()).padStart(4,'0')+'-'+pad(shown.getUTCMonth()+1)+'-'+pad(day);
      const b=button(String(day),new Date(value+'T00:00:00Z').toLocaleDateString('en-PH',{timeZone:'UTC',dateStyle:'full'}),()=>pick(value));
      b.className='dt-calendar-day';b.dataset.date=value;b.disabled=!!(input.min&&value<input.min||input.max&&value>input.max);
      if(value===input.value)b.setAttribute('aria-pressed','true');if(value===manilaNow().date)b.setAttribute('aria-current','date');
      grid.append(b);
    }
  }
  const move=delta=>{shown.setUTCMonth(shown.getUTCMonth()+delta);if(shown.getUTCFullYear()<1000)shown=new Date('1000-01-01T00:00:00Z');if(shown.getUTCFullYear()>9999)shown=new Date('9999-12-01T00:00:00Z');draw();};
  header.append(button('<','Previous month',()=>move(-1)),month,year,button('>','Next month',()=>move(1)));
  month.onchange=()=>{shown.setUTCMonth(Number(month.value));draw();};
  year.onchange=()=>{if(Number.isInteger(Number(year.value))&&Number(year.value)>=1000&&Number(year.value)<=9999){shown.setUTCFullYear(Number(year.value));draw();}};
  const footer=document.createElement('div');footer.className='dt-calendar-footer';
  const today=button('Today','Select today',()=>pick(manilaNow().date));
  const clear=button('Clear','Clear '+title,()=>pick(''));
  footer.append(today,clear,button('Close','Close calendar',()=>{panel.hidePopover();input.focus();}));panel.append(header,grid,footer);
  panel.addEventListener('toggle',e=>{
    trigger.setAttribute('aria-expanded',String(e.newState==='open'));
    if(e.newState!=='open')return;
    const initial=validCalendarDate(input.value)?input.value:manilaNow().date;
    shown=new Date(initial.slice(0,7)+'-01T00:00:00Z');draw();
    today.disabled=!!(input.min&&manilaNow().date<input.min||input.max&&manilaNow().date>input.max);
    const box=trigger.closest('.dt-picker').getBoundingClientRect();
    panel.style.left=Math.max(8,Math.min(box.left,innerWidth-panel.offsetWidth-8))+'px';
    panel.style.top=Math.max(8,box.bottom+8+panel.offsetHeight<innerHeight?box.bottom+8:box.top-panel.offsetHeight-8)+'px';
    (grid.querySelector('[aria-pressed="true"]:not(:disabled)')||grid.querySelector('[aria-current="date"]:not(:disabled)')||grid.querySelector('button:not(:disabled)'))?.focus();
  });
  grid.addEventListener('keydown',e=>{
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
    if(delta===undefined||!e.target.dataset.date)return;e.preventDefault();
    const target=new Date(e.target.dataset.date+'T00:00:00Z');target.setUTCDate(target.getUTCDate()+delta);
    const value=target.toISOString().slice(0,10);if(input.min&&value<input.min||input.max&&value>input.max)return;
    shown=new Date(value.slice(0,7)+'-01T00:00:00Z');draw();grid.querySelector('[data-date="'+value+'"]')?.focus();
  });
  return panel;
}
function enhance(input) {
  // All workforce forms use the browser's native time picker.
  if (input.type === 'time') return;
  if (controls.has(input)) return;
  const type = input.type;
  const label = input.labels?.[0];
  const title = label?.textContent.trim().replace(/\s*\*$/, '') || input.name?.replaceAll('_', ' ') || type;
  const wrap = document.createElement('span'); wrap.className = `dt-picker dt-${type}`;
  const quick = button(type === 'date' ? 'Today' : 'Now', `${type === 'date' ? 'Use today for' : 'Use current Manila time for'} ${title}`, () => {
    const value = manilaNow()[type === 'date' ? 'date' : 'time'];
    if (input.min && value < input.min || input.max && value > input.max) return;
    input.value = value; sync(); changed(input);
  });
  let sync;
  if (type === 'date') {
    input.before(wrap); wrap.append(input);
    const calendar = button('', 'Open calendar for '+title, () => {});
    calendar.className = 'dt-calendar'; calendar.append(icon('date')); wrap.append(calendar, quick);wrap.append(calendarFor(input, calendar, title));
    sync = () => {
      quick.disabled = input.disabled || !!(input.min && manilaNow().date < input.min || input.max && manilaNow().date > input.max);
      calendar.disabled = input.disabled;
    };
  } else {
    defaults.set(input, input.defaultValue);
    // A fieldset-like group avoids wrapping multiple selects in a single label.
    if (label?.contains(input)) {
      const field = document.createElement('div'); field.className = label.className;
      field.append(...label.childNodes); label.replaceWith(field);
    }
    input.before(wrap); input.type = 'hidden'; input.dataset.timeSource = '';
    wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', `${title}, Manila time`);
    const selects = ['Hour', 'Minute', 'AM or PM'].map((part, index) => {
      const select = document.createElement('select'); select.id = `dt-${++sequence}`;
      select.setAttribute('aria-label', `${title}: ${part}`);
      select.append(new Option(index === 0 ? 'Hour' : index === 1 ? 'Min' : 'AM/PM', ''));
      const values = index === 0 ? Array.from({ length: 12 }, (_, i) => pad(i + 1)) : index === 1 ? Array.from({ length: 60 }, (_, i) => pad(i)) : ['AM', 'PM'];
      values.forEach(v => select.append(new Option(v, v)));
      return select;
    });
    const clear = button('Clear', `Clear ${title}`, () => { input.value = ''; sync(); changed(input); });
    const timeParts=document.createElement('span');timeParts.className='dt-time-parts';const colon=document.createElement('span');colon.textContent=':';colon.setAttribute('aria-hidden','true');timeParts.append(selects[0],colon,selects[1],selects[2]);wrap.append(icon('time'),timeParts,input);
    const shortcuts=document.createElement('span');shortcuts.className='dt-time-shortcuts';shortcuts.append(quick,clear);wrap.append(shortcuts);
    sync = () => {
      const value = to12Hour(input.value);
      selects.forEach((select, i) => {
        select.value = value ? [value.hour, value.minute, value.period][i] : '';
        select.disabled = input.disabled; select.required = input.required;
      });
      quick.disabled = input.disabled; clear.disabled = input.disabled;
      wrap.classList.toggle('dt-disabled', input.disabled);
    };
    selects.forEach(select => select.addEventListener('change', () => {
      input.value = to24Hour(...selects.map(s => s.value)); changed(input);
    }));
    // Do not re-sync partial select edits until a complete canonical time exists.
    const hint = document.createElement('span'); hint.className = 'dt-zone'; hint.textContent = 'Manila time · AM / PM'; wrap.after(hint);
  }
  controls.set(input, sync); sync();
}

export function syncDateTimePickers(root = document) {
  root.querySelectorAll('input[type="date"],input[type="time"],input[data-time-source]').forEach(input => {
    if (controls.has(input)) controls.get(input)(); else enhance(input);
  });
}

export function initDateTimePickers() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const run = () => {
    syncDateTimePickers();
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'attributes') { controls.get(record.target)?.(); continue; }
        record.addedNodes.forEach(node => {
          if (node.nodeType !== 1) return;
          if (node.matches('input[type="date"],input[type="time"]')) enhance(node);
          syncDateTimePickers(node);
        });
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'required', 'min', 'max'] });
    // Hidden inputs update their native reset default whenever value changes.
    // Restore only current fields; avoid retaining old dynamic form controls.
    document.addEventListener('reset', e => queueMicrotask(() => {
      e.target.querySelectorAll('input[data-time-source]').forEach(input => { input.value = defaults.get(input) || ''; });
      syncDateTimePickers(e.target);
    }));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true }); else run();
}
