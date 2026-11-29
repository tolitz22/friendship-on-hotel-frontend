import {describe,it,expect} from 'vitest';
import {validateExtensionTaxQuote} from './StayExtensionModal';

const quote=()=>({
 checkOut:'2026-12-03',nights:2,nightlyMinor:250000,subtotalMinor:560000,currency:'PHP',saved:false,
 taxChargePlan:{activationStatus:'active' as const,writesEnabled:true as const,requiresReview:true as const,
 reviewToken:'a'.repeat(64),plan:{currency:'PHP',originalRoomSubtotalMinor:500000,netMinor:500000,vatMinor:60000,grossMinor:560000,
 roomNightCharges:['2026-12-01','2026-12-02'].map(date=>({date,enteredMinor:250000,baseMinor:250000,taxMinor:30000,amountMinor:280000}))}},
});
describe('extension tax review',()=>{
 it('accepts the gross charge for each added night',()=>expect(()=>validateExtensionTaxQuote(quote(),'2026-12-01')).not.toThrow());
 it('rejects mismatched dates',()=>expect(()=>validateExtensionTaxQuote(quote(),'2026-12-02')).toThrow());
 it('rejects inconsistent VAT',()=>{
  const q=quote();q.taxChargePlan.plan.vatMinor=0;
  expect(()=>validateExtensionTaxQuote(q,'2026-12-01')).toThrow();
 });
 it('rejects a changed entered rate',()=>{
  const q=quote();q.nightlyMinor=240000;
  expect(()=>validateExtensionTaxQuote(q,'2026-12-01')).toThrow();
 });
 it('preserves legacy extension behavior without a tax charge plan',()=>{
  const q=quote();
  expect(()=>validateExtensionTaxQuote({...q,taxChargePlan:undefined,subtotalMinor:500000},'2026-12-01')).not.toThrow();
 });
});
