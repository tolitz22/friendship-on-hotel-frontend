import {useEffect,useId,useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {ArrowRight,X} from 'lucide-react';
import {requestJson} from '../../../api/http';
import {z} from 'zod';
import type {LiveRecord} from '../../../api/liveReservations';
import {hotelPath,readSession} from '../../../api/session';
import {addDays} from '../calendarDate';
import {useHotelAuth} from '../../../components/AuthProvider';
import {dateLabel} from '../../../shared/utils/format';

const amount=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const taxChargeSchema=z.object({
 activationStatus:z.literal('active'),writesEnabled:z.literal(true),requiresReview:z.literal(true),
 reviewToken:z.string().regex(/^[a-f0-9]{64}$/),
 plan:z.object({currency:z.string(),originalRoomSubtotalMinor:amount,netMinor:amount,vatMinor:amount,grossMinor:amount,
 roomNightCharges:z.array(z.object({date:z.iso.date(),enteredMinor:amount,baseMinor:amount,taxMinor:amount,amountMinor:amount}))}),
});
type ExtensionQuote = {
 checkOut:string;nights:number;nightlyMinor:number;subtotalMinor:number;currency:string;saved:boolean;
 taxChargePlan?:z.infer<typeof taxChargeSchema>;
 isComplimentary?:boolean;waivedRoomValueMinor?:number;
 quoteToken?:string;nightlyRates?:{date:string;amountMinor:number;source:string;ruleId:string|null}[];
};

export function validateExtensionTaxQuote(quote:ExtensionQuote,departure:string){
 if(quote.taxChargePlan===undefined)return;
 const tax=taxChargeSchema.parse(quote.taxChargePlan);
 const p=tax.plan;
 const sum=(key:'enteredMinor'|'baseMinor'|'taxMinor'|'amountMinor')=>p.roomNightCharges.reduce((total,n)=>total+n[key],0);
 if(p.currency!==quote.currency||p.grossMinor!==quote.subtotalMinor||p.netMinor+p.vatMinor!==p.grossMinor||
 p.roomNightCharges.length!==quote.nights||p.roomNightCharges.some((n,i)=>n.date!==addDays(departure,i)||
 n.amountMinor!==n.baseMinor+n.taxMinor||n.enteredMinor!==(quote.nightlyRates?quote.nightlyRates[i]?.amountMinor:quote.nightlyMinor))||
 sum('enteredMinor')!==p.originalRoomSubtotalMinor||sum('baseMinor')!==p.netMinor||sum('taxMinor')!==p.vatMinor||sum('amountMinor')!==p.grossMinor)
 throw new Error('The extension tax totals could not be verified. Review again.');
}

export function validateComplimentaryExtensionQuote(quote:ExtensionQuote,complimentary:boolean){
 if(complimentary!== (quote.isComplimentary===true))throw new Error('The extension pricing classification changed. Reload the booking.');
 if(complimentary&&(quote.nightlyMinor!==0||quote.subtotalMinor!==0||quote.taxChargePlan!==undefined||!quote.quoteToken||!/^[a-f0-9]{64}$/.test(quote.quoteToken)||!amount.safeParse(quote.waivedRoomValueMinor).success))throw new Error('The complimentary extension waiver could not be verified.');
}

export function StayExtensionModal({hotelId,record,today,openOnEntry=false,disabled=false,hideTrigger=false,onDismiss,onSaved}:{
 hotelId:string;record:Pick<LiveRecord,'id'|'reference'|'checkOut'|'isComplimentary'>;today:string;
 openOnEntry?:boolean;disabled?:boolean;hideTrigger?:boolean;onDismiss?:()=>void;onSaved:()=>void|Promise<void>;
}){
 const client=useQueryClient();
 const {user}=useHotelAuth();
 const comp=record.isComplimentary===true;
 const canAuthorize=!comp||!!user?.hotels.some(h=>h.id===hotelId&&h.role==='admin');
 const titleId=useId();
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const minimum=addDays(record.checkOut>today?record.checkOut:today,1);
 const [authorized,setAuthorized]=useState(false);
 const [date,setDate]=useState(minimum);
 const [quote,setQuote]=useState<ExtensionQuote|null>(null);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const requestInProgress=useRef(false);
 const quoteDeparture=useRef('');
 useEffect(()=>{
  if(openOnEntry&&canAuthorize&&!dialog.current?.open)dialog.current?.showModal();
 },[openOnEntry,canAuthorize]);

 function open(){
  if(!canAuthorize)return;
  setAuthorized(false);setDate(minimum);setQuote(null);setError('');setMessage('');
  dialog.current?.showModal();
 }

 async function submit(save:boolean){
  if(!canAuthorize||requestInProgress.current||date<minimum||readSession().hotelId!==hotelId)return;
  if(save&&(!quote||quoteDeparture.current!==record.checkOut||(comp&&!authorized)))return;
  requestInProgress.current=true;setBusy(true);setError('');setMessage('');
  try{
   const result=await requestJson<{data:ExtensionQuote}>(hotelPath('/bookings/'+record.id+'/extend-stay'),{
    method:'POST',body:{
     expectedCheckOut:record.checkOut,checkOut:date,
     ...(save?(quote!.quoteToken?{expectedQuoteToken:quote!.quoteToken}:{expectedNightlyMinor:quote!.nightlyMinor}):{}),
     ...(save&&quote?.taxChargePlan?{taxReviewToken:quote.taxChargePlan.reviewToken}:{}),
    },
   });
   if(readSession().hotelId!==hotelId)return;
   validateComplimentaryExtensionQuote(result.data,comp);
   if(result.data.checkOut!==date)throw new Error('The extension dates changed. Reconcile the booking before retrying.');
   if(result.data.saved){
    setQuote(null);setMessage('Stay extended. New departure: '+dateLabel(result.data.checkOut)+(comp?'. Additional accommodation charges: zero.':'. The added nights are on the guest bill.'));
    // Extension changes stay dates, nightly charges and the financial statement.
    // Clear every billing view before it can show a stale quote.
    await Promise.all([
     client.invalidateQueries({queryKey:['live','billing-folios',hotelId]}),
     client.invalidateQueries({queryKey:['live','settlement-statement',hotelId,record.id]}),
     client.invalidateQueries({queryKey:['live','folio-ledger',hotelId]}),
    ]).catch(()=>{});
    await Promise.resolve(onSaved()).catch(()=>{});
    if(readSession().hotelId===hotelId){
     await Promise.all([
      client.refetchQueries({queryKey:['live','billing-folios',hotelId],type:'active'}),
      client.refetchQueries({queryKey:['live','settlement-statement',hotelId,record.id],type:'active'}),
     ]).catch(()=>{});
    }
   }else{
    if(result.data.checkOut!==date)throw new Error('The extension dates changed. Review again.');
    validateExtensionTaxQuote(result.data,record.checkOut);
    quoteDeparture.current=record.checkOut;setAuthorized(false);setQuote(result.data);
   }
  }catch(cause){
   setQuote(null);setError(cause instanceof Error?cause.message:'Could not extend this stay.');
  }finally{requestInProgress.current=false;setBusy(false);}
 }
 const canConfirm=!!quote&&quoteDeparture.current===record.checkOut;
 const currency=new Intl.NumberFormat('en-PH',{style:'currency',currency:quote?.currency??'PHP'});
 return <>
  {!hideTrigger&&<button ref={trigger} type="button" className="btn-inline" aria-haspopup="dialog" disabled={disabled||!canAuthorize} title={!canAuthorize?'Administrator authorization required for complimentary extensions':undefined}
   onClick={open}>Extend stay <ArrowRight size={15}/></button>}
  <dialog ref={dialog} className="billing-action-modal" aria-labelledby={titleId}
   style={{position:'fixed',inset:0,margin:'auto',width:'min(480px, calc(100% - 32px))',maxHeight:'calc(100dvh - 32px)',overflowY:'auto',color:'var(--text)'}}
   onCancel={event=>{
    // Keep Escape within this dialog, including while the guest bill is refreshing.
    event.stopPropagation();
    if(requestInProgress.current)event.preventDefault();
   }}
   onClose={()=>{trigger.current?.focus();onDismiss?.();}}>
   <header className="billing-action-modal-header">
    <div><h3 id={titleId}>Extend stay</h3>
     <p>{comp?'Complimentary · ':''}{record.reference} · Current departure {dateLabel(record.checkOut)}</p></div>
    <button type="button" className="billing-modal-dismiss" aria-label="Close extend stay"
     disabled={busy} onClick={()=>dialog.current?.close()}><X size={20}/></button>
   </header>
  {message?<div><p role="status" className="stay-feedback-success">{message}</p>
   {busy?<p role="status">Refreshing the guest bill and stay details…</p>:
    <button type="button" className="btn-primary" onClick={()=>dialog.current?.close()}>Done</button>}</div>:
  <form className="billing-payment-fields" onSubmit={event=>{event.preventDefault();void submit(canConfirm);}}>
   <label className="night-audit-date">New departure date
    <input className="wizard-input" type="date" required min={minimum} value={date} disabled={busy}
     onChange={event=>{setDate(event.target.value);setAuthorized(false);setQuote(null);setError('');setMessage('');}}/>
   </label>
   {canConfirm&&<section aria-label="Extension price review"><h4>Added nights · {quote.nights}</h4>
    {quote.taxChargePlan?<p className="desk-muted">Entered rates are shown below; the reviewed total includes applicable tax.</p>:null}
    {comp?<><div className="rb-summary-row"><span>Original value of added nights</span><strong>{currency.format((quote.waivedRoomValueMinor??0)/100)}</strong></div><div className="rb-summary-row"><span>Complimentary waiver</span><strong>−{currency.format((quote.waivedRoomValueMinor??0)/100)}</strong></div></>:quote.nightlyRates?quote.nightlyRates.map(night=><div className="rb-summary-row" key={night.date}><span>{dateLabel(night.date)} · {night.source.replaceAll('_',' ')}</span><strong>{currency.format(night.amountMinor/100)}</strong></div>):<p>{quote.nights} × {currency.format(quote.nightlyMinor/100)}</p>}
    {quote.taxChargePlan&&<><div className="rb-summary-row"><span>Net room revenue</span><strong>{currency.format(quote.taxChargePlan.plan.netMinor/100)}</strong></div>
    <div className="rb-summary-row"><span>VAT</span><strong>{currency.format(quote.taxChargePlan.plan.vatMinor/100)}</strong></div></>}
    <div className="rb-summary-row"><span>{quote.taxChargePlan?'Additional charges including tax':'Additional room charges'}</span><strong>{currency.format(quote.subtotalMinor/100)}</strong></div><p className="desk-muted">{comp?'No additional accommodation charges will be recorded. Existing payments remain unchanged.':'Original room charges and recorded payments remain unchanged. Added room charges are saved only after confirmation.'}</p>{comp&&<label className="stay-confirm-check"><input type="checkbox" checked={authorized} disabled={busy} onChange={e=>setAuthorized(e.target.checked)}/> I authorize the complimentary waiver for these additional nights.</label>}</section>}
   <button type="submit" className="btn-primary" disabled={!canAuthorize||busy||date<minimum||(canConfirm&&comp&&!authorized)}>
    {busy?'Working…':canConfirm?'Confirm extension':'Check availability and rate'}
   </button>
   {error&&<p role="alert" className="stay-feedback-error">{error}</p>}
  </form>}
  </dialog>
 </>;
}
