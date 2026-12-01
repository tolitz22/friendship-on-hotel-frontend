import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';

const id=z.string().regex(/^[1-9]\d*$/);
const status=z.enum(['pending','confirmed','rejected','expired','released']);
const resultSchema=z.object({holdId:z.uuid(),status,reference:z.string().nullable(),checkIn:z.iso.date(),checkOut:z.iso.date(),roomTypeId:id,expiresAt:z.iso.datetime({offset:true})});
const requestSchema=resultSchema.extend({guest:z.object({firstName:z.string(),lastName:z.string(),email:z.string(),phone:z.string()}).nullable(),roomTotalMinor:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),currency:z.string(),reservationId:id.nullable()});
export type OnlineBookingRequest=z.infer<typeof requestSchema>;
export function parseOnlineBookingRequests(body:unknown,hotelId:string){
 const result=z.object({data:z.object({hotelId:id,requests:z.array(requestSchema).max(100),limit:z.literal(100)})}).parse(body).data;
 if(result.hotelId!==hotelId)throw new Error('Booking requests belong to another hotel.');
 if(result.requests.some(r=>r.checkOut<=r.checkIn||(r.status==='confirmed')!==(r.reference!==null&&r.reservationId!==null)||(r.status==='pending')!==(r.guest!==null)))throw new Error('Inconsistent booking request.');
 return result.requests;
}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('The selected hotel changed.');return hotelPath('/online-booking-requests');}
export async function getOnlineBookingRequests(hotelId:string){return parseOnlineBookingRequests(await getJson<unknown>(path(hotelId)),hotelId);}
export async function decideOnlineBookingRequest(hotelId:string,holdId:string,action:'confirm'|'reject'){
 const data=z.object({data:resultSchema}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(holdId)+'/'+action,{method:'POST',body:{}})).data;
 if(data.holdId!==holdId||data.status!==(action==='confirm'?'confirmed':'rejected'))throw new Error('Unexpected request outcome. Refresh before retrying.');
 return data;
}
