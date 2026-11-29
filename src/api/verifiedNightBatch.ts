import {z} from 'zod';
import {getJson,requestJson} from './http';
import {readSession} from './session';

const id=z.string().regex(/^[1-9]\d*$/);
const minor=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const batchAction=z.enum(['prepare','approve','recognize']);
export type BatchAction=z.infer<typeof batchAction>;
const row=z.object({entryId:id,bookingId:id,reference:z.string(),stayDate:z.iso.date(),
 grossMinor:minor,netMinor:minor,vatMinor:minor,assessmentId:id.nullable(),preparedBy:id.nullable(),
 reviewToken:z.string().regex(/^[a-f0-9]{64}$/),
}).refine(r=>r.netMinor+r.vatMinor===r.grossMinor,'Room-night amounts do not reconcile.');
export type BatchRow=z.infer<typeof row>;
const queue=z.object({enabled:z.boolean(),businessDate:z.iso.date().nullable(),rows:z.array(row).max(25),nextAfter:id.nullable()});
export function parseBatchQueue(raw:unknown,action:BatchAction){
 const data=z.object({data:queue}).parse(raw).data;
 if((!data.enabled&&data.rows.length>0)||(data.enabled&&!data.businessDate)||
 new Set(data.rows.map(r=>r.entryId)).size!==data.rows.length||
 data.rows.some(r=>r.stayDate!==data.businessDate||(action==='prepare'?r.assessmentId!==null:r.assessmentId===null)))
 throw new Error('Nightly batch review does not match the current business date or action.');
 return data;
}
function path(hotelId:string){
 if(readSession().hotelId!==hotelId)throw new Error('Hotel selection changed.');
 return '/hotels/'+encodeURIComponent(hotelId)+'/finance/verified-night-batches';
}
export async function loadNightBatch(hotelId:string,action:BatchAction,after:string,signal?:AbortSignal){
 const raw=await getJson<unknown>(path(hotelId),{action,after:after||undefined},signal);
 path(hotelId);
 return parseBatchQueue(raw,action);
}
export async function executeNightBatch(hotelId:string,action:BatchAction,businessDate:string,rows:BatchRow[]){
 const raw=await requestJson<unknown>(path(hotelId),{method:'POST',body:{action,businessDate,acknowledged:true,
 items:rows.map(r=>({entryId:r.entryId,reviewToken:r.reviewToken}))}});
 path(hotelId);
 const data=z.object({data:z.object({action:batchAction,businessDate:z.iso.date(),processed:z.number().int(),
 results:z.array(z.object({entryId:id,assessmentId:id.optional(),journalId:id.optional()}))})}).parse(raw).data;
 const expected=new Set(rows.map(r=>r.entryId));
 if(data.action!==action||data.businessDate!==businessDate||data.processed!==rows.length||data.results.length!==rows.length||
 data.results.some(r=>!expected.delete(r.entryId)||(action==='recognize'?!r.journalId:!r.assessmentId)))
 throw new Error('Batch response could not be verified. Refresh before retrying.');
 return data;
}
