import {useQuery} from '@tanstack/react-query';
import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';

const id=z.string().regex(/^[1-9]\d*$/);
const amount=z.number().int().refine(Number.isSafeInteger,'Amount exceeds safe integer range');
const taxAmounts=z.object({grossMinor:amount,netMinor:amount,vatMinor:amount});
const validTax=(t:{grossMinor:number;netMinor:number;vatMinor:number})=>Math.min(t.grossMinor,t.netMinor,t.vatMinor)>=0&&t.netMinor+t.vatMinor===t.grossMinor;
const recordedTax=z.discriminatedUnion('status',[
 taxAmounts.extend({status:z.literal('recorded'),nightCount:z.number().int().positive()}).refine(validTax),
 z.object({status:z.literal('legacy_or_estimate')}),z.object({status:z.literal('requires_review')}),
]);
const currency=z.object({
 currency:z.string(),netRecordedChargesMinor:amount,
 pendingReviewPaymentsMinor:amount,recordedPaymentsMinor:amount,balanceAfterRecordedPaymentsMinor:amount,
 staffConfirmedPaymentsMinor:amount,independentlyVerifiedPaymentsMinor:amount,
 requestedRefundsMinor:amount,approvedRefundsMinor:amount,verifiedRefundDisbursementEvidenceMinor:amount,
 verifiedAllocatedMinor:amount,
 verifiedGroupPayerAllocatedMinor:amount,unallocatedNetChargesMinor:amount,
 pricedFolioCount:z.number().int().nonnegative(),
 recordedRoomTax:taxAmounts.extend({coveredFolioCount:z.number().int().nonnegative(),reviewFolioCount:z.number().int().nonnegative()}).refine(validTax).optional(),
});
const room=z.discriminatedUnion('priced',[
 z.object({bookingId:id,reference:z.string(),priced:z.literal(false)}),
 z.object({bookingId:id,reference:z.string(),priced:z.literal(true),
  folioId:id,currency:z.string(),netRecordedChargesMinor:amount,recordedRoomTax:recordedTax.optional(),
  pendingReviewPaymentsMinor:amount,recordedPaymentsMinor:amount,balanceAfterRecordedPaymentsMinor:amount,
  pendingReviewPaymentCount:z.number().int().nonnegative(),
  staffConfirmedPaymentCount:z.number().int().nonnegative(),
  independentlyVerifiedPaymentCount:z.number().int().nonnegative(),
  staffConfirmedPaymentsMinor:amount,independentlyVerifiedPaymentsMinor:amount,
 requestedRefundsMinor:amount,approvedRefundsMinor:amount,verifiedRefundDisbursementEvidenceMinor:amount,
 verifiedAllocatedMinor:amount,
  verifiedGroupPayerAllocatedMinor:amount,unallocatedNetChargesMinor:amount,
  signed:z.boolean(),eligiblePayments:z.array(z.object({
   paymentId:id,reference:z.string(),remainingMinor:amount,
  }))}),
]);
const depositAmount=amount.refine(n=>n>=0,'Invalid deposit amount');
const gatewayRoom=z.object({position:z.number().int().positive(),bookingId:id,paymentId:id.nullable(),roomAllocationId:z.number().int().positive(),advanceMinor:depositAmount,appliedMinor:depositAmount,remainingDepositMinor:depositAmount});
const gatewayDeposit=z.discriminatedUnion('integrityValid',[
 z.object({integrityValid:z.literal(false),checkoutId:z.uuid(),reason:z.string()}),
 z.object({integrityValid:z.literal(true),checkoutId:z.uuid(),roomCount:z.number().int().min(2).max(4),grossMinor:depositAmount,appliedMinor:depositAmount,remainingDepositMinor:depositAmount,unappliedReceiptMinor:z.literal(0),rooms:z.array(gatewayRoom).min(2).max(4)}),
]);
const schema=z.object({data:z.object({hotelId:id,groupId:id,
 currencies:z.array(currency),rooms:z.array(room),multiRoomGatewayDeposit:gatewayDeposit.nullish()}),
 meta:z.object({readOnly:z.literal(true),finalInvoice:z.literal(false),
 postsTransactions:z.literal(false),verifiedMeansIndependentStaffEvidenceReview:z.literal(true),
 bankOrGatewayVerificationClaimed:z.literal(false),
 groupPayerAllocationEndpoint:z.string()})});
export function useGroupFinancialSummary(groupId:string){
 const {hotelId}=readSession();
 return useQuery({
  queryKey:['live','group-finance',hotelId,groupId],
  enabled:!!hotelId&&id.safeParse(groupId).success,
  queryFn:async()=>{
   const report=schema.parse(await getJson<unknown>(
    hotelPath('/group-reservations/'+encodeURIComponent(groupId)+'/financial-summary')));
   if(report.data.hotelId!==hotelId||report.data.groupId!==groupId)
    throw new Error('Group finance response belongs to another hotel or group.');
   for(const c of report.data.currencies){
    if(!c.recordedRoomTax)continue;
    const members=report.data.rooms.filter(r=>r.priced&&r.currency===c.currency);
    const covered=members.flatMap(r=>r.priced&&r.recordedRoomTax?.status==='recorded'?[r.recordedRoomTax]:[]);
    const review=members.filter(r=>r.priced&&r.recordedRoomTax?.status==='requires_review').length;
    if(covered.length!==c.recordedRoomTax.coveredFolioCount||review!==c.recordedRoomTax.reviewFolioCount||
     (['grossMinor','netMinor','vatMinor'] as const).some(k=>covered.reduce((sum,t)=>sum+t[k],0)!==c.recordedRoomTax![k]))
     throw new Error('Group tax evidence does not reconcile with individual folios.');
   }
   const deposit=report.data.multiRoomGatewayDeposit;
   if(deposit?.integrityValid){
    const rooms=deposit.rooms;
    if(rooms.length!==deposit.roomCount||rooms.length!==report.data.rooms.length||new Set(rooms.map(r=>r.bookingId)).size!==rooms.length||
     rooms.some((r,i)=>r.position!==i+1||r.advanceMinor!==r.appliedMinor+r.remainingDepositMinor||!report.data.rooms.some(member=>member.bookingId===r.bookingId&&member.priced)||
      (r.advanceMinor===0)!==(r.paymentId===null))||
     rooms.reduce((n,r)=>n+r.advanceMinor,0)!==deposit.grossMinor||
     rooms.reduce((n,r)=>n+r.appliedMinor,0)!==deposit.appliedMinor||
     rooms.reduce((n,r)=>n+r.remainingDepositMinor,0)!==deposit.remainingDepositMinor)
     throw new Error('Consolidated gateway deposit does not reconcile with the group folios.');
   }
   return report.data;
  },retry:false,
 });
}
export async function allocateVerifiedGroupPayment(groupId:string,bookingId:string,paymentId:string,
 input:{requestKey:string;amountMinor:number;folioEntryId?:number}){
 return z.object({data:z.object({id,replayed:z.boolean()})}).parse(
  await requestJson<unknown>(hotelPath('/group-reservations/'+encodeURIComponent(groupId)
   +'/bookings/'+encodeURIComponent(bookingId)+'/payments/'+encodeURIComponent(paymentId)
   +'/allocations'),{method:'POST',body:input})).data;
}

export async function recordGroupPayment(hotelId:string,groupId:string,input:{
 requestKey:string;reference:string;method:'cash'|'bank_transfer';amountMinor:number;
 shiftId?:number;cashTenderedMinor?:number;changeGivenMinor?:number;
}){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
 const result=z.object({data:z.object({id,allocations:z.array(z.object({
  bookingId:id,paymentId:id,amountMinor:amount,status:z.string(),
 })).min(1),replayed:z.boolean()})}).parse(await requestJson<unknown>(
  hotelPath('/group-reservations/'+encodeURIComponent(groupId)+'/payment-receipts'),{method:'POST',body:input}
 )).data;
 if(readSession().hotelId!==hotelId||result.allocations.reduce((sum,row)=>sum+row.amountMinor,0)!==input.amountMinor)
  throw new Error('Receipt outcome requires reconciliation. Do not collect again.');
 return result;
}
