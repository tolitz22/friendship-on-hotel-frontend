import {useRef,useState,type FormEvent} from 'react';
import {RecoveryDispositionActions} from './RecoveryDispositionActions';
import {prepareDisputeRecovery,reviewDisputeRecovery,type GatewayException} from '../api/liveGatewayExceptions';
const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
const fields=[['payoutId','Provider payout ID'],['adjustmentId','Provider adjustment ID'],['bankReference','Unique bank credit reference'],['statementReference','Retained bank statement reference'],['statementSha256','Statement SHA-256'],['decisionReference','Recovery decision reference'],['decisionSha256','Decision SHA-256']] as const;
export function DisputeRecoveryActions({hotelId,exception,onChanged}:{hotelId:string;exception:GatewayException;onChanged:()=>Promise<unknown>}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[attest,setAttest]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
 const [form,setForm]=useState({payoutId:'',adjustmentId:'',bankAmount:'',bankDate:'',bankReference:'',statementReference:'',statementSha256:'',decisionReference:'',decisionSha256:''});
 const lock=useRef(false),c=exception.chargeback?.recovery,r=c?.record;
 function edit(k:keyof typeof form,v:string){setForm(f=>({...f,[k]:v}));}
 async function submit(e:FormEvent){e.preventDefault();if(lock.current||!attest||!c?.enabled)return;lock.current=true;setBusy(true);setError('');try{
 if(r?.status==='pending')await reviewDisputeRecovery(hotelId,exception.id,note.trim());else{
 const {bankAmount,...input}=form;const bankAmountMinor=Math.round(Number(bankAmount)*100);
 if(!Number.isSafeInteger(bankAmountMinor)||bankAmountMinor!==exception.amountMinor)throw new Error('Actual bank credit must equal the original disputed principal.');
 await prepareDisputeRecovery(hotelId,exception.id,{...input,bankAmountMinor});}
 await onChanged();setOpen(false);setAttest(false);
 }catch(e){setError(e instanceof Error?e.message:'Unable to reconcile recovery.');}finally{lock.current=false;setBusy(false);}}
 if(!c)return null;
 return <div className="ga-section"><strong>Dispute recovery</strong>{r&&<><small>{r.status==='posted'?(r.requiresDisposition?'Recovered funds — disposition pending':'Recovered funds returned'):'Awaiting independent review'} · {money(r.amountMinor)} · {r.bankDate}</small><small>Decision {r.decisionReference} · Bank reference {r.bankReference}</small>{r.journalId&&<small>Journal #{r.journalId}</small>}</>}
 {r?.status==='posted'?<RecoveryDispositionActions hotelId={hotelId} exception={exception} onChanged={onChanged}/>:!c.enabled?<small>Recovery posting disabled.</small>:!open?<button type="button" className="btn-inline" onClick={()=>setOpen(true)}>{r?'Review recovery':'Prepare standalone recovery'}</button>:<form className="pp-fields" onSubmit={submit}>
 <small>Only a standalone payout credit for the full principal is supported. Independently confirm the actual recovery decision, adjustment linkage and bank credit. No payment is sent.</small>
 {r?<label>Independent review note<textarea className="wizard-input" required minLength={20} maxLength={500} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>:<>
 <label>Actual bank credit (PHP)<input type="number" min="0.01" step="0.01" required className="wizard-input" value={form.bankAmount} disabled={busy} onChange={e=>edit('bankAmount',e.target.value)}/></label>
 <label>Bank credit date<input type="date" required className="wizard-input" value={form.bankDate} disabled={busy} onChange={e=>edit('bankDate',e.target.value)}/></label>
 {fields.map(([k,label])=><label key={k}>{label}<input className="wizard-input" required maxLength={k.endsWith('Sha256')?64:160} pattern={k.endsWith('Sha256')?'[a-f0-9]{64}':k==='payoutId'?'po_[A-Za-z0-9]+':k==='adjustmentId'?'adj_[A-Za-z0-9]+':undefined} value={form[k]} disabled={busy} onChange={e=>edit(k,e.target.value)}/></label>)}</>}
 <label className="pp-ready"><input type="checkbox" checked={attest} disabled={busy} onChange={e=>setAttest(e.target.checked)}/>I independently checked the provider recovery decision, adjustment and retained bank statement, and verified their linkage to this dispute.</label>
 {error&&<p role="alert">{error}</p>}<div className="ga-actions"><button type="button" className="btn-inline" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button><button type="submit" className="btn-primary" disabled={busy||!attest||!!r&&note.trim().length<20}>{r?'Post bank recovery':'Prepare review'}</button></div></form>}</div>;
}
