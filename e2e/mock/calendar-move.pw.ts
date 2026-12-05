import {test,expect,type Page} from '@playwright/test';

const origin='http://127.0.0.1:5174';
const start='2026-12-08',end='2026-12-10',target='2026-12-11',targetEnd='2026-12-13';
const permissions=['calendar.read','reservation.read','booking.extend','booking.assign_room'];
async function setup(page:Page,role='admin',{
 blockedDestination=false,
 firstCalendarResponse,
 owner=false,
}:{
 blockedDestination?:boolean;
 firstCalendarResponse?:Promise<void>;
 owner?:boolean;
}={}){
 const writes:Array<{method:string;path:string;body:Record<string,unknown>}>= [];
 let block:{id:string;roomId:string;checkIn:string;checkOut:string;reason:string}|null=blockedDestination
  ?{id:'41',roomId:'12',checkIn:target,checkOut:targetEnd,reason:'Fixture maintenance'}:null;
 let calendarRequests=0;
 let booking={id:'21',reference:'CAL-21',roomId:'11',checkIn:start,checkOut:end,status:'confirmed',guestName:'Calendar Guest',groupId:null,groupName:null,groupReference:null};
 await page.clock.setFixedTime(new Date('2026-12-07T04:00:00Z'));
 await page.addInitScript(()=>{sessionStorage.setItem('foh.staff.bearer.v1','calendar-test-token');sessionStorage.setItem('foh.staff.hotel.v1','1');});
 await page.route('**/api/v1/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname.replace('/api/v1',''),method=req.method();
  const reply=(data:unknown,status=200)=>route.fulfill({status,json:data});
  if(path==='/auth/me')return reply({data:{id:'1',name:'Calendar Staff',email:'calendar@example.test',hotels:[{id:'1',name:'Test Hotel',role,isOwner:owner,permissions}]}});
  if(path==='/hotels/1')return reply({data:{id:'1',name:'Test Hotel',timeZone:'Asia/Manila',currency:'PHP',address:null,contactEmail:null,contactPhone:null}});
  if(path==='/hotels/1/room-types')return reply({data:[{id:'5',hotelId:'1',name:'Standard',maxOccupancy:2}]});
  if(path==='/hotels/1/room-calendar'){
   calendarRequests++;
   if(firstCalendarResponse&&calendarRequests===1){
    await firstCalendarResponse;
    return reply({message:'Fixture calendar is temporarily unavailable'},503);
   }
   return reply({data:{hotelId:'1',start:url.searchParams.get('start'),end:url.searchParams.get('end'),focusedGroupId:null,
   rooms:[{id:'11',number:'101',floor:1,roomTypeId:'5',roomTypeName:'Standard'},{id:'12',number:'102',floor:1,roomTypeId:'5',roomTypeName:'Standard'}],
   bookings:[booking],blocks:block?[block]:[],unassignedBookings:0,unassignedGroupBookings:[],unassignedGroupTotal:0,unassignedGroupTruncated:false},
   meta:{page:1,perPage:30,total:2,totalPages:1,readOnly:true,checkoutDateExclusive:true,isActualPhysicalOccupancyEvidence:false}});
  }
  if(path==='/hotels/1/inventory-blocks'&&method==='POST'){
   const body=req.postDataJSON();
   writes.push({method,path,body});
   block={id:'41',roomId:body.roomId,checkIn:body.checkIn,checkOut:body.checkOut,reason:body.reason};
   return reply({data:{...block,active:true}},201);
  }
  if(path==='/hotels/1/inventory-blocks/41/release'&&method==='POST'&&block){
   writes.push({method,path,body:{}});
   const released=block;
   block=null;
   return reply({data:{...released,active:false}});
  }
  if(path==='/hotels/1/bookings/21/assign-room'&&method==='PATCH'){
   const body=req.postDataJSON();
   writes.push({method,path,body});
   booking={...booking,roomId:body.roomId};
   return reply({data:{bookingId:booking.id,roomId:booking.roomId,unchanged:false}});
  }
  if(path.endsWith('/calendar-move/preview')&&method==='POST'){
   const body=req.postDataJSON();writes.push({method,path,body});
   return reply({data:{id:'21',oldCheckIn:booking.checkIn,oldCheckOut:booking.checkOut,checkIn:body.checkIn,checkOut:body.checkOut,destinationRoomId:String(body.roomId),pricingMode:body.pricingMode,keepOriginalAvailable:true,currency:'PHP',originalRoomSubtotalMinor:200000,proposedRoomSubtotalMinor:240000,differenceMinor:40000,nightlyRates:[{date:body.checkIn,amountMinor:120000,source:'base'}],closedPeriodAffected:false,pricedSaveAvailable:true,reviewFingerprint:'a'.repeat(64),previewOnly:true,saved:false}});
  }
  if(path.endsWith('/calendar-move')&&method==='PATCH'){
   const body=req.postDataJSON();writes.push({method,path,body});
   booking={...booking,checkIn:body.checkIn,checkOut:body.checkOut,roomId:String(body.roomId)};
   return reply({data:{id:'21',checkIn:body.checkIn,checkOut:body.checkOut,saved:true,pricingRevisionId:'9'}});
  }
  if(method==='GET')return reply({data:[],meta:{page:1,total:0,perPage:30,totalPages:0}});
  return reply({message:'Unexpected mutation blocked by test'},403);
 });
 await page.goto(origin+'/room-calendar?date='+start);
 return writes;
}

test('desktop drag reviews before saving and cancel never writes',async({page},info)=>{
 test.skip(info.project.name.includes('mobile'),'Native HTML drag is desktop-only');
 const writes=await setup(page);
 const bar=page.getByRole('button',{name:/Open booking .* in room 101/});
 const destination=page.getByRole('button',{name:new RegExp('Room 102 on '+target)});
 await expect(bar).toBeVisible();
 await bar.dragTo(destination);
 const dialog=page.getByRole('dialog',{name:'Move booking',exact:true});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Confirm move'})).toBeEnabled();
 expect(writes.map(w=>w.method)).toEqual(['POST']);
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(dialog).not.toBeVisible();
 expect(writes.map(w=>w.method)).toEqual(['POST']);
 await bar.dragTo(destination);
 await dialog.getByRole('button',{name:'Confirm move'}).click();
 await expect(dialog).not.toBeVisible();
 expect(writes.at(-1)).toMatchObject({method:'PATCH',body:{checkIn:target,checkOut:targetEnd,roomId:'12',reviewFingerprint:'a'.repeat(64)}});
});

test('manual mobile or keyboard move requires explicit confirmation',async({page},info)=>{
 const writes=await setup(page);
 if(info.project.name.includes('mobile')){
  await page.getByRole('button',{name:'Move booking',exact:true}).click();
 }else{
  const bar=page.getByRole('button',{name:/Open booking .* in room 101/});
  await bar.focus();await bar.press('m');
 }
 const manual=page.getByRole('dialog',{name:'Choose booking destination'});
 await expect(manual).toBeVisible();
 await manual.getByLabel('New arrival').fill(target);
 await manual.getByLabel('Destination room').selectOption('12');
 await manual.getByRole('button',{name:'Review move'}).click();
 const dialog=page.getByRole('dialog',{name:'Move booking',exact:true});
 await expect(dialog.getByRole('button',{name:'Confirm move'})).toBeEnabled();
 expect(writes.map(w=>w.method)).toEqual(['POST']);
 await dialog.getByRole('button',{name:'Confirm move'}).click();
 await expect(dialog).not.toBeVisible();
 expect(writes.at(-1)).toMatchObject({method:'PATCH',body:{checkIn:target,checkOut:targetEnd,roomId:'12'}});
});

test('receptionist cannot review past dates using manual movement',async({page},info)=>{
 const writes=await setup(page,'front_desk');
 if(info.project.name.includes('mobile'))await page.getByRole('button',{name:'Move booking',exact:true}).click();
 else{const bar=page.getByRole('button',{name:/Open booking .* in room 101/});await bar.focus();await bar.press('m');}
 const manual=page.getByRole('dialog',{name:'Choose booking destination'});
 await manual.getByLabel('New arrival').fill('2026-12-06');
 await expect(manual.getByRole('button',{name:'Review move'})).toBeDisabled();
 expect(writes).toEqual([]);
});

test('creates and releases a date-specific block and refreshes the schedule',async({page},info)=>{
 const writes=await setup(page);
 const mobile=info.project.name.includes('mobile');
 if(mobile){
  await page.getByRole('article').filter({hasText:'Room 102'}).getByRole('button',{name:'Room actions'}).click();
 }else{
  await page.getByRole('button',{name:'Room 102 on '+start+': no assigned booking. View details'}).click({button:'right'});
 }
 await page.getByRole('group',{name:'Calendar actions'}).getByRole('button',{name:'Block room'}).click();
 const blockDialog=page.getByRole('dialog',{name:'Block room',exact:true});
 await blockDialog.getByLabel('Available again on').fill(end);
 await blockDialog.getByLabel('Reason').fill('Fixture maintenance');
 await blockDialog.getByRole('button',{name:'Block room',exact:true}).click();
 await expect(blockDialog).toBeHidden();
 expect(writes[0]).toEqual({method:'POST',path:'/hotels/1/inventory-blocks',body:{
  roomId:'12',checkIn:start,checkOut:end,reason:'Fixture maintenance',
 }});
 if(mobile){
  await page.getByRole('button',{name:'Actions for room 102 block'}).click();
 }else{
  await page.getByRole('button',{name:/Inspect maintenance Fixture maintenance in room 102/}).click({button:'right'});
 }
 await page.getByRole('group',{name:'Calendar actions'}).getByRole('button',{name:'Release block'}).click();
 const releaseDialog=page.getByRole('dialog',{name:'Release room block'});
 await releaseDialog.getByRole('button',{name:'Release block'}).click();
 await expect(releaseDialog).toBeHidden();
 await expect(page.getByText('Fixture maintenance',{exact:true})).toHaveCount(0);
 expect(writes.at(-1)).toMatchObject({method:'POST',path:'/hotels/1/inventory-blocks/41/release'});
});

test('room-only movement keeps the stay dates and bypasses price review',async({page},info)=>{
 const writes=await setup(page);
 if(info.project.name.includes('mobile')){
  await page.getByRole('button',{name:'Move booking',exact:true}).click();
 }else{
  await page.getByRole('button',{name:/Open booking .* in room 101/}).press('m');
 }
 const manual=page.getByRole('dialog',{name:'Choose booking destination'});
 await manual.getByLabel('Destination room').selectOption('12');
 await manual.getByRole('button',{name:'Review move'}).click();
 const dialog=page.getByRole('dialog',{name:'Move booking',exact:true});
 await expect(dialog.getByText('Room assignment only.',{exact:false})).toBeVisible();
 expect(writes).toEqual([]);
 await dialog.getByRole('button',{name:'Confirm move'}).click();
 await expect(dialog).toBeHidden();
 expect(writes).toEqual([{method:'PATCH',path:'/hotels/1/bookings/21/assign-room',body:{roomId:'12'}}]);
});

test('desktop booking tooltip dismisses on Escape and the bar opens booking details',async({page},info)=>{
 test.skip(info.project.name.includes('mobile'),'Hover presentation is desktop-only');
 await setup(page);
 const bar=page.getByRole('button',{name:/Open booking .* in room 101/});
 const tooltip=page.getByRole('tooltip');
 await bar.hover();
 await expect(tooltip).toContainText('CAL-21 · Confirmed');
 await expect(tooltip).toContainText('2 night(s)');
 await expect(bar).toHaveAttribute('aria-describedby','lrc-booking-tooltip');
 await page.keyboard.press('Escape');
 await expect(tooltip).toBeHidden();
 await bar.click();
 const detail=page.getByRole('dialog',{name:'Booking details'});
 await expect(detail).toBeVisible();
 await detail.getByRole('button',{name:'Close booking details'}).click();
 await expect(detail).toBeHidden();
});

test('an occupied destination is rejected before previewing or saving a move',async({page},info)=>{
 const writes=await setup(page,'admin',{blockedDestination:true});
 if(info.project.name.includes('mobile')){
  await page.getByRole('button',{name:'Move booking',exact:true}).click();
 }else{
  await page.getByRole('button',{name:/Open booking .* in room 101/}).press('m');
 }
 const manual=page.getByRole('dialog',{name:'Choose booking destination'});
 await manual.getByLabel('New arrival').fill(target);
 await manual.getByLabel('Destination room').selectOption('12');
 await manual.getByRole('button',{name:'Review move'}).click();
 await expect(page.getByRole('alert').filter({hasText:'The destination dates overlap another booking or room block.'})).toBeVisible();
 await expect(page.getByRole('dialog',{name:'Move booking',exact:true})).toBeHidden();
 expect(writes).toEqual([]);
});

test('Calendar shows loading, surfaces a failed fetch and retries',async({page})=>{
 let releaseResponse!:()=>void;
 const firstCalendarResponse=new Promise<void>(resolve=>{releaseResponse=resolve;});
 await setup(page,'admin',{firstCalendarResponse});
 const calendar=page.getByRole('region',{name:'Room inventory calendar'});
 try{
  await expect(calendar.getByText('Loading hotel records…')).toBeVisible();
 }finally{
  releaseResponse();
 }
 await expect(calendar.getByRole('alert').getByText('Hotel service temporarily unavailable')).toBeVisible();
 await calendar.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(calendar.getByText('Room 101',{exact:true})).toBeVisible();
});

test('a hotel owner can review a move to a past date',async({page},info)=>{
 const writes=await setup(page,'admin',{owner:true});
 if(info.project.name.includes('mobile')){
  await page.getByRole('button',{name:'Move booking',exact:true}).click();
 }else{
  await page.getByRole('button',{name:/Open booking .* in room 101/}).press('m');
 }
 const manual=page.getByRole('dialog',{name:'Choose booking destination'});
 await manual.getByLabel('New arrival').fill('2026-12-06');
 await expect(manual.getByRole('button',{name:'Review move'})).toBeEnabled();
 await manual.getByRole('button',{name:'Review move'}).click();
 await expect(page.getByRole('dialog',{name:'Move booking',exact:true}).getByRole('button',{name:'Confirm move'})).toBeEnabled();
 expect(writes.map(({method,body})=>({method,checkIn:body.checkIn}))).toEqual([{method:'POST',checkIn:'2026-12-06'}]);
});
