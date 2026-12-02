import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const input=z.object({revision:z.number().int().nonnegative(),confirmationEmailEnabled:z.boolean(),lifecycleEmailEnabled:z.boolean(),arrivalInstructions:z.string().max(1200)});
const settings=input.extend({hotelId:z.string(),deliveryEnabled:z.boolean(),transportReady:z.boolean(),guestLookupEnabled:z.boolean()});
const delivery=z.object({id:z.uuid(),bookingId:z.string().nullable(),reference:z.string(),kind:z.enum(['confirmation','rejected','cancelled','amended','refund_verified','cancel_requested','cancel_declined']),status:z.enum(['queued','retry','sending','submitted','uncertain','suppressed','expired']),attempts:z.number().int().nonnegative().max(8),outcome:z.string().nullable(),createdAt:z.string(),submittedAt:z.string().nullable()});
export type GuestEmailSettings=z.infer<typeof settings>;
export type GuestEmailInput=z.infer<typeof input>;
export type GuestEmailDelivery=z.infer<typeof delivery>;
export function parseGuestEmails(body:unknown,hotelId:string){const d=z.object({data:z.object({settings,deliveries:z.array(delivery).max(100)})}).parse(body).data;if(d.settings.hotelId!==hotelId)throw new Error('Email settings belong to another hotel.');if(d.deliveries.some(r=>(r.status==='submitted')!==(r.submittedAt!==null)||(r.kind==='rejected')!==(r.bookingId===null)))throw new Error('Invalid email delivery status.');return d;}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/online-booking-notifications');}
export async function getGuestEmails(hotelId:string){return parseGuestEmails(await getJson<unknown>(path(hotelId)),hotelId);}
export async function saveGuestEmailSettings(hotelId:string,draft:GuestEmailInput){const d=z.object({data:settings}).parse(await requestJson<unknown>(path(hotelId),{method:'PUT',body:input.parse(draft)})).data;if(d.hotelId!==hotelId||d.revision!==draft.revision+1)throw new Error('Unexpected notification settings revision. Reload settings.');return d;}
