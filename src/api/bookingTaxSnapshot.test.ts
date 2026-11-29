import {describe,it,expect} from 'vitest';
import {parseBookingTaxSnapshot} from './bookingTaxSnapshot';

const fixture=()=>({data:{
 status:'available',capturedAt:'2026-11-30T00:00:00Z',
 snapshot:{
  version:1,scope:'original_booking',postingStatus:'not_posted',currency:'PHP',ratePlanId:'4',
  originalRoomSubtotalMinor:250000,originalNightlyRates:[{date:'2026-12-01',amountMinor:250000}],
  taxEstimate:{status:'available',previewOnly:true,currency:'PHP',baseMinor:223214,taxMinor:26786,totalMinor:250000,
   nights:[{date:'2026-12-01',policyId:'7',classification:'vat_standard',priceMode:'inclusive',rateBps:1200,
    enteredMinor:250000,baseMinor:223214,taxMinor:26786,totalMinor:250000}]},
 },
}});
describe('original booking tax snapshots',()=>{
 it('preserves the recorded original nightly breakdown',()=>{
  const result=parseBookingTaxSnapshot(fixture());
  expect(result?.snapshot.taxEstimate).toMatchObject({status:'available',taxMinor:26786,totalMinor:250000});
  expect(result?.treatments[0].classification).toBe('vat_standard');
 });
 it('does not invent a snapshot for a legacy booking',()=>{
  expect(parseBookingTaxSnapshot({data:null})).toBeNull();
 });
 it('keeps missing policy separate from zero VAT',()=>{
  const input=fixture();
  const result=parseBookingTaxSnapshot({data:{...input.data,status:'unavailable',snapshot:{
   ...input.data.snapshot,taxEstimate:{status:'unavailable',previewOnly:true,reason:'missing_policy',date:'2026-12-01'},
  }}});
  expect(result?.snapshot.taxEstimate).toEqual({status:'unavailable',previewOnly:true,reason:'missing_policy',date:'2026-12-01'});
 });
 it('rejects inconsistent totals',()=>{
  const input=fixture();input.data.snapshot.taxEstimate.taxMinor=0;
  expect(()=>parseBookingTaxSnapshot(input)).toThrow();
 });
 it('rejects a snapshot that claims posted charges',()=>{
  const input=fixture();input.data.snapshot.postingStatus='posted';
  expect(()=>parseBookingTaxSnapshot(input)).toThrow();
 });
 it('rejects an inconsistent original entered amount',()=>{
  const input=fixture();input.data.snapshot.taxEstimate.nights[0].enteredMinor=100;
  expect(()=>parseBookingTaxSnapshot(input)).toThrow();
 });
});
