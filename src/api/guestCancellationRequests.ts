import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const item=z.object({id:z.uuid(),bookingId:z.string(),reference:z.string(),status:z.enum(['pending','completed','declined']),bookingStatus:z.string(),estimatedFeeMinor:z.number().int().nonnegative().nullable(),currency:z.literal('PHP').nullable(),refundIssued:z.literal(false),feeFinal:z.literal(false),checkIn:z.iso.date(),checkOut:z.iso.date(),freeWindow:z.boolean(),createdAt:z.string(),resolutionNote:z.string().nullable()});
export type GuestCancellationRequest=z.infer<typeof item>;
const checked=(r:GuestCancellationRequest)=>{if((r.estimatedFeeMinor===null)!==(r.currency===null)||r.status==='completed'&&r.bookingStatus!=='cancelled'||r.freeWindow&&r.estimatedFeeMinor!==0)throw new Error('Inconsistent cancellation evidence.');return r;};
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/guest-cancellation-requests');}
export function parseGuestCancellationRequests(body:unknown,hotelId:string){const d=z.object({data:z.object({hotelId:z.string(),enabled:z.boolean(),requests:z.array(item).max(100)})}).parse(body).data;if(d.hotelId!==hotelId)throw new Error('Cancellation requests belong to another hotel.');d.requests.forEach(checked);return d;}
export async function getGuestCancellationRequests(hotelId:string){return parseGuestCancellationRequests(await getJson<unknown>(path(hotelId)),hotelId);}
export async function resolveGuestCancellationRequest(hotelId:string,id:string,decision:'completed'|'declined',note:string){const r=checked(z.object({data:item}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(id)+'/resolve',{method:'POST',body:{decision,note}})).data);if(r.id!==id||r.status!==decision)throw new Error('Unexpected cancellation resolution.');return r;}
