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
const receipt=z.object({receiptId:id,reference:text,method:text,currency,amountMinor:minor.positive(),actorName:nullable,createdAt:text,
 roomPayments:z.array(z.object({bookingId:id,folioId:id,paymentId:id,amountMinor:minor.positive(),status:text,internalReference:text})).min(1)});
const schema=z.object({data:z.object({
 hotelId:id,bookingId:id,requestedBookingId:id,groupId:id.nullable(),reference:text,
 roomCount:z.number().int().positive(),rooms:z.array(room),currencies:z.array(amounts.extend({currency})),
 receipts:z.array(receipt).default([]),
 checkout:z.object({financiallyEligible:z.boolean(),rooms:z.array(z.object({bookingId:id,reference:text,financiallyEligible:z.boolean(),reason:nullable}))}).optional(),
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
 if(data.checkout&&(data.checkout.rooms.length!==data.roomCount
  ||new Set(data.checkout.rooms.map(r=>r.bookingId)).size!==data.roomCount
  ||data.checkout.rooms.some(r=>!data.rooms.some(member=>member.bookingId===r.bookingId))
  ||data.checkout.financiallyEligible!==(data.complete&&data.checkout.rooms.every(r=>r.financiallyEligible))))
  throw new Error('Checkout readiness does not match the booking rooms.');
 const seen=new Set<string>();
 if(new Set(data.receipts.map(r=>r.receiptId)).size!==data.receipts.length)throw new Error('Duplicate receipt.');
 for(const receipt of data.receipts){
  if(receipt.roomPayments.reduce((sum,p)=>sum+p.amountMinor,0)!==receipt.amountMinor)throw new Error('Receipt allocation total differs.');
  for(const p of receipt.roomPayments){
   const room=data.rooms.find(r=>r.bookingId===p.bookingId&&r.folioId===p.folioId&&r.currency===receipt.currency);
   const payment=room?.statement?.payments.find(item=>item.id===p.paymentId);
   if(seen.has(p.paymentId)||!payment||payment.amountMinor!==p.amountMinor||payment.method!==receipt.method||payment.reference!==p.internalReference)
    throw new Error('Receipt payment links do not reconcile.');
   seen.add(p.paymentId);
  }
 }
 return data;
}
export function useConsolidatedBill(hotelId:string,bookingId:string,enabled=true){
 return useQuery({queryKey:['live','consolidated-bill',hotelId,bookingId],enabled:enabled&&!!hotelId&&id.safeParse(bookingId).success,
  retry:false,staleTime:0,refetchOnMount:'always',queryFn:async()=>{
   if(readSession().hotelId!==hotelId)throw new Error('Selected property changed.');
   const raw=await getJson<unknown>(hotelPath('/bookings/'+bookingId+'/consolidated-bill'));
   if(readSession().hotelId!==hotelId)throw new Error('Selected property changed.');
   return parseConsolidatedBill(raw,hotelId,bookingId);
  }});
}
