import type {ReservationHistoryEvent} from '../api/reservationHistory';
import {auditActorName} from '../../audit/auditActorName';
import {readableDateTime,statusLabel} from '../../../lib/format';

export function BookingHistoryEvent({event,staffName,userId,userName}:{
 event:ReservationHistoryEvent;staffName?:string;userId?:string;userName?:string;
}){
 return <article className="readable-audit-event">
  <strong>{statusLabel(event.eventType)}</strong>
  <p className="readable-audit-context">{auditActorName(event.actorId,event.actorName??staffName,userId,userName)} · {readableDateTime(event.createdAt)}</p>
  <p className="readable-audit-context">Booking {event.bookingReference||'#'+event.reservationId}
   {event.currentRoomNumber&&<> · Current room {event.currentRoomNumber}</>}
   {event.roomTypeName&&<> · {event.roomTypeName}</>}
  </p>
  {event.confirmedDepartureAt&&<p>Confirmed departure: {event.confirmedDepartureAt} (hotel local)</p>}
  {event.note&&<p>{event.note}</p>}
  {event.oldState!==event.newState?<div className="readable-audit-changes">
   <div><span>Reservation status</span><strong>{event.oldState?statusLabel(event.oldState):'Not recorded'} → {event.newState?statusLabel(event.newState):'Not recorded'}</strong></div>
  </div>:<p className="readable-audit-context">Action recorded. No status change is included in this event.</p>}
 </article>;
}
