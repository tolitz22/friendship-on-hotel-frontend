import {describe,it,expect} from 'vitest';
import {parsePaymentPreview} from './consolidatedPayment';

function fixture(){
 return {data:{hotelId:'1',bookingId:'10',requestedBookingId:'11',currency:'PHP',amountMinor:350000,outstandingMinor:450000,
 rooms:[{bookingId:'10',folioId:'20',reference:'BK-A',outstandingMinor:200000,allocationMinor:200000},
 {bookingId:'11',folioId:'21',reference:'BK-B',outstandingMinor:250000,allocationMinor:150000}],
 canCollect:true,blockers:[] as string[],previewFingerprint:'a'.repeat(64)},
 meta:{collectionEnabled:true,shiftlessCashEnabled:true,readOnly:true,postsTransactions:false}};
}
describe('consolidated payment preview',()=>{
 it('accepts partial allocation across rooms',()=>expect(parsePaymentPreview(fixture(),'1','11',350000,'PHP').data.rooms).toHaveLength(2));
 it('rejects another hotel',()=>expect(()=>parsePaymentPreview(fixture(),'2','11',350000,'PHP')).toThrow());
 it('rejects another requested booking',()=>expect(()=>parsePaymentPreview(fixture(),'1','12',350000,'PHP')).toThrow());
 it('rejects mismatched amounts',()=>expect(()=>parsePaymentPreview(fixture(),'1','11',450000,'PHP')).toThrow());
 it('rejects overallocated room',()=>{const p=fixture();p.data.rooms[0].allocationMinor=210000;p.data.rooms[1].allocationMinor=140000;expect(()=>parsePaymentPreview(p,'1','11',350000,'PHP')).toThrow();});
 it('rejects missing allocation',()=>{const p=fixture();p.data.rooms[1].allocationMinor=0;expect(()=>parsePaymentPreview(p,'1','11',350000,'PHP')).toThrow();});
 it('rejects duplicate room allocation',()=>{const p=fixture();p.data.rooms[1].bookingId='10';expect(()=>parsePaymentPreview(p,'1','11',350000,'PHP')).toThrow();});
 it('rejects contradictory collection permission',()=>{const p=fixture();p.data.blockers=['Pending payment'];expect(()=>parsePaymentPreview(p,'1','11',350000,'PHP')).toThrow();});
});
