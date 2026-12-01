import {useRef,useState,type FormEvent} from 'react';
import {preparePayoutReturn,reviewPayoutReturn,type LivePayout} from '../api/liveGatewayPayouts';
const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
export function PayoutReturnActions({hotelId,payout,enabled,onChanged}:{hotelId:string;payout:LivePayout;enabled:boolean;onChanged:()=>Promise<unknown>}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[attest,setAttest]=useState(false);
 const [form,setForm]=useState({amount:'',bankReturnDate:'',bankReference:'',statementReference:'',statementSha256:''}),[note,setNote]=useState('');
 const running=useRef(false),r=payout.returnRecord;
 function edit(k:keyof typeof form,v:string){setForm(f=>({...f,[k]:v}));}
 async function submit(e:FormEvent){e.preventDefault();if(running.current||!attest)return;running.current=true;setBusy(true);setError('');try{
 if(r?.status==='pending'){await reviewPayoutReturn(hotelId,payout.id,note.trim());}else{
 const {amount,...input}=form;const bankAmountMinor=Math.round(Number(amount)*100);
 if(!Number.isSafeInteger(bankAmountMinor)||bankAmountMinor!==payout.netMinor)throw new Error('Actual bank debit must exactly match original net.');
 await preparePayoutReturn(hotelId,payout.id,{...input,bankAmountMinor});}
 await onChanged();setOpen(false);setAttest(false);setNote('');
 }catch(e){setError(e instanceof Error?e.message:'Unable to reconcile return.');}finally{running.current=false;setBusy(false);}}
 return <div className="ga-section"><strong>Bank payout return</strong>
 {r&&<><small>{r.status==='posted'?'Reversal posted':'Awaiting independent review'} · {money(r.amountMinor)} · {r.bankReturnDate}</small><small>Bank reference: {r.bankReference} · Statement: {r.statementReference}</small>{r.journalId&&<small>Reversal journal #{r.journalId}</small>}</>}
 {!r&&payout.returnNotified&&<small>Provider reports a return. Confirm the actual bank debit before preparing evidence.</small>}
 {r?.status==='posted'?<small>Original allocations remain reserved; replacement payout requires separate reconciliation.</small>:!enabled?<small>Return posting disabled.</small>:!open?<button type="button" className="btn-inline" onClick={()=>{setOpen(true);setAttest(false);}}>{r?'Review bank return':'Prepare bank return'}</button>:<form className="pp-fields" onSubmit={submit}>
 {r?<><small>Match the retained statement and exact return amount independently.</small><label>Review note<textarea className="wizard-input" required minLength={10} maxLength={500} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label></>:<>
 <label>Actual bank debit (PHP)<input className="wizard-input" required type="number" min="0.01" step="0.01" value={form.amount} disabled={busy} onChange={e=>edit('amount',e.target.value)}/></label>
 <label>Bank return date<input className="wizard-input" type="date" required value={form.bankReturnDate} disabled={busy} onChange={e=>edit('bankReturnDate',e.target.value)}/></label>
 <label>Unique bank debit reference<input className="wizard-input" required minLength={6} maxLength={160} value={form.bankReference} disabled={busy} onChange={e=>edit('bankReference',e.target.value)}/></label>
 <label>Retained statement reference<input className="wizard-input" required minLength={6} maxLength={160} value={form.statementReference} disabled={busy} onChange={e=>edit('statementReference',e.target.value)}/></label>
 <label>Statement SHA-256<input className="wizard-input" required pattern="[a-f0-9]{64}" value={form.statementSha256} disabled={busy} onChange={e=>edit('statementSha256',e.target.value)}/></label></>}
 <label className="pp-ready"><input type="checkbox" checked={attest} disabled={busy} onChange={e=>setAttest(e.target.checked)}/>I inspected the bank evidence and confirmed the actual return debit, not just a failed transfer.</label>
 {error&&<p role="alert">{error}</p>}<div className="ga-actions"><button type="button" className="btn-inline" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button><button type="submit" className="btn-primary" disabled={busy||!attest||!!r&&note.trim().length<10}>{r?'Post exact reversal':'Prepare return review'}</button></div><small>No money is sent. Only the original bank deposit journal is reversed.</small></form>}
 </div>;
}
