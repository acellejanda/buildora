/**
 * BUILDORA Safety UI-only fixer: custom sign-out modal and password visibility.
 * This installer patches small, known sections in the existing source.
 * It does not replace pages or alter login/API/permission/database logic.
 * Usage from the Buildora Safety project root:
 *   node apply-buildora-ui-fix.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fs.existsSync(path.join(process.cwd(), 'views/login.xian'))
  ? process.cwd()
  : path.dirname(fileURLToPath(import.meta.url));
const pathOf = f => path.join(projectRoot, f);
const paths = [
  'views/login.xian',
  'public/js/login.js',
  'public/js/safety.js',
  'views/safety/safety-officer.xian',
  'views/safety/site-supervisor.xian',
  'views/safety/worker.xian'
];

function mustReplace(text, needle, replacement, what) {
  if (typeof needle === 'string') {
    if (!text.includes(needle)) throw new Error(`Could not safely patch ${what}; expected code not found. No files changed.`);
    return text.replace(needle, replacement);
  }
  if (!needle.test(text)) throw new Error(`Could not safely patch ${what}; expected code not found. No files changed.`);
  return text.replace(needle, replacement);
}

const loginToggleCode = `// Password visibility is a UI feature; the existing sign-in API code below is unchanged.
function setupPasswordVisibility() {
  const field = document.getElementById('password');
  const button = document.getElementById('toggle-password');
  if (!field || !button) return;
  const label = document.getElementById('password-toggle-label');
  const openEye = document.getElementById('icon-eye');
  const closedEye = document.getElementById('icon-eye-off');
  const update = (visible) => {
    field.type = visible ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(visible));
    button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    button.title = visible ? 'Hide password' : 'Show password';
    if (label) label.textContent = visible ? 'Hide' : 'Show';
    openEye?.classList.toggle('hidden', visible);
    closedEye?.classList.toggle('hidden', !visible);
  };
  button.addEventListener('click', e => {
    e.preventDefault();
    update(field.type === 'password');
  });
  update(false);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupPasswordVisibility, { once: true });
} else {
  setupPasswordVisibility();
}
`;

const signoutJS = `  // UI-only replacement for the browser confirm(); the shared logout endpoint stays intact.
  function showSignoutDialog() {
    const dialog = $('#signout-dialog');
    if (!dialog || dialog.open) return;
    $('#signout-dialog-error').classList.add('hidden');
    $('#signout-dialog-error').textContent = '';
    dialog.showModal();
    $('#cancel-signout').focus();
  }
  function closeSignoutDialog() {
    const dialog = $('#signout-dialog');
    if (dialog && dialog.open && !$('#confirm-signout').disabled) dialog.close();
  }
  async function confirmSignOut() {
    const yes = $('#confirm-signout');
    const cancel = $('#cancel-signout');
    const error = $('#signout-dialog-error');
    if (yes.disabled) return;
    yes.disabled = true; cancel.disabled = true;
    error.textContent = ''; error.classList.add('hidden');
    $('#confirm-signout-label').textContent = 'Signing out…';
    try {
      await api('/api/auth/logout', { method: 'POST' });
      location.assign('/login');
    } catch (e) {
      error.textContent = e.message || 'Sign out failed. Please try again.';
      error.classList.remove('hidden');
    } finally {
      yes.disabled = false; cancel.disabled = false;
      $('#confirm-signout-label').textContent = 'Yes, sign out';
    }
  }`;

const signoutListeners = `    $('#signout').addEventListener('click',showSignoutDialog);
    $('#cancel-signout').addEventListener('click',closeSignoutDialog);
    $('#confirm-signout').addEventListener('click',confirmSignOut);
    $('#signout-dialog').addEventListener('cancel',e=>{if($('#confirm-signout').disabled)e.preventDefault();});
    $('#signout-dialog').addEventListener('click',e=>{if(e.target===$('#signout-dialog'))closeSignoutDialog();});`;

const modalHTML = `<!-- BUILDORA Safety sign-out confirmation — UI only; keeps existing logout API. -->
<dialog id="signout-dialog" aria-labelledby="signout-dialog-title" aria-describedby="signout-dialog-desc" class="m-auto w-[min(92vw,430px)] max-w-[430px] overflow-hidden rounded-2xl border border-[#dedbd2] bg-[#fbfaf8] p-0 text-[#25323d] shadow-2xl backdrop:bg-[#17242d]/75 print:hidden">
  <div class="px-6 pb-5 pt-6 sm:px-7">
    <div class="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-[#efdca8] bg-[#fff4d4] text-[#936b09]">
      <svg aria-hidden="true" class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></svg>
    </div>
    <p class="mb-1.5 text-[10px] font-extrabold uppercase tracking-[.18em] text-[#a27613]">BUILDORA SAFETY</p>
    <h2 id="signout-dialog-title" class="text-[22px] font-extrabold tracking-tight">Sign out of your account?</h2>
    <p id="signout-dialog-desc" class="mt-2 text-[13px] leading-6 text-[#65727a]">You will return to the Buildora sign-in page. Your safety records will remain saved.</p>
    <p id="signout-dialog-error" role="alert" aria-live="assertive" class="mt-3 hidden text-[12px] font-medium text-red-700"></p>
  </div>
  <div class="flex flex-col-reverse gap-2 border-t border-[#e4e1d9] bg-[#f5f3ed] px-6 py-4 sm:flex-row sm:justify-end sm:px-7">
    <button id="cancel-signout" type="button" class="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#d7d3cb] bg-white px-5 text-[13px] font-bold text-[#394750] transition hover:bg-[#eae7df] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b705]">Cancel</button>
    <button id="confirm-signout" type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#25323d] px-5 text-[13px] font-bold text-white transition hover:bg-[#364751] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2b705] disabled:cursor-wait disabled:opacity-65">
      <svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></svg>
      <span id="confirm-signout-label">Yes, sign out</span>
    </button>
  </div>
</dialog>
`;

function patchLoginHTML(html) {
  if (!html.includes('id="password-toggle-label"')) {
    html = mustReplace(html,
      /(<button\b[^>]*\bid="toggle-password"[^>]*>)([\s\S]*?)(<\/button>)/,
      (_all, start, body, end) => {
        let b = start.replace('inset-y-0', 'inset-y-1').replace('w-11', 'min-w-[87px] px-2');
        return b + body + '<span id="password-toggle-label" class="ml-1 text-[12px] font-bold">Show</span>' + end;
      }, 'login Show/Hide button');
    html = html.replace('pr-[52px]', 'pr-[106px]');
  }
  // Only cache-bust the login UI script, never the login endpoint.
  html = mustReplace(html, /src="\/js\/login\.js(?:\?[^\"]*)?"/, 'src="/js/login.js?v=20261111-password-toggle-v2"', 'login JavaScript reference');
  return html;
}

function patchLoginJS(js) {
  if (js.includes('function setupPasswordVisibility()') || js.includes('function initializePasswordVisibility()')) return js;
  return mustReplace(js,
    /^const passwordInput = document\.querySelector\('#password'\);[\s\S]*?\n(?=const form = document\.querySelector\('#login-form'\);)/,
    loginToggleCode + '\n', 'password toggle behavior');
}

function patchSafetyJS(js) {
  if (js.includes('function showSignoutDialog()')) return js;
  const oldSignout = /  async function signOut\(\) \{\s*if\(!confirm\('Sign out of Buildora Safety\?'\)\) return;\s*try \{ await api\('\/api\/auth\/logout',\{method:'POST'\}\);location\.assign\('\/login'\); \}\s*catch\(e\) \{notice\(e\.message\);\}\s*\}/;
  js = mustReplace(js, oldSignout, signoutJS, 'native sign-out prompt');
  js = mustReplace(js, "    $('#signout').addEventListener('click',signOut);", signoutListeners, 'sign-out click handler');
  return js;
}

function patchRoleHTML(html, role) {
  if (html.includes('id="signout-dialog"')) return html;
  if (!html.includes('id="signout"')) throw new Error(`Cannot safely patch ${role}: signout button not found.`);
  return mustReplace(html, /(?=<section id="print-region")/, modalHTML + '\n', `${role} modal placement`);
}

try {
  // PRE-FLIGHT: prepare all modifications in memory before touching a file.
  for (const f of paths) if (!fs.existsSync(pathOf(f))) throw new Error(`Missing ${f}; run this from the BUILDORA Safety project folder.`);
  const original = new Map(paths.map(p => [p, fs.readFileSync(pathOf(p), 'utf8')]));
  const updated = new Map(original);
  updated.set(paths[0], patchLoginHTML(original.get(paths[0])));
  updated.set(paths[1], patchLoginJS(original.get(paths[1])));
  updated.set(paths[2], patchSafetyJS(original.get(paths[2])));
  for (const p of paths.slice(3)) updated.set(p, patchRoleHTML(original.get(p), p));
  const changed = paths.filter(p => updated.get(p) !== original.get(p));
  if (!changed.length) {
    console.log('Already up to date. Nothing changed.');
    process.exit(0);
  }
  const backupDir = path.join(projectRoot, 'backup-safety-ui-' + new Date().toISOString().replace(/[:.]/g, '-'));
  for (const p of changed) {
    const backup = path.join(backupDir, p);
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    fs.copyFileSync(pathOf(p), backup);
  }
  for (const p of changed) fs.writeFileSync(pathOf(p), updated.get(p), 'utf8');
  console.log(`Updated ${changed.length} UI files:\n  ${changed.join('\n  ')}`);
  console.log(`Backup copies are in: ${backupDir}`);
  console.log('Backend, database, authentication, permissions, and Add record buttons were not modified.');
  console.log('Next: npm run build:css && npm run xian');
} catch (e) {
  console.error('PATCH STOPPED:', e.message);
  process.exitCode = 1;
}
