import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const minor=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const item=z.object({id:z.uuid(),kind:z.enum(['refund','dispute']),resourceId:z.string(),paymentId:z.string(),payoutId:z.string(),amountMinor:minor.positive(),feeMinor:minor,deductionMinor:minor.positive(),status:z.enum(['pending','reviewed']),receiptMatched:z.boolean(),refundExceedsReceipt:z.boolean(),reviewNote:z.string().nullable(),ledgerPosted:z.literal(false),requiresFinancialReconciliation:z.literal(true)});
export type GatewayException=z.infer<typeof item>;
const data=z.object({hotelId:z.string(),enabled:z.boolean(),exceptions:z.array(item).max(100),unappliedReceipts:z.array(z.object({holdId:z.uuid(),paymentId:z.string(),grossMinor:minor.positive()})).max(100)});
function checked(r:GatewayException){if(r.amountMinor+r.feeMinor!==r.deductionMinor)throw new Error('Invalid gateway deduction.');return r;}
export function parseLiveGatewayExceptions(body:unknown,hotelId:string){const d=z.object({data}).parse(body).data;if(d.hotelId!==hotelId)throw new Error('Payment exceptions belong to another hotel.');d.exceptions.forEach(checked);return d;}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/online-booking-live-exceptions');}
export async function getLiveGatewayExceptions(hotelId:string){return parseLiveGatewayExceptions(await getJson<unknown>(path(hotelId)),hotelId);}
export async function importLiveGatewayExceptions(hotelId:string,payoutId:string){return z.object({data:z.object({imported:z.number().int().nonnegative(),replayed:z.number().int().nonnegative(),ledgerPosted:z.literal(false)})}).parse(await requestJson<unknown>(path(hotelId)+'/import',{method:'POST',body:{payoutId}})).data;}
export async function reviewLiveGatewayException(hotelId:string,id:string,note:string){const r=checked(z.object({data:item}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(id)+'/review',{method:'POST',body:{note,evidenceReviewed:true}})).data);if(r.id!==id||r.status!=='reviewed')throw new Error('Unexpected review result.');return r;}
