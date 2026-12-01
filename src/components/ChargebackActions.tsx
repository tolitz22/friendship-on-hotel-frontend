import {useState,useRef,type FormEvent} from 'react';
import {postLostChargeback,type GatewayException} from '../api/liveGatewayExceptions';
import {DisputeRecoveryActions} from './DisputeRecoveryActions';
export function ChargebackActions({hotelId,exception,enabled,onChanged}:{hotelId:string;exception:GatewayException;enabled:boolean;onChanged:()=>Promise<unknown>}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[attest,setAttest]=useState(false),[error,setError]=useState('');
 const [form,setForm]=useState({decisionReference:'',decisionDate:'',decisionSha256:'',note:''});
 const [historical,setHistorical]=useState(false),[historicalReason,setHistoricalReason]=useState('');
 const lock=useRef(false),c=exception.chargeback;
 function edit(k:keyof typeof form,v:string){setForm(f=>({...f,[k]:v}));}
 async function submit(e:FormEvent){e.preventDefault();if(lock.current||!attest||!enabled)return;lock.current=true;setBusy(true);setError('');try{await postLostChargeback(hotelId,exception.id,{...form,...(historical?{historicalCorrectionReviewed:true,historicalReason:historicalReason.trim()}:{})});await onChanged();setOpen(false);setAttest(false);}catch(e){setError(e instanceof Error?e.message:'Unable to post chargeback.');}finally{lock.current=false;setBusy(false);}}
 if(!c)return null;
 if(c.outcome==='lost')return <div className="ga-section"><strong>Final loss recorded</strong><small>Decision {c.decisionReference} · {c.decisionDate} · Journal #{c.journalId}</small><small>Provider deduction retrieved; final outcome independently attested by staff, not verified by dispute API.</small>{c.postingDate&&<small>Posting date {c.postingDate}</small>}{c.historicalReason&&<small>Historical correction: {c.historicalReason}</small>}<DisputeRecoveryActions hotelId={hotelId} exception={exception} onChanged={onChanged}/></div>;
 if(!c.eligible)return <small>Dispute remains unresolved. Only full unused expired-hold receipts qualify for this posting.</small>;
 return <div className="ga-section">{!open?<button type="button" className="btn-inline" disabled={!enabled} onClick={()=>setOpen(true)}>Post final lost chargeback</button>:<form className="pp-fields" onSubmit={submit}>
 <strong>Review final lost dispute</strong><small>Do not use for pending or won disputes. Same-date posting is standard. Historical correction, when enabled, requires all dates in the current open accounting period. No refund is sent.</small>
 <label>Retained provider decision reference<input className="wizard-input" required minLength={6} maxLength={160} disabled={busy} value={form.decisionReference} onChange={e=>edit('decisionReference',e.target.value)}/></label>
 <label>Final decision date<input type="date" className="wizard-input" required disabled={busy} value={form.decisionDate} onChange={e=>edit('decisionDate',e.target.value)}/></label>
 <label>Decision evidence SHA-256<input className="wizard-input" required pattern="[a-f0-9]{64}" disabled={busy} value={form.decisionSha256} onChange={e=>edit('decisionSha256',e.target.value)}/></label>
 <label>Review note<textarea className="wizard-input" required minLength={10} maxLength={500} disabled={busy} value={form.note} onChange={e=>edit('note',e.target.value)}/></label>
 {c.historicalEnabled&&<><label className="pp-ready"><input type="checkbox" checked={historical} disabled={busy} onChange={e=>setHistorical(e.target.checked)}/>Historical correction — I reviewed the original event dates and open accounting period.</label>{historical&&<label>Historical correction reason<textarea className="wizard-input" required minLength={20} maxLength={500} disabled={busy} value={historicalReason} onChange={e=>setHistoricalReason(e.target.value)}/></label>}</>}
 <label className="pp-ready"><input type="checkbox" checked={attest} disabled={busy} onChange={e=>setAttest(e.target.checked)}/>I independently inspected the final provider decision, confirmed the hotel lost the dispute, and retained the evidence. No guest funds remain payable for this receipt.</label>
 {error&&<p role="alert">{error}</p>}<div className="ga-actions"><button type="button" className="btn-inline" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button><button type="submit" className="btn-primary" disabled={!enabled||busy||!attest||form.note.trim().length<10||historical&&historicalReason.trim().length<20}>Post chargeback journals</button></div></form>}</div>;
}
