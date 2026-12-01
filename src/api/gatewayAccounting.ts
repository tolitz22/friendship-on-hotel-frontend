import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const minor=z.number().int().nonnegative().max(100000000000);
const line=z.object({accountCode:z.string(),debitMinor:minor,creditMinor:minor});
const plan=z.array(line).max(3);
const payment=z.object({holdId:z.uuid(),paymentId:z.string().nullable(),status:z.enum(['test_paid','late_test_payment']),grossMinor:minor.positive(),feeMinor:minor.nullable(),netMinor:minor.nullable(),holdActive:z.boolean(),inPayout:z.boolean(),receiptLines:plan,allocationPreview:z.object({roomTotalMinor:minor,advanceMinor:minor,remainingRoomMinor:minor,lines:plan}).nullable(),blocker:z.string().nullable(),requiresRefundReview:z.boolean()});
const payout=z.object({id:z.uuid(),reference:z.string(),evidenceReference:z.string(),grossMinor:minor,feeMinor:minor,netMinor:minor.positive(),status:z.enum(['pending','matched','rejected']),preparedBy:z.string(),reviewedBy:z.string().nullable(),reviewNote:z.string().nullable(),holdIds:z.array(z.uuid()),lines:plan,ledgerPosted:z.literal(false)});
const schema=z.object({hotelId:z.string(),mode:z.literal('test'),ledgerPosted:z.literal(false),payments:z.array(payment).max(100),payouts:z.array(payout).max(100)});
export type GatewayPayment=z.infer<typeof payment>;
export type GatewayPayout=z.infer<typeof payout>;
export type GatewayLine=z.infer<typeof line>;
function balanced(lines:GatewayLine[]){return lines.length>=2&&lines.every(l=>(l.debitMinor>0)!==(l.creditMinor>0))&&lines.reduce((s,l)=>s+l.debitMinor-l.creditMinor,0)===0;}
function checkedPayout(p:GatewayPayout){if(p.grossMinor-p.feeMinor!==p.netMinor||!balanced(p.lines))throw new Error('Payout amounts do not reconcile.');return p;}
export function parseGatewayAccounting(body:unknown,hotelId:string){
 const data=z.object({data:schema}).parse(body).data;
 if(data.hotelId!==hotelId)throw new Error('Accounting belongs to another hotel.');
 for(const p of data.payments){if(p.receiptLines.length&&(!balanced(p.receiptLines)||p.feeMinor===null||p.netMinor===null||p.grossMinor-p.feeMinor!==p.netMinor))throw new Error('Invalid receipt plan.');const a=p.allocationPreview;if(a&&(!balanced(a.lines)||a.advanceMinor!==p.grossMinor||a.roomTotalMinor-a.advanceMinor!==a.remainingRoomMinor||p.requiresRefundReview))throw new Error('Invalid allocation plan.');}
 data.payouts.forEach(checkedPayout);return data;
}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/online-booking-gateway-accounting');}
export async function getGatewayAccounting(hotelId:string){return parseGatewayAccounting(await getJson<unknown>(path(hotelId)),hotelId);}
export async function prepareGatewayPayout(hotelId:string,input:{holdIds:string[];reference:string;evidenceReference:string;netMinor:number}){return checkedPayout(z.object({data:payout}).parse(await requestJson<unknown>(path(hotelId)+'/payouts',{method:'POST',body:input})).data);}
export async function reviewGatewayPayout(hotelId:string,id:string,decision:'match'|'reject',note:string){const result=checkedPayout(z.object({data:payout}).parse(await requestJson<unknown>(path(hotelId)+'/payouts/'+encodeURIComponent(id)+'/review',{method:'POST',body:{decision,note}})).data);if(result.id!==id||result.status!==(decision==='match'?'matched':'rejected'))throw new Error('Unexpected payout outcome.');return result;}
