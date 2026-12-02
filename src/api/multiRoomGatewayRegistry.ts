import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const amount=z.number().int().nonnegative().max(100000000000);
const room=z.object({roomTypeId:z.string(),roomName:z.string(),adults:z.number().int(),children:z.number().int(),roomTotalMinor:amount,taxMinor:amount,advanceMinor:amount,securityDepositMinor:amount});
const attempt=z.object({id:z.uuid(),reference:z.string(),status:z.enum(['creating','creation_unknown','active','review_required','expired','test_verified','late_test_payment']),mode:z.literal('test'),currency:z.literal('PHP'),grossMinor:amount,rooms:z.array(room).min(2).max(4),expiresAt:z.iso.datetime({offset:true}),providerSessionId:z.string().nullable(),providerPaymentId:z.string().nullable(),feeMinor:amount.nullable(),netMinor:amount.nullable(),checkoutUrl:z.string().nullable(),exceptionCode:z.string().nullable(),providerVerified:z.boolean(),allocationCount:z.number().int().nonnegative(),inventoryHeld:z.literal(false),journalPosted:z.literal(false),bookingCreated:z.literal(false)});
export type GatewayAttempt=z.infer<typeof attempt>;
export type GatewayAttemptInput={requestKey:string;checkIn:string;checkOut:string;rooms:{roomTypeId:string;adults:number;children:number}[];acceptTestOnly:true};
function validate(a:GatewayAttempt){
 const verified=['test_verified','late_test_payment'].includes(a.status);
 if(a.grossMinor<100||a.rooms.some(r=>r.advanceMinor>r.roomTotalMinor||r.taxMinor>r.roomTotalMinor)||a.rooms.reduce((s,r)=>s+r.advanceMinor,0)!==a.grossMinor||a.providerVerified!==verified||a.allocationCount!==(verified?a.rooms.length:0)||verified&&(!a.providerSessionId||!a.providerPaymentId||a.feeMinor===null||a.netMinor===null||a.feeMinor+a.netMinor!==a.grossMinor)||!verified&&(a.providerPaymentId!==null||a.feeMinor!==null||a.netMinor!==null))throw new Error('Invalid test receipt or allocation totals.');
 if(a.checkoutUrl!==null){const u=new URL(a.checkoutUrl);if(a.status!=='active'||u.protocol!=='https:'||u.hostname!=='checkout.paymongo.com'||u.username||u.password)throw new Error('Invalid test checkout URL.');}
 return a;
}
export function parseGatewayRegistry(body:unknown,hotelId:string){
 const {data}=z.object({data:z.object({hotelId:z.string(),enabled:z.boolean(),attempts:z.array(attempt).max(100)})}).parse(body);
 if(data.hotelId!==hotelId)throw new Error('Wrong hotel registry.');
 data.attempts.forEach(validate);return data;
}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/website-multi-room/gateway-attempts');}
export async function getGatewayRegistry(hotelId:string){return parseGatewayRegistry(await getJson<unknown>(path(hotelId)),hotelId);}
export async function createGatewayAttempt(hotelId:string,input:GatewayAttemptInput){
 const {data}=z.object({data:attempt}).parse(await requestJson<unknown>(path(hotelId),{method:'POST',body:input}));
 const a=validate(data);if(a.rooms.length!==input.rooms.length||a.rooms.some((r,i)=>r.roomTypeId!==input.rooms[i].roomTypeId||r.adults!==input.rooms[i].adults||r.children!==input.rooms[i].children))throw new Error('Test checkout does not match request. Review registry before retrying.');return a;
}
export async function reconcileGatewayAttempt(hotelId:string,id:string,recoverySessionId?:string){
 const {data}=z.object({data:attempt}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(id)+'/reconcile',{method:'POST',body:recoverySessionId?{recoverySessionId}:{}}));
 if(data.id!==id)throw new Error('Wrong gateway attempt.');return validate(data);
}
