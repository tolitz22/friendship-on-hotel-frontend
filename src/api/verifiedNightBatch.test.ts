import {describe,it,expect} from 'vitest';
import {parseBatchQueue} from './verifiedNightBatch';

const row=()=>({entryId:'11',bookingId:'3',reference:'BK-TEST',stayDate:'2026-12-01',
 grossMinor:280000,netMinor:250000,vatMinor:30000,assessmentId:null,preparedBy:null,reviewToken:'a'.repeat(64)});
const fixture=()=>({data:{enabled:true,businessDate:'2026-12-01',rows:[row()],nextAfter:null}});
describe('verified nightly batch queue',()=>{
 it('accepts a reconciled preparation candidate',()=>expect(parseBatchQueue(fixture(),'prepare').rows).toHaveLength(1));
 it('rejects a different business night',()=>{
  const q=fixture();q.data.rows[0].stayDate='2026-12-02';
  expect(()=>parseBatchQueue(q,'prepare')).toThrow();
 });
 it('rejects inconsistent VAT',()=>{
  const q=fixture();q.data.rows[0].vatMinor=0;
  expect(()=>parseBatchQueue(q,'prepare')).toThrow();
 });
 it('rejects duplicate charge identities',()=>{
  const q=fixture();q.data.rows.push(row());
  expect(()=>parseBatchQueue(q,'prepare')).toThrow();
 });
 it('rejects a preparation row in the approval queue',()=>expect(()=>parseBatchQueue(fixture(),'approve')).toThrow());
 it('accepts an inactive empty queue',()=>expect(parseBatchQueue({data:{enabled:false,businessDate:null,rows:[],nextAfter:null}},'prepare').enabled).toBe(false));
});
