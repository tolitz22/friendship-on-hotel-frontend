import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {getBookingChannelAnalytics} from '../api/bookingChannelAnalytics';
import {addDays,hotelToday} from '../features/reservations/calendarDate';
import {isReportRange} from '../features/reports/reportMath';
import {Panel} from './ui';
import {QueryFeedback} from './QueryFeedback';
import {ComplimentaryAuthorizationPanel} from './ComplimentaryAuthorizationPanel';
import {WebsiteConversionPanel} from './WebsiteConversionPanel';

const labels:Record<string,string>={direct:'Direct',walk_in:'Walk-in',website:'Website',ota:'OTA',other:'Other',unknown:'Unknown',phone:'Phone',email:'Email',facebook:'Facebook',agoda:'Agoda',booking_com:'Booking.com',airbnb:'Airbnb'};
const percent=(n:number|null)=>n===null?'—':n.toFixed(1)+'%';

export function BookingChannelAnalyticsPanel({hotelId}:{hotelId:string}){
 const [from,setFrom]=useState(()=>addDays(hotelToday(),-29));
 const [to,setTo]=useState(()=>hotelToday());
 const valid=isReportRange(from,to)&&to<=addDays(from,365);
 const q=useQuery({queryKey:['live','booking-channel-analytics',hotelId,from,to],
  queryFn:()=>getBookingChannelAnalytics(hotelId,from,to),enabled:valid,retry:false});
 const data=valid&&!q.isError?q.data:undefined;
 const money=(n:number|null)=>n===null?'—':new Intl.NumberFormat('en-PH',{style:'currency',currency:data?.currency??'PHP'}).format(n/100);
 const total=data?.channels.reduce((sum,row)=>sum+row.bookings,0)??0;
 const cancelled=data?.channels.reduce((sum,row)=>sum+row.cancelled,0)??0;
 function preset(days:number){const today=hotelToday();setTo(today);setFrom(addDays(today,1-days));}
 return <Panel title="Booking channel performance">
  <div className="report-controls">
   <div className="report-date-inputs">
    <label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
    <label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
   </div>
   <div className="view-switch" role="group" aria-label="Date presets">{[7,30,90].map(days=><button type="button" key={days} onClick={()=>preset(days)}>{days} days</button>)}</div>
   <button type="button" className="btn-inline" disabled={!valid||q.isFetching} onClick={()=>void q.refetch()}>Refresh</button>
  </div>
  {!valid?<p role="alert">Choose a valid inclusive range of up to 366 days.</p>:<QueryFeedback loading={q.isPending} error={q.error} onRetry={()=>void q.refetch()}/>}
  {data&&<>
   <div className="report-financial-grid">
    <div><span>Bookings created</span><strong>{total}</strong></div>
    <div><span>Cancellation rate</span><strong>{percent(total?100*cancelled/total:null)}</strong></div>
    <div><span>Posted room revenue</span><strong>{money(data.postedRoomRevenueMinor)}</strong></div>
    <div><span>Website checkout conversion</span><strong>{percent(data.website.checkoutConversionRate)}</strong></div>
   </div>
   <p className="report-hint">Booking counts use hotel-local creation dates and current statuses. Revenue uses accounting business dates, includes posted corrections and is not certified closed-day revenue. Direct includes phone, email and Facebook; OTA includes Agoda, Booking.com and Airbnb.</p>
   <h3>Complimentary stays</h3>
   {data.complimentary?<><div className="report-financial-grid">
    <div><span>Complimentary room reservations</span><strong>{data.complimentary.roomReservations}</strong></div>
    <div><span>Scheduled complimentary room nights</span><strong>{data.complimentary.bookedRoomNights}</strong></div>
    <div><span>Scheduled nights of checked-out stays</span><strong>{data.complimentary.checkedOutScheduledRoomNights}</strong></div>
    <div><span>Waived accommodation value · arrival cohort</span><strong>{money(data.complimentary.arrivalCohortWaivedValueMinor)}</strong><small className="cell-note">{data.complimentary.arrivalRoomReservations} arriving room reservations</small></div>
   </div>
   {data.complimentary.arrivalCohortMissingValueCount>0&&<p role="status" className="report-hint">Waived value unavailable: {data.complimentary.arrivalCohortMissingValueCount} arriving room reservations have missing or incompatible currency values.</p>}
   <p className="report-hint">Room reservations include confirmed, in-house and checked-out stays overlapping the selected dates, excluding cancellations and no-shows. Each room is counted separately. Scheduled nights are not verified physical occupancy. Waived value covers the entire current stay for room reservations arriving within the date range, including extensions; it is not earned revenue or a nightly accounting allocation.</p></>:<p role="status" className="report-hint">Complimentary reporting is unavailable on the connected backend.</p>}
   {data.complimentary&&<ComplimentaryAuthorizationPanel key={hotelId+':'+from+':'+to} hotelId={hotelId} from={from} to={to}/>}
   <h3>Booking mix</h3>
   <div className="report-bars">{data.channels.map(row=><div className="report-bar-row" key={row.channel}>
    <span>{labels[row.channel]}</span><div className="report-bar-track"><div style={{width:(total?row.bookings/total*100:0)+'%'}}/></div><strong>{row.bookings}</strong>
   </div>)}</div>
   <h3>Channel comparison</h3>
   <div className="table-scroll"><table>
    <thead><tr><th scope="col">Channel</th><th scope="col">Bookings</th><th scope="col">Cancelled</th><th scope="col">Cancel rate</th><th scope="col">No-shows</th><th scope="col">Avg. booking value</th><th scope="col">Posted room revenue</th><th scope="col">Revenue share</th></tr></thead>
    <tbody>{data.channels.map(row=><tr key={row.channel}><th scope="row">{labels[row.channel]}</th><td>{row.bookings}</td><td>{row.cancelled}</td><td>{percent(row.cancellationRate)}</td><td>{row.noShows}</td><td>{money(row.averageBookingValueMinor)}<small className="cell-note">{row.pricedBookings}/{row.eligibleForValue} priced</small></td><td>{money(row.postedRoomRevenueMinor)}</td><td>{percent(row.revenueShare)}</td></tr>)}
    {data.unattributedRevenueMinor!==null&&data.unattributedRevenueMinor!==0&&<tr><th scope="row">Unattributed ledger revenue</th><td colSpan={5}>No linked booking</td><td>{money(data.unattributedRevenueMinor)}</td><td>{percent(data.postedRoomRevenueMinor!==null&&data.postedRoomRevenueMinor>0?100*data.unattributedRevenueMinor/data.postedRoomRevenueMinor:null)}</td></tr>}</tbody>
   </table></div>
   <p className="report-hint">Average booking value uses effective folio charges of priced confirmed, in-house and completed bookings only; it is not earned revenue. Missing prices are excluded, not treated as zero. Revenue shares can be negative due to reversals.</p>
   <h3>Cancellation by source</h3>
   {data.sources.length===0?<p className="report-hint">No bookings created during this range.</p>:<div className="table-scroll"><table><thead><tr><th scope="col">Source</th><th scope="col">Bookings</th><th scope="col">Cancelled</th><th scope="col">Rate</th></tr></thead><tbody>{data.sources.map(row=><tr key={row.source}><th scope="row">{labels[row.source]??row.source}</th><td>{row.bookings}</td><td>{row.cancelled}</td><td>{percent(row.cancellationRate)}</td></tr>)}</tbody></table></div>}
   <h3>Website checkout funnel</h3>
   <div className="report-financial-grid"><div><span>Checkout starts</span><strong>{data.website.checkoutStarts}</strong></div><div><span>Confirmed checkouts</span><strong>{data.website.confirmedCheckouts}</strong></div><div><span>Checkout conversion</span><strong>{percent(data.website.checkoutConversionRate)}</strong></div></div>
   <p className="report-hint">Conversion is confirmed website holds divided by holds created during the selected dates, based on current outcomes. The separate session funnel below uses consented tracking. A dash means unavailable or no denominator.</p>
  </>}
  {valid&&<WebsiteConversionPanel hotelId={hotelId} from={from} to={to}/>}
 </Panel>;
}
