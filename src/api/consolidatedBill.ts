import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {getJson} from './http';
import {hotelPath,readSession} from './session';

const id=z.string().regex(/^[1-9]\d*$/);
const minor=z.number().int().safe();
const text=z.string();
const nullable=text.nullable();
const currency=z.string().regex(/^[A-Z]{3}$/);
const amounts=z.object({
 netRecordedChargesMinor:minor,staffConfirmedPaymentsMinor:minor,pendingReviewPaymentsMinor:minor,
 verifiedPaymentsMinor:minor,verifiedAllocatedMinor:minor,verifiedRefundsMinor:minor,
 unallocatedVerifiedDepositsMinor:minor,remainingVerifiedAllocationMinor:minor,outstandingRecordedChargesMinor:minor,
});
const entry=z.object({id,description:text,amountMinor:minor});
const statement=z.object({
 hotelId:id,bookingId:id,folioId:id,currency,charges:z.array(entry.extend({type:text,stayDate:nullable})),
 adjustments:z.array(entry.extend({kind:text})),
 payments:z.array(z.object({id,method:text,reference:nullable,amountMinor:minor,status:text,verificationStatus:nullable})),
 refunds:z.array(z.object({id,paymentId:id,amountMinor:minor,reason:text,status:text,evidenceStatus:nullable})),
 allocations:z.array(z.object({id,paymentId:id,amountMinor:minor,payerKind:text})),
 blockers:z.array(text),canSignOff:z.boolean(),signed:z.boolean(),signedSnapshotIntegrity:z.boolean(),
});
const room=z.object({
 bookingId:id,reference:text,roomNumber:nullable,roomTypeName:nullable,status:text,
 checkIn:z.iso.date(),checkOut:z.iso.date(),isComplimentary:z.boolean(),
 folioId:id.nullable(),currency:currency.nullable(),statement:statement.nullable(),amounts:amounts.optional(),
});
const schema=z.object({data:z.object({
 hotelId:id,bookingId:id,requestedBookingId:id,groupId:id.nullable(),reference:text,
 roomCount:z.number().int().positive(),rooms:z.array(room),currencies:z.array(amounts.extend({currency})),
 complete:z.boolean(),allFoliosSigned:z.boolean(),allFoliosFinanciallyClear:z.boolean(),
}),meta:z.object({readOnly:z.literal(true),finalInvoice:z.literal(false),postsTransactions:z.literal(false),crossRoomAllocationPerformed:z.literal(false)})});
export function parseConsolidatedBill(raw:unknown,hotelId:string,bookingId:string){
 const {data}=schema.parse(raw);
 if(data.hotelId!==hotelId||data.requestedBookingId!==bookingId||data.rooms.length!==data.roomCount
  ||new Set(data.rooms.map(r=>r.bookingId)).size!==data.roomCount
  ||!data.rooms.some(r=>r.bookingId===bookingId)||!data.rooms.some(r=>r.bookingId===data.bookingId)
  ||new Set(data.currencies.map(c=>c.currency)).size!==data.currencies.length
  ||data.rooms.some(r=>r.statement?(r.statement.hotelId!==hotelId||r.statement.bookingId!==r.bookingId||r.statement.folioId!==r.folioId||r.statement.currency!==r.currency||!r.amounts):r.folioId!==null||r.amounts!==undefined)
  ||data.complete!==data.rooms.every(r=>r.statement!==null))
  throw new Error('Consolidated bill does not match the requested booking or property.');
 for(const total of data.currencies){
  const members=data.rooms.filter(r=>r.currency===total.currency&&r.amounts);
  if(!members.length||Object.keys(amounts.shape).some(key=>{
   const k=key as keyof z.infer<typeof amounts>;
   return members.reduce((sum,r)=>sum+r.amounts![k],0)!==total[k];
  }))throw new Error('Consolidated totals do not reconcile to the room folios.');
 }
 if(data.rooms.some(r=>r.amounts&&!data.currencies.some(c=>c.currency===r.currency)))throw new Error('Missing currency totals.');
 return data;
}
export function useConsolidatedBill(hotelId:string,bookingId:string){
 return useQuery({queryKey:['live','consolidated-bill',hotelId,bookingId],enabled:!!hotelId&&id.safeParse(bookingId).success,
  retry:false,staleTime:0,refetchOnMount:'always',queryFn:async()=>{
   if(readSession().hotelId!==hotelId)throw new Error('Selected property changed.');
   const raw=await getJson<unknown>(hotelPath('/bookings/'+bookingId+'/consolidated-bill'));
   if(readSession().hotelId!==hotelId)throw new Error('Selected property changed.');
   return parseConsolidatedBill(raw,hotelId,bookingId);
  }});
}
