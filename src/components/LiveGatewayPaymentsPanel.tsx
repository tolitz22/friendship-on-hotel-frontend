import {useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {CreditCard,RefreshCw,Lock} from 'lucide-react';
import {getLiveGatewayPayments,reconcileLiveGatewayPayment,type LiveGatewaySession} from '../api/liveGatewayPayments';
import './PublicHotelProfilePanel.css';
import './OnlineBookingPaymentsPanel.css';
const labels:Record<LiveGatewaySession['status'],string>={creating:'Creating',creation_unknown:'Creation uncertain',active:'Awaiting payment',expiry_pending:'Expiry pending',expired:'Expired',verified:'Receipt verified',late_payment:'Late payment — review',mismatch:'Evidence mismatch'};
const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n/100);
export function LiveGatewayPaymentsPanel({hotelId}:{hotelId:string}){
 const client=useQueryClient();const key=['live-gateway-payments',hotelId];
 const q=useQuery({queryKey:key,queryFn:()=>getLiveGatewayPayments(hotelId),retry:false,refetchInterval:30000});
 const [busy,setBusy]=useState('');const [error,setError]=useState('');const running=useRef(false);
 const data=q.data;
 async function reconcile(id:string){if(running.current)return;running.current=true;setBusy(id);setError('');try{await reconcileLiveGatewayPayment(hotelId,id);await client.invalidateQueries({queryKey:key});}catch(e){setError(e instanceof Error?e.message:'Unable to retrieve payment.');}finally{running.current=false;setBusy('');}}
 return <section className="hotel-settings-profile public-profile obpay-panel">
  <div className="hotel-settings-profile-heading"><div><h3><CreditCard size={19}/> Live merchant</h3><p>Monitor merchant readiness and independently retrieved live receipts.</p></div><button className="btn-inline" type="button" disabled={q.isFetching||!!busy} onClick={()=>void q.refetch()}><RefreshCw size={16}/> Refresh</button></div>
  <div className="pp-status"><strong><Lock size={16}/> Staged — do not enable for production</strong><p>Live checkout requires separate finance acceptance. Merchant keys are managed securely in the backend environment, never in this portal.</p></div>
  {q.isPending&&<p role="status">Loading merchant status…</p>}{q.isError&&<p role="alert" className="auth-error">{q.error.message}</p>}{error&&<p role="alert" className="auth-error">{error}</p>}
  {data&&<><div className="obpay-summary"><div><small>Merchant</small><strong style={{fontSize:14}}>{data.merchantConfigured?'Configured':'Not configured'}</strong></div><div><small>Checkout flag</small><strong style={{fontSize:14}}>{data.checkoutEnabled?'Enabled':'Disabled'}</strong></div><div><small>Retrieval flag</small><strong style={{fontSize:14}}>{data.retrievalEnabled?'Enabled':'Disabled'}</strong></div></div>
  <div className="oh-list">{data.sessions.map(s=><article className="obpay-row" key={s.holdId}><div className="obpay-head"><div><strong>{money(s.amountMinor)}</strong><small>{s.reference}</small></div><span className="oh-status">{labels[s.status]}</span></div><small>{s.holdActive?'Hold active':'Hold unavailable'} · {s.bookingConfirmed?'Booking confirmed':s.verified?'Verified receipt — not confirmed':'Not confirmed'}</small>
   {s.providerPaymentId&&<small>Payment: {s.providerPaymentId}</small>}{s.feeMinor!==null&&<small>Fee: {money(s.feeMinor)}</small>}{s.netMinor!==null&&<small>Net: {money(s.netMinor)}</small>}{s.exceptionCode&&<small>{s.exceptionCode.replaceAll('_',' ')}</small>}{s.status==='expired'&&<small>Recheck the known provider session if a payment notification was missed. This will not reopen the hold.</small>}
   {data.retrievalEnabled&&s.providerSessionId&&['active','creation_unknown','expiry_pending','expired'].includes(s.status)&&<button className="btn-inline" type="button" disabled={!!busy} onClick={()=>void reconcile(s.holdId)}><RefreshCw size={15}/>{busy===s.holdId?'Retrieving…':s.status==='expired'?'Check for late payment':'Retrieve provider status'}</button>}
   </article>)}</div>{!data.sessions.length&&<p className="oh-empty">No live payment sessions.</p>}<small className="oh-footer">Latest 100 sessions · No automatic refunds or bank payouts.</small></>}
 </section>;
}
