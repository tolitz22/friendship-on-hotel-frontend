import {useState,useRef,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Calculator,RefreshCw} from 'lucide-react';
import {getGatewayAccounting,prepareGatewayPayout,reviewGatewayPayout,type GatewayLine,type GatewayPayout} from '../api/gatewayAccounting';
import './PublicHotelProfilePanel.css';
import './OnlineBookingPaymentsPanel.css';
import './GatewayAccountingPanel.css';
const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
const names:Record<string,string>={gateway_clearing:'Gateway clearing',gateway_processing_fee_expense:'Processing fee expense',unapplied_gateway_receipts:'Unapplied gateway receipts',guest_deposit_liability:'Guest deposits',hotel_bank:'Hotel bank'};
function Lines({lines}:{lines:GatewayLine[]}){return <div className="ga-lines"><div><strong>Account</strong><strong>Debit</strong><strong>Credit</strong></div>{lines.map(l=><div key={l.accountCode}><span>{names[l.accountCode]??l.accountCode}</span><span>{l.debitMinor?money(l.debitMinor):'—'}</span><span>{l.creditMinor?money(l.creditMinor):'—'}</span></div>)}</div>;}
export function GatewayAccountingPanel({hotelId}:{hotelId:string}){
 const client=useQueryClient();const key=['gateway-accounting',hotelId];
 const q=useQuery({queryKey:key,queryFn:()=>getGatewayAccounting(hotelId),retry:false,refetchOnWindowFocus:false});
 const [selected,setSelected]=useState<string[]>([]);const [reference,setReference]=useState('');const [evidence,setEvidence]=useState('');const [net,setNet]=useState('');
 const [decision,setDecision]=useState<{p:GatewayPayout;action:'match'|'reject'}|null>(null);const [note,setNote]=useState('');const [busy,setBusy]=useState(false);const running=useRef(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const data=q.data;const available=data?.payments.filter(p=>!p.inPayout&&p.receiptLines.length&&p.netMinor!==null)??[];
 const items=available.filter(p=>selected.includes(p.holdId));const total=items.reduce((s,p)=>s+(p.netMinor??0),0);
 async function run(fn:()=>Promise<void>){if(running.current)return;running.current=true;setBusy(true);setError('');setNotice('');try{await fn();await client.invalidateQueries({queryKey:key});}catch(e){setError(e instanceof Error?e.message:'Unable to complete accounting rehearsal.');}finally{running.current=false;setBusy(false);}}
 function prepare(e:FormEvent){e.preventDefault();const amount=Math.round(Number(net)*100);if(!items.length||amount!==total||amount<=0){setError('Entered statement net must exactly match selected payments.');return;}void run(async()=>{await prepareGatewayPayout(hotelId,{holdIds:items.map(p=>p.holdId),reference:reference.trim(),evidenceReference:evidence.trim(),netMinor:amount});setSelected([]);setReference('');setEvidence('');setNet('');setNotice('Sandbox payout prepared for independent review.');});}
 return <section className="hotel-settings-profile public-profile ga-panel">
 <div className="hotel-settings-profile-heading"><div><h3><Calculator size={19}/> Gateway accounting</h3><p>Rehearse payment accounting and match synthetic payout evidence.</p></div><button className="btn-inline" type="button" disabled={busy||q.isFetching} onClick={()=>void q.refetch()}><RefreshCw size={16}/> Refresh</button></div>
 <div className="pp-status"><strong>Sandbox only — no real ledger entries</strong><p>Journal plans are previews. Verified test funds never credit a guest folio or confirm a reservation.</p></div>
 {q.isPending&&<p role="status">Loading accounting preview…</p>}{q.isError&&<p role="alert" className="auth-error">{q.error.message}</p>}{error&&<p role="alert" className="auth-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {data&&<div className="pp-form">
 <section className="ga-section"><h4>Verified payment plans</h4>{!data.payments.length&&<p>No verified test payments yet.</p>}
 {data.payments.map(p=><details key={p.holdId} className="ga-detail"><summary>{money(p.grossMinor)} · {p.paymentId??p.holdId.slice(0,8)} · {p.blocker?'Amounts need review':p.requiresRefundReview?'Refund review':'Receipt preview'}</summary><div className="ga-detail-body">
 <small>Gross {money(p.grossMinor)} · Fee {p.feeMinor===null?'Unavailable':money(p.feeMinor)} · Net {p.netMinor===null?'Unavailable':money(p.netMinor)}</small>
 {p.blocker&&<p role="status">Cannot complete plan: {p.blocker.replaceAll('_',' ')}.</p>}
 {!!p.receiptLines.length&&<><strong>Receipt journal preview</strong><Lines lines={p.receiptLines}/></>}
 {p.allocationPreview&&<><strong>Potential guest deposit reclassification</strong><Lines lines={p.allocationPreview.lines}/><small>Remaining room balance if confirmed: {money(p.allocationPreview.remainingRoomMinor)}</small></>}
 {p.requiresRefundReview&&<small>Hold no longer usable. Unapplied receipts remain a liability; no refund has been issued.</small>}
 </div></details>)}</section>
 <form className="ga-section pp-fields" onSubmit={prepare}><h4>Prepare sandbox payout</h4><small>Select eligible payments and enter the exact net from your synthetic payout evidence. Do not use actual bank details.</small>
 {!available.length&&<small>No unassigned, reconciled test payments.</small>}
 {available.map(p=><label className="pp-ready" key={p.holdId}><input type="checkbox" disabled={busy} checked={selected.includes(p.holdId)} onChange={e=>setSelected(s=>e.target.checked?[...s,p.holdId]:s.filter(id=>id!==p.holdId))}/><span><strong>{money(p.netMinor??0)} net</strong><small>{p.paymentId}</small></span></label>)}
 <strong>Selected net: {money(total)}</strong>
 <label>Test payout reference<input className="wizard-input" required minLength={6} maxLength={120} disabled={busy} value={reference} onChange={e=>setReference(e.target.value)}/></label>
 <label>Synthetic statement evidence reference<input className="wizard-input" required minLength={6} maxLength={160} disabled={busy} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
 <label>Statement net (PHP)<input className="wizard-input" type="number" required min="0.01" step="0.01" max="1000000000" disabled={busy} value={net} onChange={e=>setNet(e.target.value)}/></label>
 <button className="btn-primary" type="submit" disabled={busy||!items.length}>Prepare payout for review</button></form>
 <section className="ga-section"><h4>Payout review</h4>{!data.payouts.length&&<p>No payout batches.</p>}
 {decision&&<div className="ga-section pp-fields"><strong>{decision.action==='match'?'Match synthetic payout?':'Reject synthetic payout?'} · {decision.p.reference}</strong><label>Review note<textarea className="wizard-input" rows={2} value={note} maxLength={500} onChange={e=>setNote(e.target.value)} disabled={busy}/></label><div className="ga-actions"><button type="button" className="btn-inline" disabled={busy} onClick={()=>setDecision(null)}>Cancel</button><button type="button" className="btn-primary" disabled={busy||note.trim().length<8} onClick={()=>void run(async()=>{await reviewGatewayPayout(hotelId,decision.p.id,decision.action,note.trim());setDecision(null);setNote('');setNotice('Sandbox payout reviewed. No ledger posted.');})}>Save review</button></div></div>}
 {data.payouts.map(p=><article className="ga-section" key={p.id}><div className="obpay-head"><div><strong>{p.reference}</strong><small>{p.holdIds.length} payments · {money(p.netMinor)} net</small></div><span className="oh-status">{p.status}</span></div><small>Evidence: {p.evidenceReference} · Gross {money(p.grossMinor)} · Fee {money(p.feeMinor)}</small><Lines lines={p.lines}/>{p.reviewNote&&<small>Review: {p.reviewNote}</small>}{p.status==='pending'&&<div className="ga-actions"><button type="button" className="btn-inline" disabled={busy||!!decision} onClick={()=>{setDecision({p,action:'reject'});setNote('');}}>Reject</button><button type="button" className="btn-primary" disabled={busy||!!decision} onClick={()=>{setDecision({p,action:'match'});setNote('');}}>Review match</button></div>}</article>)}</section>
 </div>}
 </section>;
}
