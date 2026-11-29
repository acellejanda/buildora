// Shared keyboard navigation and table access for all workforce dashboards.
const $=id=>document.getElementById(id);
const adminDate=$('adminHeaderDate');
if(adminDate){const updateDate=()=>{adminDate.textContent=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'}).format(new Date());};updateDate();setInterval(updateDate,60000);}
const main=$('mainContent'),sidebar=$('sidebar'),menu=$('menu');
if(main){
 if(!document.querySelector('a[href="#mainContent"]')){const skip=document.createElement('a');skip.href='#mainContent';skip.className='workspace-skip';skip.textContent='Skip to main content';document.body.prepend(skip);}
 if(!main.hasAttribute('tabindex'))main.tabIndex=-1;
 if(menu&&sidebar){
  menu.setAttribute('aria-controls','sidebar');
  const mobile=matchMedia('(max-width:1023px)');
  const sync=()=>{const open=mobile.matches&&menu.getAttribute('aria-expanded')==='true';sidebar.inert=mobile.matches&&!open;main.inert=open;};
  new MutationObserver(()=>{sync();if(mobile.matches&&menu.getAttribute('aria-expanded')==='true')queueMicrotask(()=>sidebar.querySelector('button,a[href]')?.focus());}).observe(menu,{attributes:true,attributeFilter:['aria-expanded']});
  mobile.addEventListener('change',()=>{if(!mobile.matches&&menu.getAttribute('aria-expanded')==='true')$('overlay')?.click();sync();});sync();
  document.addEventListener('keydown',event=>{
   if(event.defaultPrevented||!mobile.matches||menu.getAttribute('aria-expanded')!=='true')return;
   if(event.key==='Escape'){$('overlay')?.click();menu.focus();return;}
   if(event.key!=='Tab')return;
   const links=[...sidebar.querySelectorAll('button:not(:disabled),a[href]')].filter(node=>node.getClientRects().length);
   if(!links.length)return;
   if(event.shiftKey&&document.activeElement===links[0]){event.preventDefault();links.at(-1).focus();}
   else if(!event.shiftKey&&document.activeElement===links.at(-1)){event.preventDefault();links[0].focus();}
  });
 }
 document.addEventListener('click',event=>{if(event.target.closest('[data-page]'))queueMicrotask(()=>{if(!main.inert){const title=$('pageTitle');if(title){title.tabIndex=-1;title.focus({preventScroll:true});}}});});
 const observed=new WeakSet();
 const setup=table=>{
  table.querySelectorAll('thead th').forEach(th=>th.scope='col');
  if(!table.hasAttribute('aria-label'))table.setAttribute('aria-label',($('pageTitle')?.textContent||'Workforce')+' records');
  const wrap=table.parentElement;
  if(!wrap||!wrap.matches('.overflow-x-auto,.admin-table,#table,#recent'))return;
  wrap.classList.add('table-scroll');
  const update=()=>{const overflow=wrap.scrollWidth>wrap.clientWidth+2;wrap.tabIndex=overflow?0:-1;let hint=wrap.previousElementSibling;if(hint?.dataset.scrollHint!=='true')hint=null;
   if(overflow&&!hint){hint=document.createElement('span');hint.className='table-scroll-hint';hint.dataset.scrollHint='true';hint.textContent='Scroll sideways to see all columns.';wrap.before(hint);}
   if(hint)hint.hidden=!overflow;
   if(overflow){wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Scrollable '+table.getAttribute('aria-label'));}else{wrap.removeAttribute('role');wrap.removeAttribute('aria-label');}
  };
  if(!observed.has(wrap)){observed.add(wrap);new ResizeObserver(update).observe(wrap);}update();
 };
 let queued=false;
 const scan=()=>{queued=false;main.querySelectorAll('table').forEach(setup);};
 new MutationObserver(records=>{if(!queued&&records.some(record=>[...record.addedNodes].some(node=>node.nodeType===1&&(node.matches('table')||node.querySelector?.('table'))))){queued=true;queueMicrotask(scan);}}).observe(main,{childList:true,subtree:true});scan();
}

// Confirm logout before sending the existing CSRF-protected form.
const logoutForm=document.querySelector('form[action="/logout"]');
if(logoutForm){
 const signout=logoutForm.querySelector('button');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('aria-hidden','true');
 svg.innerHTML='<path d="M9 5H5v14h4M14 8l4 4-4 4M8 12h10" stroke-linecap="round" stroke-linejoin="round"/>';
 const label=document.createElement('span');label.textContent='Sign out';signout.replaceChildren(svg,label);signout.classList.add('signout-button');signout.setAttribute('aria-haspopup','dialog');signout.setAttribute('aria-controls','signoutDialog');
 const dialog=document.createElement('dialog');dialog.id='signoutDialog';dialog.setAttribute('aria-labelledby','signoutTitle');dialog.setAttribute('aria-describedby','signoutDescription');
 dialog.innerHTML='<div class="signout-dialog-header"><h2 id="signoutTitle">Sign out of your account?</h2></div><p id="signoutDescription" class="signout-dialog-body"></p><div class="signout-dialog-actions"><button id="cancelSignout" class="button" type="button" autofocus>Stay signed in</button><button id="confirmSignout" class="button primary" type="button">Yes, sign out</button></div>';
 const account=document.getElementById('sessionWelcome')?.dataset.accountName;
 dialog.querySelector('#signoutDescription').textContent=(account?'You are signed in as '+account+'. ':'')+'Are you sure you want to sign out? You will need to sign in again to access your workspace.';
 document.body.append(dialog);
 let approved=false;
 logoutForm.addEventListener('submit',event=>{if(approved)return;event.preventDefault();if(!dialog.open)dialog.showModal();});
 dialog.querySelector('#cancelSignout').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{if(!approved)signout.focus();});
 dialog.querySelector('#confirmSignout').onclick=()=>{if(approved)return;approved=true;dialog.querySelector('#confirmSignout').disabled=true;dialog.close();signout.disabled=true;label.textContent='Signing out...';logoutForm.requestSubmit();};
}
const welcome=document.getElementById('sessionWelcome')?.textContent.trim();
if(welcome){
 const message=document.createElement('div');message.className='session-message';message.setAttribute('role','status');
 const text=document.createElement('span');text.textContent=welcome;
 const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='\u00d7';dismiss.setAttribute('aria-label','Dismiss welcome message');dismiss.onclick=()=>message.remove();
 message.append(text,dismiss);document.body.append(message);setTimeout(()=>{message.classList.add('message-dismissed');setTimeout(()=>message.remove(),250);},4000);
}
