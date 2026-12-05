import {cashierShiftsEnabled} from '../../../lib/cashierFeature';
import {useState} from 'react';
import {useHotelAuth} from '../../../components/AuthProvider';
import {useQueryClient} from '@tanstack/react-query';
import {formatBillingMoney,parseBillingAmount} from '../../../api/billing';
import {currentCollectionShift,previewPayment,recordCollection} from '../../../api/consolidatedPayment';
import type {CollectionInput,PaymentPreview} from '../../../api/consolidatedPayment';

export function ConsolidatedPaymentForm({hotelId,bookingId,currency,outstanding,onRecorded,onBusy}:{hotelId:string;bookingId:string;currency:string;outstanding:number;onRecorded:()=>void;onBusy:(busy:boolean)=>void}){
 const client=useQueryClient();
 const {user}=useHotelAuth();
 const allowed=!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.permissions?.includes('finance.collect')===true));
 const [amount,setAmount]=useState((outstanding/100).toFixed(2));
 const [method,setMethod]=useState<'cash'|'bank_transfer'>('cash');
 const [reference,setReference]=useState('');
 const [preview,setPreview]=useState<PaymentPreview|null>(null);
 const [attempt,setAttempt]=useState<CollectionInput|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [done,setDone]=useState<string|null>(null);
 const minor=parseBillingAmount(amount);
 const lock=(value:boolean)=>{setBusy(value);onBusy(value);};
 async function review(){
  if(!allowed||!minor||minor>outstanding||busy||attempt)return;
  lock(true);setError('');setPreview(null);
  try{setPreview(await previewPayment(hotelId,bookingId,minor,currency));}
  catch(e){setError(e instanceof Error?e.message:'Unable to preview payment.');}
  finally{lock(false);}
 }
 async function submit(){
  if(!allowed||busy||!preview?.data.canCollect||!preview.data.previewFingerprint||!preview.meta.collectionEnabled||done)return;
  lock(true);setError('');
  try{
   let input=attempt;
   if(!input){
    const shift=method==='cash'&&cashierShiftsEnabled?await currentCollectionShift(hotelId):null;
    if(method==='cash'&&!shift&&!preview.meta.shiftlessCashEnabled)throw new Error('Open your cashier shift before collecting cash.');
    if(shift&&shift.currency!==currency)throw new Error('Cashier shift currency differs from this bill.');
    input={requestKey:crypto.randomUUID(),method,reference:reference.trim()||'CASH-'+crypto.randomUUID(),amountMinor:preview.data.amountMinor,currency,previewFingerprint:preview.data.previewFingerprint,...(shift?{shiftId:Number(shift.id)}:{})};
    if(method==='bank_transfer'&&reference.trim().length<3)throw new Error('Enter the actual bank transfer reference.');
    setAttempt(input);
   }
   const result=await recordCollection(hotelId,bookingId,input,preview);
   setDone(result.reference);
   await Promise.all([client.invalidateQueries({queryKey:['live','billing-folios',hotelId]}),client.invalidateQueries({queryKey:['live','consolidated-bill',hotelId]}),client.invalidateQueries({queryKey:['live','reservation-history',hotelId]})]);
   onRecorded();
  }catch(e){setError(e instanceof Error?e.message:'Payment response unavailable.');}
  finally{lock(false);}
 }
 if(!allowed)return null;
 return <section className="cb-room" aria-label="Take payment">
  <h3>Take payment</h3>
  {done?<p role="status">Receipt recorded: {done}. Review the refreshed bill before collecting again.</p>:<>
   <p>Outstanding: {formatBillingMoney(outstanding,currency)}</p>
   <label>Amount ({currency}) <input inputMode="decimal" value={amount} disabled={busy||!!attempt} onChange={e=>{setAmount(e.target.value);setPreview(null);}}/></label>
   <label>Method <select value={method} disabled={busy||!!attempt} onChange={e=>{setMethod(e.target.value as 'cash'|'bank_transfer');setReference('');}}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option></select></label>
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
