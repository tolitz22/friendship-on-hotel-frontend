import {expect,test,type Page} from '@playwright/test';

type Scenario='empty'|'deposit'|'charge'|'extension';
async function fixture(page:Page,scenario:Scenario,role='admin'){
 await page.clock.setFixedTime(new Date('2026-12-03T04:00:00Z'));
 await page.addInitScript(()=>{
  sessionStorage.setItem('foh.staff.bearer.v1','comp-operations-fixture');
  sessionStorage.setItem('foh.staff.hotel.v1','1');
 });
 let checkoutWrites=0;
 let extensionWrites=0;
 let extensionRequests=0;
 const unexpectedWrites:string[]=[];
 let departed=false;
 let extended=false;
 const token='a'.repeat(64);
 await page.route('**/api/v1/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  const method=route.request().method();
  if(path.endsWith('/auth/me'))return route.fulfill({json:{data:{
   id:'1',name:'Synthetic staff',email:'staff@example.test',hotels:[{id:'1',name:'Client Demo fixture',role}],
  }}});
  if(path.endsWith('/reservation-records/2'))return route.fulfill({json:{data:{
   id:'2',hotelId:'1',reference:'COMP-QA-2',guestName:'Synthetic Guest',roomTypeId:'1',roomTypeName:'Standard',
   assignedRoomId:'1',assignedRoomNumber:'203',checkIn:'2026-12-02',
   checkOut:extended?'2026-12-04':'2026-12-03',lifecycleState:departed?'checked_out':'checked_in',
   isComplimentary:true,complimentaryReason:'Owner guest',complimentaryRoomValueMinor:extended?500000:250000,
   paymentPlan:{advanceMinor:0,advanceTiming:'check_in',securityMinor:scenario==='deposit'?100000:0},
  }}});
  if(path.endsWith('/bookings/2/room-group'))return route.fulfill({json:{data:null}});
  if(path.endsWith('/bookings/2/settlement-statement')){
   const charge=scenario==='charge'?30000:0;
   const deposit=scenario==='deposit'?100000:0;
   return route.fulfill({json:{data:{
    hotelId:'1',bookingId:'2',folioId:'2',reservationReference:'COMP-QA-2',checkIn:'2026-12-02',
    checkOut:extended?'2026-12-04':'2026-12-03',status:departed?'checked_out':'checked_in',currency:'PHP',
    charges:[],adjustments:charge?[{id:'1',kind:'debit',description:'Synthetic incidental charge',amountMinor:charge}]:[],
    payments:deposit?[{id:'1',method:'bank_transfer',reference:'COMP-QA-DEPOSIT',amountMinor:deposit,status:'staff_confirmed',verificationStatus:'verified',verificationId:'1',verificationPreparedBy:'1',evidenceKind:'bank_statement',evidenceReference:'COMP-QA-STATEMENT'}]:[],
    allocations:[],taxAllocations:[],refunds:[],verifiedRefundsMinor:0,
    netRecordedChargesMinor:charge,verifiedPaymentsMinor:deposit,verifiedAllocatedMinor:0,
    unallocatedVerifiedDepositsMinor:deposit,remainingMinor:charge,
    blockers:deposit?['Unallocated verified deposit remains; apply it or review a documented refund.']:charge?['Verified payment allocations do not equal recorded charges.']:[],
    canSignOff:!deposit&&!charge,signed:false,signedSnapshotIntegrity:true,signedSnapshotSha256:null,
    signedAt:null,signedBy:null,isTaxInvoice:false,bankOrGatewayApiVerified:false,
    paymentEvidenceIndependentlyReviewed:true,settlementWorkflowEnabled:true,
   }}});
  }
  if(path.endsWith('/bookings/2/extend-stay')&&method==='POST'){
   extensionRequests++;
   const body=route.request().postDataJSON();
   expect(body.checkOut).toBe('2026-12-04');
   const save=body.expectedQuoteToken!==undefined;
   if(save){
    extensionWrites++;
    expect(body.expectedQuoteToken).toBe(token);
    expect(body.expectedCheckOut).toBe('2026-12-03');
    extended=true;
   }
   return route.fulfill({json:{data:{
    checkOut:'2026-12-04',nights:1,nightlyMinor:0,subtotalMinor:0,currency:'PHP',
    isComplimentary:true,waivedRoomValueMinor:250000,quoteToken:token,saved:save,
   }}});
  }
  if(path.endsWith('/bookings/2/check-out')&&method==='POST'){
   checkoutWrites++;
   if(scenario!=='empty')return route.fulfill({status:409,json:{message:'Financial obligations unresolved'}});
   departed=true;
   return route.fulfill({json:{data:{id:'2',reference:'COMP-QA-2',status:'checked_out',assignedRoomId:'1'}}});
  }
  if(!['GET','HEAD','OPTIONS'].includes(method))unexpectedWrites.push(method+' '+path);
  return route.fulfill({status:404,json:{message:'Outside isolated complimentary operations fixture'}});
 });
 await page.goto('http://127.0.0.1:5174/reservations?booking=2');
 const booking=page.getByRole('dialog',{name:'Booking details'});
 await expect(booking.getByText('Complimentary reason: Owner guest')).toBeVisible();
 return {booking,checkoutWrites:()=>checkoutWrites,extensionWrites:()=>extensionWrites,extensionRequests:()=>extensionRequests,unexpectedWrites};
}

for(const scenario of ['empty','deposit','charge'] as const){
 test('complimentary checkout: '+scenario,async({page})=>{
  const f=await fixture(page,scenario);
  await f.booking.getByRole('button',{name:'Checkout',exact:true}).click();
  const bill=f.booking.getByRole('region',{name:'Guest bill and payment status'});
  await expect(bill.getByText('Complimentary accommodation (current room)')).toBeVisible();
  const confirm=f.booking.getByRole('checkbox',{name:'I confirm the guest has departed and I have reviewed the bill.'});
  const submit=f.booking.getByRole('button',{name:'Complete checkout',exact:true});
  await expect(submit).toBeDisabled();
  await confirm.check();
  if(scenario==='empty'){
   await expect(submit).toBeEnabled();
   await submit.click();
   await expect.poll(f.checkoutWrites).toBe(1);
   await expect(f.booking.getByRole('button',{name:/Booking status: Checked out/i})).toBeVisible();
   expect(f.checkoutWrites()).toBe(1);
  }else{
   await expect(bill).toContainText(scenario==='deposit'?'Unallocated verified deposit remains; apply it or review a documented refund.':'Verified payment allocations do not equal recorded charges.');
   if(scenario==='deposit')await expect(bill.getByText('Verified funds awaiting disposition',{exact:true}).locator('..')).toContainText('₱1,000.00');
   else await expect(bill.getByText('Other charges and adjustments',{exact:true}).locator('..')).toContainText('₱300.00');
   await expect(submit).toBeDisabled();
   expect(f.checkoutWrites()).toBe(0);
  }
  expect(f.unexpectedWrites).toEqual([]);
 });
}

test('admin must explicitly authorize the complimentary extension waiver',async({page})=>{
 const f=await fixture(page,'extension');
 await f.booking.getByRole('button',{name:'Extend stay',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Extend stay'});
 await modal.getByRole('button',{name:'Check availability and rate'}).click();
 await expect(modal.getByText('Complimentary waiver',{exact:true})).toBeVisible();
 const submit=modal.getByRole('button',{name:'Confirm extension'});
 await expect(modal.getByText('Additional room charges',{exact:true}).locator('..')).toContainText('₱0.00');
 await expect(submit).toBeDisabled();
 expect(f.extensionWrites()).toBe(0);
 await modal.getByRole('checkbox',{name:/I authorize the complimentary waiver/}).check();
 await submit.click();
 await expect.poll(f.extensionWrites).toBe(1);
 await expect(modal.getByText(/Stay extended/)).toBeVisible();
 await modal.getByRole('button',{name:'Done',exact:true}).click();
 await expect(modal).toBeHidden();
 expect(f.extensionRequests()).toBe(2);
 expect(f.unexpectedWrites).toEqual([]);
});

test('front desk cannot authorize an additional complimentary night',async({page})=>{
 const f=await fixture(page,'extension','front_desk');
 await expect(f.booking.getByRole('button',{name:'Extend stay',exact:true})).toBeDisabled();
 expect(f.extensionWrites()).toBe(0);
 expect(f.extensionRequests()).toBe(0);
 expect(f.unexpectedWrites).toEqual([]);
});
