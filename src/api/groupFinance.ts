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
const schema=z.object({data:z.object({hotelId:id,groupId:id,
 currencies:z.array(currency),rooms:z.array(room)}),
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
