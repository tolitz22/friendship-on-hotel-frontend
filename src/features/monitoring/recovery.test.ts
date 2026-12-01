import {describe,expect,it} from 'vitest';
import {monitoringFailureLabel,recoveryDelay,shouldRecover} from './recovery';
import type {MonitoringSnapshot} from '../../api/platformMonitoring';
const sample:MonitoringSnapshot={state:'unavailable',minutes:60,sampleLimit:500,sampleSize:0,limitReached:false,observedAt:'2026-12-01T12:00:00Z',events:[]};
describe('monitoring recovery',()=>{
 it('backs off and caps polling at two minutes',()=>{
  expect([0,1,2,10].map(recoveryDelay)).toEqual([30000,60000,120000,120000]);
 });
 it('retries transient failures and never retries authentication or configuration failures',()=>{
  expect(shouldRecover({...sample,reason:'upstream_unavailable',stale:true})).toBe(true);
  expect(shouldRecover({...sample,reason:'connection_failed'})).toBe(true);
  expect(shouldRecover({...sample,reason:'upstream_rate_limited'})).toBe(true);
  expect(shouldRecover({...sample,reason:'authentication_failed'})).toBe(false);
  expect(shouldRecover({...sample,reason:'permission_denied'})).toBe(false);
  expect(shouldRecover({...sample,state:'not_configured'})).toBe(false);
  expect(shouldRecover({...sample,state:'ready'})).toBe(false);
 });
 it('uses fixed safe diagnostics',()=>{
  expect(monitoringFailureLabel({...sample,reason:'upstream_unavailable'})).toContain('temporarily unavailable');
  expect(monitoringFailureLabel({...sample,reason:'datasource_not_found'})).toContain('UID');
 });
});
