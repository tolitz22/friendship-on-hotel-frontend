import {describe,it,expect} from 'vitest';
import {parseGatewayAccounting} from './gatewayAccounting';
describe('gateway accounting',()=>{it('rejects real ledger outcomes and wrong tenant',()=>{const body={data:{hotelId:'2',mode:'test',ledgerPosted:false,payments:[],payouts:[]}};expect(parseGatewayAccounting(body,'2').payouts).toEqual([]);expect(()=>parseGatewayAccounting(body,'3')).toThrow(/another hotel/);expect(()=>parseGatewayAccounting({data:{...body.data,ledgerPosted:true}},'2')).toThrow();});});
