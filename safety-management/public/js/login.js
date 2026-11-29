// Password visibility is UI-only; sign-in and database logic remain unchanged.
function setupPasswordVisibility() {
  const field = document.getElementById('password');
  const toggle = document.getElementById('toggle-password');
  if (!field || !toggle) return;
  const eye = document.getElementById('icon-eye');
  const eyeOff = document.getElementById('icon-eye-off');
  toggle.addEventListener('click', () => {
    const showing = field.type === 'password';
    field.type = showing ? 'text' : 'password';
    toggle.setAttribute('aria-label', showing ? 'Hide password' : 'Show password');
    toggle.setAttribute('aria-pressed', String(showing));
    toggle.title = showing ? 'Hide password' : 'Show password';
    eye?.classList.toggle('hidden', showing);
    eyeOff?.classList.toggle('hidden', !showing);
  });
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupPasswordVisibility, {once:true});
} else setupPasswordVisibility();

const form = document.querySelector('#login-form');
const err = document.querySelector('#login-error');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const btn = document.querySelector('#signin'); btn.disabled = true; err.textContent = '';
  try {
    const c = await fetch('/api/auth/csrf', { credentials:'same-origin' });
    if (!c.ok) throw new Error('Cannot initialize sign-in.');
    const { token } = await c.json();
    const r = await fetch('/api/auth/login', {
      method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':token},
      credentials:'same-origin', body:JSON.stringify({ email:form.elements.namedItem('email').value,password:form.elements.namedItem('password').value })
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.message || 'Sign-in failed.');
    location.assign(data.redirect || '/safety');
  } catch(e) {err.textContent=e.message;} finally {btn.disabled=false;}
});
