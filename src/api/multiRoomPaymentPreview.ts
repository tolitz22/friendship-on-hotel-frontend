import {z} from 'zod';
import {requestJson} from './http';
import {hotelPath,readSession} from './session';
const amount=z.number().int().nonnegative().max(100000000000);
const line=z.object({accountCode:z.string(),debitMinor:amount,creditMinor:amount});
const allocation=z.object({position:z.number().int().positive(),roomTotalMinor:amount,taxMinor:amount,advanceMinor:amount,securityDepositMinor:amount,dueAtHotelMinor:amount,depositJournalLines:z.array(line)});
const room=z.object({roomTypeId:z.string(),roomName:z.string(),adults:z.number().int(),children:z.number().int(),roomTotalMinor:amount,taxMinor:amount,advanceMinor:amount,securityDepositMinor:amount});
const refund=z.object({principalMinor:amount,feeMinor:amount,deductionMinor:amount,allocations:z.array(z.object({position:z.number().int(),refundMinor:amount,remainingDepositMinor:amount})),journalLines:z.array(line),requiresFinanceReview:z.literal(true)});
const schema=z.object({data:z.object({hotelId:z.string(),checkIn:z.iso.date(),checkOut:z.iso.date(),rooms:z.array(room).min(2).max(4),plan:z.object({currency:z.literal('PHP'),roomTotalMinor:amount,taxMinor:amount,advanceMinor:amount,securityDepositMinor:amount,dueAtHotelMinor:amount,feeMinor:amount,netMinor:amount,allocations:z.array(allocation),receiptJournalLines:z.array(line),recovery:z.object({unappliedReceiptMinor:amount,allocatedMinor:z.literal(0),roomBookingsCreated:z.literal(0),requiresFinanceReview:z.literal(true)})}),refund:refund.nullable(),previewOnly:z.literal(true),paymentEnabled:z.literal(false),inventoryHeld:z.literal(false),providerVerified:z.literal(false),journalPosted:z.literal(false),blockers:z.array(z.string())})});
export type PreviewPaymentInput={checkIn:string;checkOut:string;rooms:{roomTypeId:string;adults:number;children:number}[];simulatedFeeMinor:number;refunds?:{position:number;refundMinor:number;previousRefundMinor:number;appliedMinor:number}[];simulatedRefundFeeMinor?:number};
export type MultiRoomPaymentPreview=z.infer<typeof schema>['data'];
const balanced=(rows:z.infer<typeof line>[],expected:number)=>rows.reduce((s,l)=>s+l.debitMinor,0)===expected&&rows.reduce((s,l)=>s+l.creditMinor,0)===expected;
export function parseMultiRoomPaymentPreview(body:unknown,hotelId:string,input:PreviewPaymentInput){
 const {data}=schema.parse(body);const p=data.plan;
 if(data.hotelId!==hotelId||data.checkIn!==input.checkIn||data.checkOut!==input.checkOut||data.rooms.length!==input.rooms.length||p.allocations.length!==data.rooms.length||p.feeMinor!==input.simulatedFeeMinor||p.netMinor+p.feeMinor!==p.advanceMinor||p.dueAtHotelMinor!==p.roomTotalMinor-p.advanceMinor+p.securityDepositMinor||p.recovery.unappliedReceiptMinor!==p.advanceMinor||!balanced(p.receiptJournalLines,p.advanceMinor))throw new Error('Payment preview totals or scope do not reconcile.');
 for(const [i,r] of data.rooms.entries()){
  const a=p.allocations[i],expected=input.rooms[i];
  if(r.roomTypeId!==expected.roomTypeId||r.adults!==expected.adults||r.children!==expected.children||a.position!==i+1||a.roomTotalMinor!==r.roomTotalMinor||a.advanceMinor!==r.advanceMinor||a.taxMinor!==r.taxMinor||a.securityDepositMinor!==r.securityDepositMinor||a.advanceMinor>a.roomTotalMinor||a.dueAtHotelMinor!==a.roomTotalMinor-a.advanceMinor+a.securityDepositMinor||!balanced(a.depositJournalLines,a.advanceMinor))throw new Error('Room allocation mismatch.');
 }
 for(const key of ['roomTotalMinor','taxMinor','advanceMinor','securityDepositMinor','dueAtHotelMinor'] as const)if(p.allocations.reduce((s,a)=>s+a[key],0)!==p[key])throw new Error('Combined allocation mismatch.');
 if((input.refunds?.length??0)>0!==!!data.refund)throw new Error('Refund preview missing or unexpected.');
 if(data.refund){const r=data.refund;if(r.principalMinor+r.feeMinor!==r.deductionMinor||r.feeMinor!==(input.simulatedRefundFeeMinor??0)||!balanced(r.journalLines,r.deductionMinor)||r.allocations.reduce((s,a)=>s+a.refundMinor,0)!==r.principalMinor||r.allocations.length!==input.refunds?.length||r.allocations.some((a,i)=>{const v=input.refunds?.[i];return !v||a.position!==v.position||a.refundMinor!==v.refundMinor||a.remainingDepositMinor!==p.allocations[a.position-1]?.advanceMinor-v.previousRefundMinor-v.appliedMinor-v.refundMinor;}))throw new Error('Refund preview mismatch.');}
 return data;
}
export async function previewMultiRoomPayment(hotelId:string,input:PreviewPaymentInput){
 if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
 return parseMultiRoomPaymentPreview(await requestJson<unknown>(hotelPath('/website-multi-room/payment-preview'),{method:'POST',body:input}),hotelId,input);
}
