import {useState,useRef} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Radio,RefreshCw} from 'lucide-react';
import {getGatewayEvents,retryGatewayEvent,type GatewayEvent} from '../api/liveGatewayEvents';
import './GatewayAccountingPanel.css';
import './OnlineBookingPaymentsPanel.css';
const labels:Record<GatewayEvent['status'],string>={queued:'Queued',processing:'Processing',retry:'Retry scheduled',processed:'Evidence checked',needs_review:'Needs review'};
export function LiveGatewayEventsPanel({hotelId}:{hotelId:string}){
 const client=useQueryClient(),key=['gateway-events',hotelId];
 const q=useQuery({queryKey:key,queryFn:()=>getGatewayEvents(hotelId),retry:false,refetchInterval:30000});
 const [filter,setFilter]=useState<'all'|'attention'>('all'),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const running=useRef(false);
 async function retry(id:string){if(running.current)return;running.current=true;setBusy(id);setError('');setNotice('');try{await retryGatewayEvent(hotelId,id);setNotice('Event queued for the next worker run.');await client.invalidateQueries({queryKey:key});}catch(e){setError(e instanceof Error?e.message:'Unable to queue event.');}finally{running.current=false;setBusy('');}}
 const d=q.data,rows=d?.events??[],attention=rows.filter(e=>e.status==='needs_review'||e.status==='retry');
 return <section className="hotel-settings-profile public-profile ga-panel">
 <div className="hotel-settings-profile-heading"><div><h3><Radio size={19}/> Webhook events</h3><p>Authenticated live notifications and reconciliation attempts.</p></div><button className="btn-inline" type="button" disabled={q.isFetching||!!busy} onClick={()=>void q.refetch()}><RefreshCw size={16}/> Refresh</button></div>
 <div className="pp-status"><strong>Notifications are not financial settlement</strong><p>Only independently retrieved evidence can verify receipts or import deductions. No event posts a financial journal or sends money.</p></div>
 {q.isPending&&<p role="status">Loading events…</p>}{q.isError&&<p role="alert">{q.error.message}</p>}{error&&<p role="alert" className="auth-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {d&&<div className="pp-form"><div className="obpay-summary"><div><small>Webhook intake</small><strong style={{fontSize:14}}>{d.intakeEnabled?'Enabled':'Disabled'}</strong></div><div><small>Worker</small><strong style={{fontSize:14}}>{d.workerEnabled?'Enabled':'Disabled'}</strong></div><div><small>Recent attention</small><strong>{attention.length}</strong></div></div>
 <div className="ga-actions"><button type="button" className="btn-inline" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>All events</button><button type="button" className="btn-inline" aria-pressed={filter==='attention'} onClick={()=>setFilter('attention')}>Needs attention ({attention.length})</button></div>
 <section className="ga-section"><h4>Recent deliveries</h4>{(filter==='all'?rows:attention).length===0&&<p>No matching events.</p>}{(filter==='all'?rows:attention).map(e=><article className="obpay-row" key={e.id}><div className="obpay-head"><div><strong>{e.eventType}</strong><small>{e.resourceId}</small></div><span className="oh-status">{labels[e.status]}</span></div><small>Received {e.receivedAt} · Attempts {e.attempts}/8</small>{e.paymentId&&<small>Payment: {e.paymentId}</small>}{e.payoutId&&<small>Payout: {e.payoutId}</small>}{e.outcome&&<small>{e.outcome.replaceAll('_',' ')}</small>}{d.workerEnabled&&(e.status==='needs_review'||e.status==='retry')&&<button className="btn-inline" type="button" disabled={!!busy} onClick={()=>void retry(e.id)}>{busy===e.id?'Queuing…':'Retry evidence check'}</button>}</article>)}</section><small>Latest 100 deliveries. A checked event may still require financial review in Payment exceptions.</small></div>}
 </section>;
}
