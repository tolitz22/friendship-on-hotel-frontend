import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const minor=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const session=z.object({holdId:z.uuid(),status:z.enum(['creating','creation_unknown','active','expiry_pending','expired','verified','late_payment','mismatch']),amountMinor:minor.positive(),currency:z.literal('PHP'),holdActive:z.boolean(),verified:z.boolean(),bookingConfirmed:z.boolean(),exceptionCode:z.string().nullable(),reference:z.string(),providerSessionId:z.string().nullable(),providerPaymentId:z.string().nullable(),feeMinor:minor.nullable(),netMinor:minor.nullable()});
const envelope=z.object({data:z.object({hotelId:z.string(),merchantConfigured:z.boolean(),checkoutEnabled:z.boolean(),retrievalEnabled:z.boolean(),sessions:z.array(session).max(100)})});
export type LiveGatewaySession=z.infer<typeof session>;
function checked(s:LiveGatewaySession){
 if(s.bookingConfirmed&&!s.verified||s.verified&&(!s.providerPaymentId||s.feeMinor===null||s.netMinor===null||s.amountMinor-s.feeMinor!==s.netMinor))throw new Error('Inconsistent live receipt evidence.');
 return s;
}
export function parseLiveGatewayPayments(body:unknown,hotelId:string){const d=envelope.parse(body).data;if(d.hotelId!==hotelId)throw new Error('Payment sessions belong to another hotel.');d.sessions.forEach(checked);return d;}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/online-booking-live-payments');}
export async function getLiveGatewayPayments(hotelId:string){return parseLiveGatewayPayments(await getJson<unknown>(path(hotelId)),hotelId);}
export async function reconcileLiveGatewayPayment(hotelId:string,holdId:string){const d=checked(z.object({data:session}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(holdId)+'/reconcile',{method:'POST',body:{}})).data);if(d.holdId!==holdId)throw new Error('Unexpected receipt result.');return d;}
