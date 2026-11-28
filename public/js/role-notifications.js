import { createElement as el } from '/workforce/ui.js';
const endpoint=document.body.dataset.notificationEndpoint;
const host=document.querySelector(document.body.dataset.notificationHost);
if(endpoint&&host){
 const button=(label,fn)=>{const b=el('button','role-notification-control',label);b.type='button';b.onclick=fn;return b;};
 const bell=button('',()=>{});bell.className='role-notification-bell';bell.id='roleNotificationBell';bell.setAttribute('aria-label','Notifications');bell.title='Notifications';
 bell.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';
 const badge=el('span','role-notification-count');badge.hidden=true;bell.append(badge);host.append(bell);
 const panel=el('section','role-notification-panel');panel.id='roleNotificationPanel';panel.setAttribute('popover','auto');panel.setAttribute('aria-label','Notifications');
 bell.setAttribute('popovertarget',panel.id);bell.setAttribute('aria-controls',panel.id);bell.setAttribute('aria-expanded','false');
 const heading=el('div','role-notification-heading');heading.append(el('strong','','Notifications'),button('Close',()=>panel.hidePopover()));
 const list=el('div','role-notification-list');list.setAttribute('aria-live','polite');
 const footer=el('div','role-notification-footer'),pageLabel=el('span');
 let page=1,pages=1,version=0,newest=null,timer;
 const prev=button('Previous',()=>{page--;load();}),next=button('Next',()=>{page++;load();});footer.append(prev,pageLabel,next);panel.append(heading,list,footer);document.body.append(panel);
 const alert=el('aside','role-notification-alert');alert.hidden=true;alert.setAttribute('aria-live','polite');const text=el('p');alert.append(el('strong','','New notification'),text,button('View notifications',()=>{alert.hidden=true;panel.showPopover();}),button('Dismiss',()=>{alert.hidden=true;clearTimeout(timer);}));document.body.append(alert);
 const openRecord=row=>{panel.hidePopover();alert.hidden=true;window.dispatchEvent(new CustomEvent('workforce-notification-open',{detail:row}));};
 async function load(){
  const request=++version;prev.disabled=next.disabled=true;
  try{
   const response=await fetch(endpoint+'?page='+page,{credentials:'same-origin',headers:{Accept:'application/json'}});
   if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Session expired. Reload and sign in.');
   const result=await response.json();if(!response.ok||!result.success)throw Error(result.message||'Unable to load notifications.');
   if(request!==version)return;
   pages=Math.max(1,result.pagination.totalPages);if(page>pages){page=pages;return load();}
   const latest=Number(result.newest_id||0);
   if(newest!==null&&latest>newest){text.textContent='There is a new update. Open notifications to review it.';alert.hidden=false;clearTimeout(timer);timer=setTimeout(()=>alert.hidden=true,12000);}
   newest=Math.max(newest||0,latest);
   const total=Number(result.pagination.total);badge.hidden=!total;badge.textContent=total>99?'99+':String(total);bell.setAttribute('aria-label','Notifications: '+total+' updates');
   list.replaceChildren();if(!result.data.length)list.append(el('p','','No notifications yet.'));
   result.data.forEach(row=>{const b=button(row.detail,()=>openRecord(row));b.className='role-notification-item';list.append(b);});
   pageLabel.textContent='Page '+page+' of '+pages;prev.disabled=page<=1;next.disabled=page>=pages;
  }catch(error){if(request!==version)return;list.replaceChildren(el('p','',error.message),button('Retry',load));pageLabel.textContent='';}
 }
 panel.addEventListener('toggle',event=>{const open=event.newState==='open';bell.setAttribute('aria-expanded',String(open));if(open){alert.hidden=true;page=1;load();}});
 load();setInterval(()=>{if(!document.hidden)load();},15000);
}
