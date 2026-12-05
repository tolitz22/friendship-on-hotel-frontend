import {expect,test,type Page} from '@playwright/test';

async function mockComplimentary(page:Page){
 await page.addInitScript(()=>{
  sessionStorage.setItem('foh.staff.bearer.v1','comp-fixture');
  sessionStorage.setItem('foh.staff.hotel.v1','1');
 });
 let mismatch=false;
 let legacy=false;
 await page.route('**/api/v1/**',async route=>{
  const url=new URL(route.request().url());
  const path=url.pathname;
  if(path.endsWith('/auth/me'))return route.fulfill({json:{data:{
   id:'1',name:'QA Admin',email:'qa@example.test',hotels:[{id:'1',name:'QA hotel',role:'admin'}],
  }}});
  const from=url.searchParams.get('from'),to=url.searchParams.get('to');
  if(path.endsWith('/reports/booking-channel-analytics'))return route.fulfill({json:{data:{
   hotelId:'1',from,to,currency:'PHP',
   channels:['direct','walk_in','website','ota','other','unknown'].map(channel=>({
    channel,bookings:0,cancelled:0,noShows:0,eligibleForValue:0,pricedBookings:0,bookingValueMinor:0,
    postedRoomRevenueMinor:0,cancellationRate:null,averageBookingValueMinor:null,revenueShare:null,
   })),sources:[],postedRoomRevenueMinor:0,unattributedRevenueMinor:0,
   website:{checkoutStarts:0,confirmedCheckouts:0,checkoutConversionRate:null,visitorConversionRate:null},
   ...(legacy?{}:{complimentary:{roomReservations:2,bookedRoomNights:3,checkedOutScheduledRoomNights:2,
    arrivalRoomReservations:1,arrivalCohortWaivedValueMinor:750000,arrivalCohortMissingValueCount:0}}),
  }}});
  if(path.endsWith('/reports/complimentary-authorizations')){
   expect(route.request().method()).toBe('GET');
   const current=Number(url.searchParams.get('page'));
   return route.fulfill({json:{data:{
    hotelId:mismatch?'999':'1',from,to,page:current,totalPages:2,total:26,
    rows:[{id:String(current),reference:'COMP-QA-'+current,status:current===1?'cancelled':'confirmed',
     guestName:'Synthetic Guest',roomNumber:'203',checkIn:'2026-12-01',checkOut:'2026-12-04',
     authorizedBy:'1',authorizerName:'Original Approver',authorizedAt:'2026-11-30 16:00:00',
     reason:'Owner guest',remarks:null,currentWaivedValueMinor:750000,currency:'PHP',
     extensions:current===1?[{id:'9',actorId:'2',actorName:'Extension Approver',note:'Additional waived value: 250000 minor units',createdAt:'2026-12-02 01:00:00'}]:[],
    }],
   }}});
  }
  return route.fulfill({status:404,json:{message:'Outside complimentary fixture'}});
 });
 return {mismatch:()=>{mismatch=true;},recover:()=>{mismatch=false;},legacy:()=>{legacy=true;}};
}

test('shows waived value separately, cancelled authorizations and extension approvers with pagination',async({page})=>{
 const fixture=await mockComplimentary(page);
 await page.goto('http://127.0.0.1:5174/reports');
 await page.getByRole('button',{name:'View Booking channel analytics report',exact:true}).click();
 const audit=page.getByRole('region',{name:'Complimentary authorization history'});
 await expect(page.getByText('Scheduled complimentary room nights',{exact:true})).toBeVisible();
 await expect(audit.getByRole('row',{name:/COMP-QA-1/})).toContainText('Original Approver');
 await expect(audit.getByRole('row',{name:/COMP-QA-1/})).toContainText('₱7,500.00');
 await expect(audit.getByRole('row',{name:/COMP-QA-1/})).toContainText(/cancelled/i);
 await audit.getByText('1 event(s)',{exact:true}).click();
 await expect(audit.getByText('Extension Approver',{exact:true})).toBeVisible();
 await audit.getByRole('button',{name:'Next',exact:true}).click();
 await expect(audit.getByText('Page 2 of 2')).toBeVisible();
 await expect(audit.getByRole('row',{name:/COMP-QA-2/})).toBeVisible();
 await expect(audit.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
 fixture.mismatch();
 await audit.getByRole('button',{name:'Refresh history'}).click();
 await expect(audit.getByRole('alert')).toBeVisible();
 await expect(audit.getByRole('table')).toHaveCount(0);
 fixture.recover();
 await audit.getByRole('button',{name:'Refresh history'}).click();
 await expect(audit.getByRole('row',{name:/COMP-QA-2/})).toBeVisible();
});

test('handles an older backend without displaying invented complimentary totals',async({page})=>{
 const fixture=await mockComplimentary(page);
 fixture.legacy();
 await page.goto('http://127.0.0.1:5174/reports');
 await page.getByRole('button',{name:'View Booking channel analytics report',exact:true}).click();
 await expect(page.getByText('Complimentary reporting is unavailable on the connected backend.')).toBeVisible();
 await expect(page.getByRole('region',{name:'Complimentary authorization history'})).toHaveCount(0);
});
