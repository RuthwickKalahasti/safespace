// Shared administrative presentation and conservative payment-state helpers.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function shortRef(value) {
  const s=String(value ?? '');
  return s.length>16 ? s.slice(0,8)+'…'+s.slice(-5) : s;
}
export function referenceHTML(value, label='reference') {
  const s=String(value ?? '');
  if(!s || s==='—') return '—';
  return '<details class="ref-details"><summary title="'+esc(s)+'" aria-label="Show full '+esc(label)+'">'+esc(shortRef(s))+'</summary><div class="ref-full"><code>'+esc(s)+'</code><button class="ref-copy" type="button" data-copy-ref="'+esc(s)+'">Copy</button></div></details>';
}
export function bindReferenceCopy(root, notify) {
  root.addEventListener('click', async e=>{
    const b=e.target.closest('[data-copy-ref]'); if(!b)return;
    try { await navigator.clipboard.writeText(b.dataset.copyRef); notify('Reference copied.'); }
    catch { const range=document.createRange(); range.selectNodeContents(b.previousElementSibling); const sel=window.getSelection(); sel.removeAllRanges();sel.addRange(range); notify('Full reference selected; press Ctrl+C to copy.'); }
  });
}
export function paymentState(status, hasPayment) {
  if(['confirmed','completed'].includes(status))return 'recorded-paid';
  if(status==='rescheduled')return hasPayment?'review':'not-submitted';
  if(status==='pending')return hasPayment?'review':'reconcile';
  if(hasPayment)return 'reconcile';
  return 'not-submitted';
}
export const paymentLabel = state => ({'recorded-paid':'Recorded paid','review':'Needs verification','not-submitted':'Not submitted','reconcile':'Needs reconciliation'}[state] || 'Unknown');
export function paymentStatusText(status, hasPayment, method) {
  const state=paymentState(status,hasPayment);
  return state==='review' && method==='cash'?'Cash due — verify receipt':state==='recorded-paid' && !hasPayment?'Recorded paid — payment record missing':paymentLabel(state);
}
export function paymentMethodLabel(payment) {
  return payment ? ({upi:'UPI',bank:'Bank transfer',cash:'Cash (in person)'}[payment.method] || 'Unknown method') : 'Not submitted';
}
export function sessionLabel(status) {
  return ({new:'Reserved',pending:'Reserved',confirmed:'Confirmed',completed:'Completed',rescheduled:'Rescheduled',cancelled:'Cancelled'}[status] || 'Unknown');
}
export const needsReview = (status,hasPayment) => paymentState(status,hasPayment)==='review';
export const canComplete = (status,hasPayment) => status==='confirmed' && !!hasPayment;
export const isReportablePaid = row => row.testBooking!==true && paymentState(row.status, !!row.method || !!row.pay)==='recorded-paid';
export function matchesBooking(row, query) {
  const q=String(query??'').trim().toLowerCase();
  return !q || [row.id,row.name,row.contact,row.utr,row.pay?.utr].some(v=>String(v??'').toLowerCase().includes(q));
}
