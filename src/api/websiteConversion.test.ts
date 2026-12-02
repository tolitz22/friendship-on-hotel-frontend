import {describe,expect,it} from 'vitest';
import {parseWebsiteConversion} from './websiteConversion';
const data={hotelId:'1',from:'2026-12-01',to:'2026-12-02',trackingEnabled:true,retentionDays:400,rangeMayBePruned:false,
 sessions:2,availabilitySearches:1,roomSelections:1,checkoutSessions:1,submittedSessions:1,confirmedSessions:1,
 abandonedCheckoutSessions:0,sessionConversionRate:50,campaignsTruncated:false,campaigns:[{source:'facebook',medium:'social',campaign:'winter',sessions:2,confirmedSessions:1,conversionRate:50}]};
const parse=(value:unknown)=>parseWebsiteConversion(value,'1','2026-12-01','2026-12-02');
describe('website conversion',()=>{
 it('accepts a scoped conversion cohort',()=>expect(parse({data}).sessionConversionRate).toBe(50));
 it('rejects wrong hotel and invalid counts',()=>{
  expect(()=>parse({data:{...data,hotelId:'2'}})).toThrow();
  expect(()=>parse({data:{...data,confirmedSessions:2}})).toThrow();
 });
 it('does not turn missing session data into a zero conversion rate',()=>{
  const empty={...data,sessions:0,availabilitySearches:0,roomSelections:0,checkoutSessions:0,submittedSessions:0,confirmedSessions:0,campaigns:[],sessionConversionRate:null};
  expect(parse({data:empty}).sessionConversionRate).toBeNull();
  expect(()=>parse({data:{...empty,sessionConversionRate:0}})).toThrow();
 });
});
