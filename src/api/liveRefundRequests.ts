import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const request=z.object({holdId:z.uuid(),paymentId:z.string(),requestId:z.uuid(),amountMinor:z.number().int().positive().max(100000000),status:z.enum(['prepared','attempted','unknown','provider_pending','provider_succeeded','provider_failed']),reason:z.string(),preparedBy:z.string(),approvedBy:z.string().nullable(),refundId:z.string().nullable(),providerStatus:z.enum(['pending','processing','succeeded','failed']).nullable(),ledgerPosted:z.boolean()});
export type LiveRefundRequest=z.infer<typeof request>;
function checked(r:LiveRefundRequest){if(r.status==='prepared'?(r.approvedBy!==null||r.refundId!==null):(!r.approvedBy||r.approvedBy===r.preparedBy))throw new Error('Invalid refund authorization.');if(r.ledgerPosted&&(r.status!=='provider_succeeded'||!r.refundId||r.providerStatus!=='succeeded'))throw new Error('Invalid refund posting evidence.');return r;}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/online-booking-live-refunds');}
export function parseRefundRequests(body:unknown,hotelId:string){const d=z.object({data:z.object({hotelId:z.string(),enabled:z.boolean(),verificationEnabled:z.boolean(),requests:z.array(request).max(100)})}).parse(body).data;if(d.hotelId!==hotelId)throw new Error('Refund requests belong to another hotel.');d.requests.forEach(checked);return d;}
export async function getRefundRequests(hotelId:string){return parseRefundRequests(await getJson<unknown>(path(hotelId)),hotelId);}
export async function mutateRefundRequest(hotelId:string,id:string,action:'prepare'|'submit'|'verify',body:Record<string,string|boolean>){const r=checked(z.object({data:request}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(id)+'/'+action,{method:'POST',body})).data);if(r.holdId!==id)throw new Error('Unexpected refund request.');return r;}
