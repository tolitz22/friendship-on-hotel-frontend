import {useEffect,useState,useRef} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link} from '@tanstack/react-router';
import {Search,SlidersHorizontal,Plus,RefreshCw,ArrowDown,ArrowUp,X,ChevronLeft,ChevronRight} from 'lucide-react';
import {z} from 'zod';
import {getJson} from '../api/http';
import {hotelPath} from '../api/session';
import {useHotelAuth} from '../components/AuthProvider';
import {QueryFeedback} from '../components/QueryFeedback';
import {formatBillingMoney,useBillingFolios} from '../api/billing';
import {useSettlementStatement} from '../components/SettlementPanel';
import {RecordGuestPayment} from '../components/RecordGuestPayment';
import {ExpensePayoutModal} from '../components/ExpensePayoutModal';
import './Transactions.css';

const schema=z.object({data:z.array(z.object({
 id:z.string(),source:z.enum(['payment','expense','refund']),sourceId:z.string(),occurredAt:z.string(),account:z.string(),
 bookingId:z.string().nullable(),bookingReference:z.string().nullable(),createdBy:z.string().nullable(),
 description:z.string().nullable(),amountMinor:z.number().int().nonnegative(),direction:z.enum(['in','out']),status:z.string(),
})),meta:z.object({hotelId:z.string(),currency:z.literal('PHP'),timezone:z.string(),page:z.number().int(),totalPages:z.number().int(),total:z.number().int()}),
 summary:z.object({incomingMinor:z.number().int(),outgoingMinor:z.number().int(),netMinor:z.number().int(),pendingMinor:z.number().int()})});
const money=(n:number)=>formatBillingMoney(n,'PHP');
const labels:Record<string,string>={cashier_drawer:'Cash drawer',hotel_bank:'Hotel bank',hotel_card:'Hotel card',bank_transfer:'Bank transfer',staff_confirmed:'Staff confirmed',pending_review:'Pending review'};
const label=(s:string)=>labels[s]??s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());

function TransactionEntry({hotel,onClose,onSaved,onExpense}:{hotel:string;onClose:()=>void;onSaved:()=>void;onExpense:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [busy,setBusy]=useState(false);
 const [direction,setDirection]=useState<'in'|'out'>('in');
 const [search,setSearch]=useState('');
 const [booking,setBooking]=useState('');
 const [page,setPage]=useState(1);
 const folios=useBillingFolios(page,search.trim(),true);
 const eligibleSelection=!!booking&&!!folios.data?.data.some(f=>f.bookingId===booking);
 useEffect(()=>{if(!busy&&booking&&folios.isSuccess&&!folios.isFetching&&!eligibleSelection)setBooking('');},[busy,booking,folios.isSuccess,folios.isFetching,eligibleSelection]);
 const statement=useSettlementStatement(hotel,booking,direction==='in'&&eligibleSelection);
 const bill=statement.data;
 const outstanding=bill?Math.max(0,bill.netRecordedChargesMinor-bill.payments.filter(p=>['staff_confirmed','pending_review'].includes(p.status)).reduce((sum,p)=>sum+p.amountMinor,0)+bill.verifiedRefundsMinor):0;
 useEffect(()=>{const d=dialog.current;if(d&&!d.open)d.showModal();return()=>{if(d?.open)d.close();};},[]);
 return <dialog ref={dialog} className="tx-dialog" aria-label="New transaction" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
  <header><h2>New transaction</h2><button type="button" className="btn-inline" aria-label="Close new transaction" disabled={busy} onClick={onClose}><X size={20}/></button></header>
  <div className="tx-entry-body">
   <div className="tx-type-options" aria-label="Transaction type">
    <button type="button" disabled={busy} aria-pressed={direction==='in'} className={direction==='in'?'active':''} onClick={()=>{setDirection('in');setBooking('');}}><ArrowDown size={18}/> Income / receipt</button>
    <button type="button" disabled={busy} aria-pressed={direction==='out'} className={direction==='out'?'active':''} onClick={()=>{setDirection('out');setBooking('');}}><ArrowUp size={18}/> Expense</button>
   </div>
   {direction==='in'?<>
    <label>Booking<input className="wizard-input" placeholder="Search guest or booking reference" disabled={busy} value={search} onChange={e=>{setSearch(e.target.value);setPage(1);setBooking('');}}/></label>
    <QueryFeedback loading={folios.isPending} error={folios.error} onRetry={()=>void folios.refetch()}/>
    <select className="wizard-input" aria-label="Select booking" value={booking} disabled={busy||folios.isPending||folios.isError||!folios.data?.data.length} onChange={e=>setBooking(e.target.value)}>
     <option value="">Select a booking</option>{folios.data?.data.map(f=><option key={f.bookingId} value={f.bookingId}>{f.reference} · {f.guestName??'Guest'}</option>)}
    </select>
    {folios.isSuccess&&folios.data.data.length===0&&<p role="status">No eligible bookings with an outstanding payment{search.trim()?' match your search':''}.</p>}
    {!!folios.data&&folios.data.meta.totalPages>1&&<div className="tx-pager"><button type="button" className="btn-inline" disabled={busy||page<=1} onClick={()=>{setBooking('');setPage(p=>p-1);}}>Previous</button><span>Page {page}</span><button type="button" className="btn-inline" disabled={busy||page>=folios.data.meta.totalPages} onClick={()=>{setBooking('');setPage(p=>p+1);}}>Next</button></div>}
    {eligibleSelection&&<QueryFeedback loading={statement.isPending} error={statement.error} onRetry={()=>void statement.refetch()}/>}
    {eligibleSelection&&bill&&statement.isSuccess&&!bill.signed&&bill.currency==='PHP'&&['confirmed','checked_in'].includes(bill.status)&&outstanding>0&&<RecordGuestPayment key={booking} bookingId={booking} currency={bill.currency} signed={bill.signed} recordedDifferenceMinor={outstanding} initialAmountMinor={outstanding} compact onBusyChange={setBusy} onCancel={onClose} onDone={onSaved} onRecorded={onSaved}/>}
    {eligibleSelection&&bill&&(bill.signed||outstanding<=0||!['confirmed','checked_in'].includes(bill.status)||bill.currency!=='PHP')&&<p>No additional routine payment is due or permitted for this booking. Review its billing details.</p>}
   </>:<><p>Record a paid hotel expense with its amount, account, date, payee and description. Existing approval and accounting rules apply.</p><button type="button" className="btn-primary" onClick={onExpense}>Continue to expense form <ArrowUp size={16}/></button><Link to="/expenses" search={{record:true}}>Other expense and supplier workflows</Link></>}
  </div>
 </dialog>;
}
export function Transactions(){
 const {hotelId,user}=useHotelAuth();
 const allowed=user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||(h.permissions?.includes('finance.transactions')&&h.permissions.includes('finance.read'))));
 const client=useQueryClient();
 const [search,setSearch]=useState('');
 const [term,setTerm]=useState('');
 const [page,setPage]=useState(1);
 const [showFilters,setShowFilters]=useState(false);
 const [from,setFrom]=useState('');
 const [to,setTo]=useState('');
 const [direction,setDirection]=useState('');
 const [account,setAccount]=useState('');
 const [entry,setEntry]=useState<'new'|'expense'|null>(null);
 const datesValid=!from||!to||from<=to;
 useEffect(()=>{const timer=window.setTimeout(()=>{setTerm(search.trim());setPage(1);},250);return ()=>window.clearTimeout(timer);},[search]);
 useEffect(()=>{setPage(1);setSearch('');setTerm('');setFrom('');setTo('');setDirection('');setAccount('');setEntry(null);},[hotelId]);
 const query=useQuery({queryKey:['live','transactions',hotelId,term,from,to,direction,account,page],enabled:!!hotelId&&!!allowed&&datesValid,
  queryFn:async()=>{const result=schema.parse(await getJson<unknown>(hotelPath('/transactions'),{search:term||undefined,from:from||undefined,to:to||undefined,direction:direction||undefined,account:account||undefined,page,per_page:25}));if(result.meta.hotelId!==hotelId)throw new Error('Transaction response belongs to another hotel.');return result;},retry:false,staleTime:0,refetchOnMount:'always'});
 if(!allowed||!hotelId||!user)return <p role="alert">Transactions are available to authorized hotel managers.</p>;
 const result=datesValid?query.data:undefined;
 const summary=result?.summary;
 const change=(setter:(value:string)=>void,value:string)=>{setter(value);setPage(1);};
 const saved=()=>{setEntry(null);void client.invalidateQueries({queryKey:['live','transactions',hotelId]});void client.invalidateQueries({queryKey:['live','expenses',hotelId]});};
 return <section className="transactions-workspace" aria-label="Transactions">
  <header className="transactions-header"><div><h1>Transactions</h1><p>Recorded guest receipts, paid expenses and verified refunds.</p></div></header>
  <div className="transactions-toolbar">
   <div className="transactions-tools"><label className="transactions-search"><Search size={17}/><input aria-label="Search transactions" placeholder="Search transactions" value={search} maxLength={120} onChange={e=>setSearch(e.target.value)}/></label>
    <button type="button" className="btn-inline" aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)}><SlidersHorizontal size={16}/> Filters</button>
    <button type="button" className="btn-inline" aria-label="Refresh transactions" disabled={query.isFetching||!datesValid} onClick={()=>void query.refetch()}><RefreshCw size={16}/></button></div>
   <div className="transactions-totals">
    <div><small>Money in</small><strong className="tx-in">{summary?money(summary.incomingMinor):'—'}</strong></div>
    <div><small>Money out</small><strong className="tx-out">{summary?money(summary.outgoingMinor):'—'}</strong></div>
    <div><small>Net movement</small><strong>{summary?money(summary.netMinor):'—'}</strong></div>
   </div>
   <button type="button" className="btn-primary" onClick={()=>setEntry('new')}><Plus size={17}/> New transaction</button>
  </div>
  {showFilters&&<div className="transactions-filters">
   <label>From<input className="wizard-input" type="date" value={from} onChange={e=>change(setFrom,e.target.value)}/></label>
   <label>To<input className="wizard-input" type="date" value={to} onChange={e=>change(setTo,e.target.value)}/></label>
   <label>Direction<select className="wizard-input" value={direction} onChange={e=>change(setDirection,e.target.value)}><option value="">All</option><option value="in">Money in</option><option value="out">Money out</option></select></label>
   <label>Account<select className="wizard-input" value={account} onChange={e=>change(setAccount,e.target.value)}><option value="">All accounts</option>{['cash','bank_transfer','paymongo','cashier_drawer','hotel_bank','hotel_card','refund'].map(a=><option key={a} value={a}>{label(a)}</option>)}</select></label>
   <button type="button" className="btn-inline" onClick={()=>{setFrom('');setTo('');setDirection('');setAccount('');setPage(1);}}>Clear filters</button>
  </div>}
  {!datesValid?<p role="alert">End date must not precede start date.</p>:<QueryFeedback loading={query.isPending} error={query.error} onRetry={()=>void query.refetch()}/>}
  {summary&&summary.pendingMinor>0&&<p className="transactions-note">Pending payment evidence: {money(summary.pendingMinor)} (excluded from money in).</p>}
  {result&&<><div className="transactions-table-wrap"><table className="transactions-table"><thead><tr><th>Date</th><th>Account</th><th>Booking ID</th><th>Created by</th><th>Description</th><th>Status</th><th>Amount</th><th>Details</th></tr></thead><tbody>
   {result.data.map(row=><tr key={row.id}><td>{new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:result.meta.timezone}).format(new Date(row.occurredAt))}</td><td>{label(row.account)}</td>
    <td>{row.bookingId?<Link to="/reservations" search={{booking:row.bookingId}}>{row.bookingReference??row.bookingId}</Link>:'—'}</td><td>{row.createdBy??'—'}</td><td>{row.description??'—'}</td><td><small>{label(row.status)}</small></td>
    <td className="tx-amount">{money(row.amountMinor)} {row.direction==='in'?<ArrowDown size={15} className="tx-in"/>:<ArrowUp size={15} className="tx-out"/>}</td>
    <td>{row.bookingId?<Link to="/billing" search={{booking:row.bookingId}}>View bill</Link>:row.source==='expense'?<Link to="/expenses/$expenseId" params={{expenseId:row.sourceId}}>View voucher</Link>:null}</td></tr>)}
   {result.data.length===0&&<tr><td colSpan={8} className="tx-empty">No matching transactions.</td></tr>}
   </tbody></table></div>
   <div className="tx-pager"><small>{result.meta.total} transactions · Page {result.meta.page} of {Math.max(1,result.meta.totalPages)}</small><button className="btn-inline" type="button" aria-label="Previous page" disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button><button className="btn-inline" type="button" aria-label="Next page" disabled={page>=result.meta.totalPages} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button></div></>}
  <p className="transactions-note">PHP recorded movements only. Staff-confirmed receipts are not necessarily independently verified. Not an account balance, revenue statement or complete general ledger; supplier settlements and other cash movements are not included.</p>
  {entry==='new'&&<TransactionEntry hotel={hotelId} onClose={()=>setEntry(null)} onSaved={saved} onExpense={()=>setEntry('expense')}/>}
  {entry==='expense'&&<ExpensePayoutModal hotel={hotelId} userId={user.id} onClose={()=>setEntry(null)} onSuccess={saved}/>}
 </section>;
}
