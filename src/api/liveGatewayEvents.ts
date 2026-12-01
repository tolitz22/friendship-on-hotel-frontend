import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const event=z.object({id:z.uuid(),eventType:z.string(),resourceId:z.string(),paymentId:z.string().nullable(),payoutId:z.string().nullable(),status:z.enum(['queued','processing','retry','processed','needs_review']),attempts:z.number().int().min(0).max(8),outcome:z.string().nullable(),receivedAt:z.string(),ledgerPosted:z.literal(false)});
const schema=z.object({data:z.object({hotelId:z.string(),intakeEnabled:z.boolean(),workerEnabled:z.boolean(),events:z.array(event).max(100)})});
export type GatewayEvent=z.infer<typeof event>;
export function parseGatewayEvents(body:unknown,hotelId:string){const d=schema.parse(body).data;if(d.hotelId!==hotelId)throw new Error('Events belong to another hotel.');return d;}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/online-booking-live-events');}
export async function getGatewayEvents(hotelId:string){return parseGatewayEvents(await getJson<unknown>(path(hotelId)),hotelId);}
export async function retryGatewayEvent(hotelId:string,id:string){const r=z.object({data:event}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(id)+'/retry',{method:'POST',body:{}})).data;if(r.id!==id||r.status!=='queued')throw new Error('Unexpected retry response.');return r;}
