import {describe,it,expect} from 'vitest';
import {parseConsolidatedBill} from './consolidatedBill';

function fixture(){
 const amounts={netRecordedChargesMinor:250000,staffConfirmedPaymentsMinor:250000,pendingReviewPaymentsMinor:0,
  verifiedPaymentsMinor:0,verifiedAllocatedMinor:0,verifiedRefundsMinor:0,unallocatedVerifiedDepositsMinor:0,
  remainingVerifiedAllocationMinor:250000,outstandingRecordedChargesMinor:0};
 const rooms=['10','11'].map((id,index)=>({
  bookingId:id,reference:'BK-'+id,roomNumber:'10'+index,roomTypeName:'Standard',status:'checked_in',
  checkIn:'2026-12-02',checkOut:'2026-12-03',isComplimentary:false,folioId:String(20+index),currency:'PHP',amounts:{...amounts},
  statement:{hotelId:'1',bookingId:id,folioId:String(20+index),currency:'PHP',charges:[],adjustments:[],
   payments:[{id:String(30+index),method:'cash',reference:'CB-'+index,amountMinor:250000,status:'staff_confirmed',verificationStatus:null}],
   refunds:[],allocations:[],blockers:[],canSignOff:false,signed:false,signedSnapshotIntegrity:true},
 }));
 return {data:{hotelId:'1',bookingId:'10',requestedBookingId:'11',groupId:'5',reference:'BK-10',roomCount:2,rooms,
  currencies:[{...amounts,currency:'PHP',netRecordedChargesMinor:500000,staffConfirmedPaymentsMinor:500000,remainingVerifiedAllocationMinor:500000}],
  complete:true,allFoliosSigned:false,allFoliosFinanciallyClear:false,
  receipts:[{receiptId:'40',reference:'CASH-QA',method:'cash',currency:'PHP',amountMinor:500000,actorName:'QA',createdAt:'2026-12-03 10:00:00',
   roomPayments:rooms.map((r,i)=>({bookingId:r.bookingId,folioId:r.folioId,paymentId:String(30+i),amountMinor:250000,status:'staff_confirmed',internalReference:'CB-'+i}))}],
  checkout:{financiallyEligible:true,rooms:rooms.map(r=>({bookingId:r.bookingId,reference:r.reference,financiallyEligible:true,reason:null as string|null}))}},
  meta:{readOnly:true,finalInvoice:false,postsTransactions:false,crossRoomAllocationPerformed:false}};
}

describe('consolidated bill integrity',()=>{
 it('accepts one original payment across two linked rooms',()=>expect(parseConsolidatedBill(fixture(),'1','11').receipts).toHaveLength(1));
 it('rejects another hotel',()=>expect(()=>parseConsolidatedBill(fixture(),'2','11')).toThrow());
 it('rejects a mismatched receipt total',()=>{const f=fixture();f.data.receipts[0].amountMinor=500001;expect(()=>parseConsolidatedBill(f,'1','11')).toThrow();});
 it('rejects a room allocation pointing to another payment',()=>{const f=fixture();f.data.receipts[0].roomPayments[0].paymentId='31';expect(()=>parseConsolidatedBill(f,'1','11')).toThrow();});
 it('retains live void status separately from original receipt',()=>{const f=fixture();f.data.rooms[0].statement.payments[0].status='voided';f.data.checkout.rooms[0].financiallyEligible=false;f.data.checkout.financiallyEligible=false;expect(parseConsolidatedBill(f,'1','11').rooms[0].statement?.payments[0].status).toBe('voided');});
 it('rejects readiness contradicting an unpaid room',()=>{const f=fixture();f.data.checkout.rooms[0].financiallyEligible=false;f.data.checkout.rooms[0].reason='Outstanding';expect(()=>parseConsolidatedBill(f,'1','11')).toThrow();});
 it('rejects duplicate checkout room rows',()=>{const f=fixture();f.data.checkout.rooms[1].bookingId='10';expect(()=>parseConsolidatedBill(f,'1','11')).toThrow();});
});
