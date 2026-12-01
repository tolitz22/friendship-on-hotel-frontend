import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const minor=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const payout=z.object({id:z.uuid(),providerPayoutId:z.string(),status:z.enum(['pending','posted','rejected']),grossMinor:minor,feeMinor:minor,netMinor:minor.positive(),providerDepositDate:z.iso.date(),bankDepositDate:z.iso.date(),bankReference:z.string(),statementReference:z.string(),statementSha256:z.string().regex(/^[a-f0-9]{64}$/),preparedBy:z.string(),reviewedBy:z.string().nullable(),reviewNote:z.string().nullable(),journalId:z.string().nullable(),paymentCount:z.number().int().positive()});
const metrics=z.object({receiptNetMinor:minor,postedPayoutMinor:minor,expectedClearingMinor:z.number().int(),ledgerClearingMinor:z.number().int(),differenceMinor:z.number().int(),reconciled:z.boolean()});
const response=z.object({data:z.object({hotelId:z.string(),enabled:z.boolean(),payouts:z.array(payout).max(100),metrics,issues:z.array(z.object({reason:z.string(),payoutId:z.string().optional()}))})});
export type LivePayout=z.infer<typeof payout>;
export type PayoutInput={providerPayoutId:string;bankNetMinor:number;bankDepositDate:string;bankReference:string;statementReference:string;statementSha256:string};
function checked(p:LivePayout){if(p.grossMinor-p.feeMinor!==p.netMinor||(p.status==='posted')!==(p.journalId!==null)||p.status!=='pending'&&(!p.reviewedBy||p.reviewedBy===p.preparedBy))throw new Error('Invalid payout evidence.');return p;}
export function parseLivePayouts(body:unknown,hotelId:string){const d=response.parse(body).data;if(d.hotelId!==hotelId)throw new Error('Payouts belong to another hotel.');d.payouts.forEach(checked);if(d.metrics.ledgerClearingMinor-d.metrics.expectedClearingMinor!==d.metrics.differenceMinor||d.metrics.receiptNetMinor-d.metrics.postedPayoutMinor!==d.metrics.expectedClearingMinor||d.metrics.reconciled!==(d.issues.length===0))throw new Error('Invalid clearing reconciliation.');return d;}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/online-booking-live-payouts');}
export async function getLivePayouts(hotelId:string){return parseLivePayouts(await getJson<unknown>(path(hotelId)),hotelId);}
export async function prepareLivePayout(hotelId:string,input:PayoutInput){return checked(z.object({data:payout}).parse(await requestJson<unknown>(path(hotelId),{method:'POST',body:input})).data);}
export async function reviewLivePayout(hotelId:string,id:string,decision:'post'|'reject',note:string){const p=checked(z.object({data:payout}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(id)+'/review',{method:'POST',body:{decision,note,bankEvidenceReviewed:decision==='post'}})).data);if(p.id!==id||p.status!==(decision==='post'?'posted':'rejected'))throw new Error('Unexpected payout decision.');return p;}
