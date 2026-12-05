import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { getJson } from '../../../api/http';
import { hotelPath, readSession } from '../../../api/session';

const id=z.string().regex(/^[1-9]\d*$/);
const charge=z.object({
 id,type:z.string(),description:z.string(),stayDate:z.string().nullable(),
 amountMinor:z.number().int(),
});
const adjustment=z.object({
 id,kind:z.string(),description:z.string(),amountMinor:z.number().int(),
});
const payment=z.object({
 id,method:z.string(),reference:z.string(),amountMinor:z.number().int(),
 status:z.string(),verificationStatus:z.string().nullable(),
 verificationId:id.nullable(),verificationPreparedBy:id.nullable(),
 evidenceKind:z.string().nullable(),evidenceReference:z.string().nullable(),
});
const paymentHandoff=z.object({
 paymentId:id,recordedBy:id.nullable(),recordedByName:z.string().nullable(),
 paymentReviewedByName:z.string().nullish(),evidenceReviewedByName:z.string().nullish(),
 verificationPreparedByName:z.string().nullable(),
 cashShiftId:id.nullable(),cashierId:id.nullable(),cashShiftStatus:z.enum([
  'open','submitted','reconciled','flagged','unlinked','not_applicable',
 ]),
 cashierName:z.string().nullable(),reconciledByName:z.string().nullable(),
 reconciledBy:id.nullable(),
});
const allocation=z.object({
 id,paymentId:id,folioEntryId:id.nullable(),payerKind:z.string(),
 payerReference:z.string(),amountMinor:z.number().int(),
});
const refund=z.object({
 id,paymentId:id,amountMinor:z.number().int(),reason:z.string(),
 status:z.string(),requestedBy:id,reviewedBy:id.nullable(),
 evidenceId:id.nullable(),evidenceStatus:z.string().nullable(),
 evidenceRecordedBy:id.nullable(),evidenceReviewedBy:id.nullable(),
 externalReference:z.string().nullable(),
});
const tax=z.object({
 folioEntryId:id,stayDate:z.string(),status:z.string(),grossMinor:z.number(),
 vatMinor:z.number(),roomRevenueMinor:z.number(),folioCreditMinor:z.number(),benefitKind:z.string(),
});
const statement=z.object({
 hotelId:id,bookingId:id,folioId:id,reservationReference:z.string(),
 checkIn:z.string(),checkOut:z.string(),status:z.string(),currency:z.string(),
 charges:z.array(charge),adjustments:z.array(adjustment),
 payments:z.array(payment),cashShiftContexts:z.array(paymentHandoff).default([]),
 allocations:z.array(allocation),taxAllocations:z.array(tax),
 refunds:z.array(refund),verifiedRefundsMinor:z.number().int(),
 netRecordedChargesMinor:z.number().int(),
 verifiedPaymentsMinor:z.number().int(),verifiedAllocatedMinor:z.number().int(),
 unallocatedVerifiedDepositsMinor:z.number().int(),remainingMinor:z.number().int(),
 blockers:z.array(z.string()),canSignOff:z.boolean(),signed:z.boolean(),
 signedSnapshotIntegrity:z.boolean(),signedSnapshotSha256:z.string().nullable(),
 signedAt:z.string().nullable(),signedBy:id.nullable(),
 isTaxInvoice:z.literal(false),bankOrGatewayApiVerified:z.literal(false),
 paymentEvidenceIndependentlyReviewed:z.boolean(),settlementWorkflowEnabled:z.boolean(),
 requiresIndependentPaymentReview:z.boolean().optional().default(true),
 consolidatedOperationalCheckout:z.object({eligible:z.boolean(),reason:z.string().nullable()}).nullable().optional(),
 simplifiedCashierModeEnabled:z.boolean().optional().default(false),
 routineCashCheckoutEligible:z.boolean().optional().default(false),
 routineCashCheckoutReason:z.string().nullable().optional(),
 routineCashCheckoutAudit:z.object({
  performedBy:id,performedByName:z.string().nullable(),
  checkedOutAt:z.string(),recordedChargesMinor:z.number().int(),
  netCashMinor:z.number().int(),receiptCount:z.number().int(),
  integrityValid:z.boolean(),isIndependentFinancialSettlement:z.literal(false),
 }).nullable().optional().default(null),
});
export type Statement=z.infer<typeof statement>;
export type Payment=z.infer<typeof payment>;
export async function getSettlementStatement(hotelId:string,bookingId:string):Promise<Statement>{
 if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
 const result=z.object({data:statement}).parse(await getJson<unknown>(hotelPath('/bookings/'+bookingId+'/settlement-statement'))).data;
 if(readSession().hotelId!==hotelId||result.hotelId!==hotelId||result.bookingId!==bookingId)throw new Error('Unexpected reservation or hotel in settlement statement.');
 return result;
}

export function useSettlementStatement(hotelId:string|null,bookingId:string,enabled=true){
 return useQuery({
  queryKey:['live','settlement-statement',hotelId,bookingId],
  enabled:enabled&&!!hotelId&&/^[1-9]\d*$/.test(bookingId),
  queryFn:()=>getSettlementStatement(hotelId!,bookingId),
  retry:false,staleTime:0,refetchOnMount:'always',
 });
}

