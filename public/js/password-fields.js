// Keep account creation fields separate from saved sign-in credentials.
export function guardAccountField(input){
 input.value='';input.defaultValue='';input.readOnly=true;
 input.setAttribute('data-lpignore','true');input.setAttribute('data-1p-ignore','true');
 const unlock=()=>{input.readOnly=false;};
 input.addEventListener('pointerdown',unlock,{once:true});
 input.addEventListener('keydown',event=>{if(event.key!=='Tab'&&!event.altKey)unlock();});
 input.addEventListener('paste',unlock);
}
export function addPasswordToggle(input){
 if(input.dataset.passwordControl)return;
 input.dataset.passwordControl='';
 if(!input.id)input.id='password-'+crypto.randomUUID();
 const wrap=document.createElement('span');wrap.className='password-control';input.before(wrap);wrap.append(input);
 const toggle=document.createElement('button');toggle.type='button';toggle.className='password-toggle';toggle.textContent='Show';
 toggle.setAttribute('aria-controls',input.id);toggle.setAttribute('aria-label','Show password');toggle.setAttribute('aria-pressed','false');
 toggle.onclick=()=>{const show=input.type==='password';input.type=show?'text':'password';toggle.textContent=show?'Hide':'Show';toggle.setAttribute('aria-label',show?'Hide password':'Show password');toggle.setAttribute('aria-pressed',String(show));};
 wrap.append(toggle);
}
export function clearPasswords(root){
 root.querySelectorAll('input[data-password-control],input[type="password"]').forEach(input=>{input.value='';input.defaultValue='';input.type='password';const toggle=input.parentElement.querySelector('.password-toggle');if(toggle){toggle.textContent='Show';toggle.setAttribute('aria-label','Show password');toggle.setAttribute('aria-pressed','false');}});
}
