import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {getJson} from '../../../api/http';
import {hotelPath,readSession} from '../../../api/session';
import type {LiveRecord} from '../../../api/liveReservations';

const id=z.string().regex(/^[1-9]\d*$/);
const historySchema=z.object({
 data:z.array(z.object({
  id,reservationId:id,eventType:z.string(),
  oldState:z.string().nullable(),newState:z.string().nullable(),
  actorId:id,actorName:z.string().nullable().optional(),createdAt:z.string(),
  bookingReference:z.string().nullable().optional(),currentRoomNumber:z.string().nullable().optional(),roomTypeName:z.string().nullable().optional(),
  note:z.string().nullish(),confirmedDepartureAt:z.string().nullish(),
 })),
 meta:z.object({
  page:z.number().int().positive(),perPage:z.number().int().positive(),
  total:z.number().int().nonnegative(),totalPages:z.number().int().nonnegative(),
  hotelId:id,reservationId:id,groupId:id.nullable().optional(),memberBookingIds:z.array(id).min(1).optional(),
 }),
});
export function parseHistory(value:unknown,hotelId:string,bookingId:string){
 const result=historySchema.parse(value);
 const members=result.meta.memberBookingIds??[bookingId];
 const ids=new Set(members);
 if(result.meta.hotelId!==hotelId||result.meta.reservationId!==bookingId
  ||!ids.has(bookingId)||ids.size!==members.length
  ||(!result.meta.groupId&&members.length!==1)
  ||result.data.some(row=>!ids.has(row.reservationId))
  ||new Set(result.data.map(row=>row.id)).size!==result.data.length)
  throw new Error('Reservation history was returned for another hotel or booking.');
 return result;
}
export type ReservationHistoryEvent=z.infer<typeof historySchema>['data'][number];

export function useLiveReservationHistory(record:LiveRecord|null,page:number,enabled=true){
 const {hotelId}=readSession();
 return useQuery({
  queryKey:['live','reservation-history',hotelId,record?.id,page],
  enabled:enabled&&!!hotelId&&!!record&&record.hotelId===hotelId,
  queryFn:async()=>{
   if(!hotelId||!record||record.hotelId!==hotelId||readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
   const result=parseHistory(await getJson<unknown>(hotelPath('/bookings/'+encodeURIComponent(record.id)+'/history'),{page,per_page:20}),hotelId,record.id);
   if(readSession().hotelId!==hotelId||result.meta.page!==page)throw new Error('Reservation history page or hotel changed.');
   return result;
  },
  retry:false,
 });
}

