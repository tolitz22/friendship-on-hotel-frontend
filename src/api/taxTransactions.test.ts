import {describe,it,expect} from 'vitest';
import {parseTaxTransactions,transactionCsv,type TaxTransactionFilter} from './taxTransactions';

const filter:TaxTransactionFilter={kind:'sales',from:'2026-11-01',to:'2026-11-30',classification:'vat_standard'};
const row=()=>({id:'12',businessDate:'2026-11-30',bookingId:'3',reference:'=1+1',stayDate:'2026-11-29',folioEntryId:'7',
 classification:'vat_standard',taxPolicyId:'2',priceMode:'exclusive',rateBps:1200,benefitKind:'none',
 grossMinor:280000,benefitCreditMinor:0,netMinor:250000,vatMinor:30000,payableMinor:280000,
 sourceJournalId:'10',vatJournalId:'11',benefitJournalId:null});
const fixture=()=>({data:{...filter,sourceType:null,date:null,nextAfter:null,exportComplete:false,currency:'PHP',rows:[row()]}});
describe('tax transaction drill-down',()=>{
 it('accepts the same classification and posting period',()=>expect(parseTaxTransactions(fixture(),filter).rows).toHaveLength(1));
 it('rejects transactions outside the report period',()=>{
  const d=fixture();d.data.rows[0].businessDate='2026-12-01';expect(()=>parseTaxTransactions(d,filter)).toThrow();
 });
 it('rejects incorrect tax arithmetic',()=>{
  const d=fixture();d.data.rows[0].vatMinor=1;expect(()=>parseTaxTransactions(d,filter)).toThrow();
 });
 it('rejects duplicate or stale cursor rows',()=>{
  const d=fixture();d.data.rows.push(row());expect(()=>parseTaxTransactions(d,filter)).toThrow();
  expect(()=>parseTaxTransactions(fixture(),filter,'12')).toThrow();
 });
 it('does not treat a paginated response as a complete export',()=>expect(()=>parseTaxTransactions(fixture(),filter,'',true)).toThrow());
 it('neutralizes spreadsheet formulas in booking references',()=>{
  const rows=parseTaxTransactions(fixture(),filter).rows;
  expect(transactionCsv(filter,rows)).toContain("\"'=1+1\"");
 });
});
