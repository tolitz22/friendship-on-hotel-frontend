import {useState,useRef} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {CreditCard,RefreshCw,AlertCircle} from 'lucide-react';
import {getOnlineBookingPayments,reconcileOnlineBookingPayment,type OnlineBookingPayment} from '../api/onlineBookingPayments';
import {LiveRefundRequestsPanel} from './LiveRefundRequestsPanel';
import {LiveGatewayEventsPanel} from './LiveGatewayEventsPanel';
import {LiveGatewayExceptionsPanel} from './LiveGatewayExceptionsPanel';
import {LiveGatewayPayoutPanel} from './LiveGatewayPayoutPanel';
import {LiveGatewayPaymentsPanel} from './LiveGatewayPaymentsPanel';
import {GatewayAccountingPanel} from './GatewayAccountingPanel';
import './PublicHotelProfilePanel.css';
import './OnlineBookingHoldsPanel.css';
import './OnlineBookingPaymentsPanel.css';
const labels:Record<OnlineBookingPayment['status'],string>={creating:'Creating',creation_unknown:'Creation uncertain',active:'Awaiting test payment',expiry_pending:'Expiry pending',expired:'Expired',test_paid:'Test payment verified',late_test_payment:'Late test payment',mismatch:'Mismatch — review'};
const requiresReview=(p:OnlineBookingPayment)=>['creation_unknown','expiry_pending','late_test_payment','mismatch'].includes(p.status);
const canReconcile=(p:OnlineBookingPayment)=>!!p.providerSessionId&&['active','creation_unknown','expiry_pending'].includes(p.status);
export function OnlineBookingPaymentsPanel({hotelId}:{hotelId:string}){
 const [tab,setTab]=useState<'sessions'|'accounting'|'live'|'payouts'|'exceptions'|'events'|'refunds'>('sessions');
 return <><nav className="hs-tabs" aria-label="Payment sections"><button type="button" aria-pressed={tab==='sessions'} onClick={()=>setTab('sessions')}>Checkout sessions</button><button type="button" aria-pressed={tab==='accounting'} onClick={()=>setTab('accounting')}>Gateway accounting</button><button type="button" aria-pressed={tab==='live'} onClick={()=>setTab('live')}>Live merchant</button><button type="button" aria-pressed={tab==='payouts'} onClick={()=>setTab('payouts')}>Live payouts</button><button type="button" aria-pressed={tab==='exceptions'} onClick={()=>setTab('exceptions')}>Payment exceptions</button><button type="button" aria-pressed={tab==='events'} onClick={()=>setTab('events')}>Webhook events</button><button type="button" aria-pressed={tab==='refunds'} onClick={()=>setTab('refunds')}>Refund requests</button></nav>{tab==='sessions'?<Sessions hotelId={hotelId}/>:tab==='accounting'?<GatewayAccountingPanel hotelId={hotelId}/>:tab==='live'?<LiveGatewayPaymentsPanel hotelId={hotelId}/>:tab==='payouts'?<LiveGatewayPayoutPanel hotelId={hotelId}/>:tab==='exceptions'?<LiveGatewayExceptionsPanel hotelId={hotelId}/>:tab==='events'?<LiveGatewayEventsPanel hotelId={hotelId}/>:<LiveRefundRequestsPanel hotelId={hotelId}/>}</>;
}
function Sessions({hotelId}:{hotelId:string}){
 const client=useQueryClient();const key=['online-booking-payments',hotelId];
 const q=useQuery({queryKey:key,queryFn:()=>getOnlineBookingPayments(hotelId),retry:false,refetchInterval:30000});
 const [filter,setFilter]=useState<'all'|'review'>('all');const [busy,setBusy]=useState('');const running=useRef(false);const [error,setError]=useState('');
 const rows=q.data??[];const review=rows.filter(requiresReview);const shown=filter==='review'?review:rows;
 const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
 async function reconcile(id:string){if(running.current)return;running.current=true;setBusy(id);setError('');try{await reconcileOnlineBookingPayment(hotelId,id);await client.invalidateQueries({queryKey:key});}catch(e){setError(e instanceof Error?e.message:'Unable to reconcile.');await q.refetch();}finally{running.current=false;setBusy('');}}
 return <section className="hotel-settings-profile public-profile obpay-panel">
 <div className="hotel-settings-profile-heading"><div><h3><CreditCard size={19}/> Online payments</h3><p>PayMongo sandbox checkout and reconciliation.</p></div><button type="button" className="btn-inline" disabled={q.isFetching||!!busy} onClick={()=>void q.refetch()}><RefreshCw size={16}/> Refresh</button></div>
 <div className="pp-status"><strong><AlertCircle size={16}/> Test mode only</strong><p>Verified test payments do not confirm bookings, credit folios, or change cashier balances. Live payments are not enabled.</p></div>
 <div className="obpay-summary"><div><small>Recent sessions</small><strong>{rows.length}</strong></div><div><small>Verified test payments</small><strong>{rows.filter(p=>p.gatewayVerified).length}</strong></div><div><small>Needs review</small><strong>{review.length}</strong></div></div>
 <div className="hs-tabs" aria-label="Payment filters"><button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>All sessions</button><button type="button" aria-pressed={filter==='review'} onClick={()=>setFilter('review')}>Needs review</button></div>
 {q.isPending&&<p role="status">Loading online payments…</p>}{q.isError&&<p role="alert" className="auth-error">{q.error.message}</p>}{error&&<p role="alert" className="auth-error">{error}</p>}
 {q.isSuccess&&!shown.length&&<p className="oh-empty">{filter==='all'?'No sandbox payment sessions yet.':'No recent sessions requiring review.'}</p>}
 <div className="oh-list">{shown.map(p=><article className="obpay-row" key={p.holdId}>
 <div className="obpay-head"><div><strong>{money(p.amountMinor)}</strong><small>Hold {p.holdId.slice(0,8)}</small></div><span className="oh-status">{labels[p.status]}</span></div>
 <small>{p.holdActive?'Inventory hold active':'Inventory hold unavailable'} · Test payment</small>
 {p.providerSessionId&&<small>Session: {p.providerSessionId}</small>}{p.providerPaymentId&&<small>Payment: {p.providerPaymentId}</small>}
 {p.feeMinor!==null&&<small>Provider fee: {money(p.feeMinor)}</small>}{p.netMinor!==null&&<small>Provider net: {money(p.netMinor)}</small>}
 {p.exceptionCode&&<small className="obpay-exception">{p.exceptionCode.replaceAll('_',' ')}</small>}
 {canReconcile(p)&&<button type="button" className="btn-inline" disabled={!!busy} onClick={()=>void reconcile(p.holdId)}><RefreshCw size={15}/>{busy===p.holdId?'Checking…':'Reconcile with PayMongo'}</button>}
 {p.status==='creation_unknown'&&!p.providerSessionId&&<small>Check the provider dashboard; do not create a replacement payment blindly.</small>}
 </article>)}</div>
 <small className="oh-footer">Latest 100 sessions · Refreshes every 30 seconds. No automatic refunds or accounting entries.</small>
 </section>;
}
