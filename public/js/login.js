const passwordInput = document.getElementById("password");
const togglePassword = document.getElementById("togglePassword");
const loginForm = document.getElementById("loginForm");
const loginSubmit = document.getElementById("loginSubmit");
const submitText = document.getElementById("loginSubmitText");
const spinner = document.getElementById("loginSpinner");
const arrow = document.getElementById("loginArrow");
const status = document.getElementById("loginStatus");
const capsHint = document.getElementById("capsLockHint");

togglePassword.addEventListener("click", () => {
  const visible = passwordInput.type === "password";
  passwordInput.type = visible ? "text" : "password";
  togglePassword.textContent = visible ? "Hide" : "Show";
  togglePassword.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  togglePassword.setAttribute("aria-pressed", String(visible));
});

for (const eventName of ["keydown", "keyup"]) {
  passwordInput.addEventListener(eventName, event => {
    capsHint.hidden = !event.getModifierState?.("CapsLock");
  });
}
passwordInput.addEventListener("blur", () => { capsHint.hidden = true; });

loginForm.addEventListener("submit", event => {
  if (loginSubmit.disabled) {
    event.preventDefault();
    return;
  }
  loginSubmit.disabled = true;
  loginForm.setAttribute("aria-busy", "true");
  submitText.textContent = "Signing in�";
  status.textContent = "Signing in. Please wait.";
  spinner.hidden = false;
  arrow.hidden = true;
});

// Restore the form when the browser returns from another page or its back/forward cache.
window.addEventListener("pageshow", () => {
  loginSubmit.disabled = false;
  loginForm.removeAttribute("aria-busy");
  submitText.textContent = "Sign in";
  status.textContent = "";
  spinner.hidden = true;
  arrow.hidden = false;
});

document.querySelector("[data-login-error]")?.focus();

document.querySelector('[data-login-success]')?.focus();

const signedOutMessage=document.querySelector('[data-login-success]');
if(signedOutMessage)setTimeout(()=>{
 if(document.activeElement===signedOutMessage)document.getElementById('email')?.focus({preventScroll:true});
 signedOutMessage.classList.add('message-dismissed');
 setTimeout(()=>signedOutMessage.remove(),250);
},4000);
