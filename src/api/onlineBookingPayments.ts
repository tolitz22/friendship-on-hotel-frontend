import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const minor=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const paymentSchema=z.object({holdId:z.uuid(),reference:z.string(),status:z.enum(['creating','creation_unknown','active','expiry_pending','expired','test_paid','late_test_payment','mismatch']),amountMinor:minor.positive(),currency:z.literal('PHP'),mode:z.literal('test'),holdActive:z.boolean(),exceptionCode:z.string().nullable(),gatewayVerified:z.boolean(),bookingConfirmed:z.literal(false),ledgerPosted:z.literal(false),providerSessionId:z.string().nullable(),providerPaymentId:z.string().nullable(),feeMinor:minor.nullable(),netMinor:minor.nullable()});
export type OnlineBookingPayment=z.infer<typeof paymentSchema>;
function checked(p:OnlineBookingPayment){if(p.gatewayVerified!==['test_paid','late_test_payment'].includes(p.status)||(p.gatewayVerified&&!p.providerPaymentId))throw new Error('Invalid gateway observation.');return p;}
export function parseOnlineBookingPayments(body:unknown,hotelId:string){
 const data=z.object({data:z.object({hotelId:z.string(),mode:z.literal('test'),payments:z.array(paymentSchema).max(100)})}).parse(body).data;
 if(data.hotelId!==hotelId)throw new Error('Payments belong to another hotel.');
 return data.payments.map(checked);
}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('The selected hotel changed.');return hotelPath('/online-booking-payments');}
export async function getOnlineBookingPayments(hotelId:string){return parseOnlineBookingPayments(await getJson<unknown>(path(hotelId)),hotelId);}
export async function reconcileOnlineBookingPayment(hotelId:string,holdId:string){
 const data=checked(z.object({data:paymentSchema}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(holdId)+'/reconcile',{method:'POST',body:{}})).data);
 if(data.holdId!==holdId)throw new Error('Unexpected payment response.');return data;
}
