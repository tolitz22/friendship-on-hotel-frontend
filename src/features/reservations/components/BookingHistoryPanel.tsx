import type {useLiveReservationHistory} from '../api/reservationHistory';
import {QueryFeedback} from '../../../components/QueryFeedback';
import {BookingHistoryEvent} from './BookingHistoryEvent';

export function BookingHistoryPanel({hidden,canRead,history,historyPage,setHistoryPage,staffName,userId,userName}:{
 hidden:boolean;canRead:boolean;history:ReturnType<typeof useLiveReservationHistory>;historyPage:number;setHistoryPage:(page:number)=>void;
 staffName:(id:string)=>string|undefined;userId?:string;userName?:string;
}){
 if(!canRead)return <section className="stay-secondary-area bd-panel" hidden={hidden} aria-label="Booking history"><p role="status">You do not have permission to view booking history.</p></section>;
 return (
 <section className="stay-secondary-area bd-panel" hidden={hidden} aria-label="Booking history">
   <details className="stay-secondary-disclosure" open>
    <summary>Reservation activity log <span>View recorded changes</span></summary>
    <div className="stay-secondary-content">
     <p className="stay-security-note">Recorded booking activity across linked rooms. Room labels reflect current assignments, not room assignments at the time of an event. Separate financial records and special requests remain in Billing and Notes & requests.</p>
     <QueryFeedback loading={history.isPending} error={history.error}
      empty={history.isSuccess&&history.data.data.length===0} onRetry={()=>void history.refetch()}/>
     {history.isSuccess&&history.data.data.length>0&&<div className="reservation-audit-timeline">
      {history.data.data.map(item=><BookingHistoryEvent key={item.id} event={item} staffName={staffName(item.actorId)} userId={userId} userName={userName}/>)}
     </div>}
     {(history.isSuccess||historyPage>1)&&<div className="stay-room-pagination">
      <span>Page {historyPage}{history.isSuccess?' of '+Math.max(1,history.data.meta.totalPages):''}</span>
      <div><button className="btn-inline" disabled={historyPage<=1||history.isFetching} type="button"
       onClick={()=>setHistoryPage(Math.max(1,historyPage-1))}>Previous</button>
       <button className="btn-inline" disabled={!history.isSuccess||historyPage>=history.data.meta.totalPages||history.isFetching} type="button"
        onClick={()=>setHistoryPage(historyPage+1)}>Next</button></div>
     </div>}
    </div>
   </details>
  </section>
 );
}
