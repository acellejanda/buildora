import { initDateTimePickers } from '/js/date-time.js';
initDateTimePickers();

// Shared browser-only DOM helper used by all three Workforce dashboards.
export function createElement(tag, classes = '', text) {
  const element = document.createElement(tag);
  element.className = classes;
  if (text !== undefined) element.textContent = text;
  return element;
}

// App confirmation dialogs stay centered and support keyboard cancellation.
export function confirmAction(message, {title='Confirm action',confirmText='Confirm'}={}) {
 return new Promise(resolve=>{
  const previous=document.activeElement;
  const dialog=createElement('dialog','app-confirm-dialog');
  const heading=createElement('div','app-confirm-heading');
  const titleElement=createElement('h2','',title);titleElement.id='appConfirmTitle';heading.append(titleElement);
  const description=createElement('p','app-confirm-description',message);description.id='appConfirmDescription';
  dialog.setAttribute('aria-labelledby',titleElement.id);dialog.setAttribute('aria-describedby',description.id);
  const actions=createElement('div','app-confirm-actions');
  const cancel=createElement('button','button','Cancel');cancel.type='button';cancel.autofocus=true;cancel.onclick=()=>dialog.close('cancel');
  const confirm=createElement('button','button primary',confirmText);confirm.type='button';confirm.onclick=()=>dialog.close('confirm');
  actions.append(cancel,confirm);dialog.append(heading,description,actions);document.body.append(dialog);
  dialog.addEventListener('close',()=>{
   const accepted=dialog.returnValue==='confirm';dialog.remove();resolve(accepted);
   requestAnimationFrame(()=>{if(previous?.isConnected&&!previous.disabled)previous.focus({preventScroll:true});else document.getElementById('pageTitle')?.focus({preventScroll:true});});
  },{once:true});
  dialog.showModal();
 });
}
