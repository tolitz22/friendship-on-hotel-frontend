import { formatBillingMoney } from '../../../api/billing';
import { useConsolidatedPayment } from '../hooks/useConsolidatedPayment';
import type { ConsolidatedPaymentOptions } from '../hooks/useConsolidatedPayment';

export function ConsolidatedPaymentForm(props: ConsolidatedPaymentOptions) {
 const {currency,outstanding}=props;
 const {allowed,amount,setAmount,method,setMethod,reference,setReference,preview,setPreview,attempt,busy,error,done,minor,review,submit}=useConsolidatedPayment(props);
 if(!allowed)return null;
 return <section className="cb-room" aria-label="Take payment">
  <h3>Take payment</h3>
  {done?<p role="status">Receipt recorded: {done}. Review the refreshed bill before collecting again.</p>:<>
   <p>Outstanding: {formatBillingMoney(outstanding,currency)}</p>
   <label>Amount ({currency}) <input inputMode="decimal" value={amount} disabled={busy||!!attempt} onChange={e=>{setAmount(e.target.value);setPreview(null);}}/></label>
   <label>Method <select value={method} disabled={busy||!!attempt} onChange={e=>{if(e.target.value==='cash'||e.target.value==='bank_transfer')setMethod(e.target.value);setReference('');}}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option></select></label>
   <label>{method==='cash'?'Receipt reference (optional)':'Bank transfer reference'} <input value={reference} maxLength={120} disabled={busy||!!attempt} onChange={e=>setReference(e.target.value)}/></label>
   {!attempt&&<button type="button" className="btn-inline" disabled={busy||!minor||minor>outstanding} onClick={()=>void review()}>Review allocation</button>}
   {preview&&<>
    {!preview.meta.collectionEnabled&&<p role="alert">Consolidated collection is disabled on this property server.</p>}
    {preview.data.blockers.map(b=><p role="alert" key={b}>{b}</p>)}
    {preview.data.rooms.filter(r=>r.allocationMinor>0).map(r=><div className="cb-line" key={r.bookingId}><span>{r.reference}</span><strong>{formatBillingMoney(r.allocationMinor,currency)}</strong></div>)}
    <button className="btn-primary" type="button" disabled={busy||!preview.meta.collectionEnabled||!preview.data.canCollect||(method==='bank_transfer'&&reference.trim().length<3)} onClick={()=>void submit()}>{busy?'Processing…':attempt?'Retry same payment':'Record received payment'}</button>
   </>}
   {error&&<p role="alert">{error}</p>}
   {attempt&&<p>Keep this receipt reference: {attempt.reference}. If the response is uncertain, retry the same payment; do not collect again.</p>}
  </>}
 </section>;
}
