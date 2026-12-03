import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const id=z.string().regex(/^[1-9]\d*$/);
const money=z.number().int().nonnegative();
const previewSchema=z.object({data:z.object({
 hotelId:id,bookingId:id,requestedBookingId:id,currency:z.string(),amountMinor:money,outstandingMinor:money,
 rooms:z.array(z.object({bookingId:id,folioId:id,reference:z.string(),outstandingMinor:money,allocationMinor:money})),
 canCollect:z.boolean(),blockers:z.array(z.string()),previewFingerprint:z.string().regex(/^[a-f0-9]{64}$/).nullable(),
}),meta:z.object({collectionEnabled:z.boolean(),shiftlessCashEnabled:z.boolean(),readOnly:z.literal(true),postsTransactions:z.literal(false)})});
export type PaymentPreview=z.infer<typeof previewSchema>;
export function parsePaymentPreview(raw:unknown,hotelId:string,bookingId:string,amountMinor:number,currency:string){
 const p=previewSchema.parse(raw),d=p.data;
 if(d.hotelId!==hotelId||d.requestedBookingId!==bookingId||d.amountMinor!==amountMinor||d.currency!==currency
 ||new Set(d.rooms.map(r=>r.bookingId)).size!==d.rooms.length
 ||d.rooms.some(r=>r.allocationMinor>r.outstandingMinor)
 ||(d.canCollect&&(!d.previewFingerprint||d.blockers.length||d.rooms.reduce((s,r)=>s+r.allocationMinor,0)!==amountMinor)))
 throw new Error('Payment allocation does not match the requested collection.');
 return p;
}
export async function previewPayment(hotelId:string,bookingId:string,amountMinor:number,currency:string){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
 const raw=await requestJson<unknown>(hotelPath('/bookings/'+bookingId+'/consolidated-payment-preview'),{method:'POST',body:{amountMinor,currency}});
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
 return parsePaymentPreview(raw,hotelId,bookingId,amountMinor,currency);
}
export async function currentCollectionShift(hotelId:string){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
 const raw=await getJson<unknown>(hotelPath('/cashier-shifts/current'));
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
 return z.object({data:z.object({id,status:z.literal('open'),currency:z.string()}).nullable()}).parse(raw).data;
}
export type CollectionInput={requestKey:string;method:'cash'|'bank_transfer';reference:string;amountMinor:number;currency:string;previewFingerprint:string;shiftId?:number};
const receipt=z.object({data:z.object({receiptId:id,hotelId:id,bookingId:id,reference:z.string(),method:z.string(),currency:z.string(),amountMinor:money,replayed:z.boolean(),roomPayments:z.array(z.object({bookingId:id,folioId:id,paymentId:id,amountMinor:money,status:z.string()})),independentVerificationClaimed:z.literal(false)})});
export async function recordCollection(hotelId:string,bookingId:string,input:CollectionInput,preview:PaymentPreview){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
 const raw=await requestJson<unknown>(hotelPath('/bookings/'+bookingId+'/consolidated-payments'),{method:'POST',body:input});
 const d=receipt.parse(raw).data;
 const expected=preview.data.rooms.filter(r=>r.allocationMinor>0);
 if(readSession().hotelId!==hotelId||d.hotelId!==hotelId||d.bookingId!==preview.data.bookingId||d.amountMinor!==input.amountMinor||d.currency!==input.currency||d.method!==input.method||d.reference!==input.reference||d.roomPayments.length!==expected.length||new Set(d.roomPayments.map(r=>r.paymentId)).size!==expected.length||!expected.every(r=>d.roomPayments.some(p=>p.bookingId===r.bookingId&&p.folioId===r.folioId&&p.amountMinor===r.allocationMinor)))
 throw new Error('Receipt response could not be reconciled. Do not collect again; retry the same request or review the recorded bill.');
 return d;
}
