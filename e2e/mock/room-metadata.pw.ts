import {expect,test,type Page} from '@playwright/test';

async function setup(page:Page){
 const writes:Array<{method:string;body:Record<string,unknown>}>= [];
 let room={id:'11',hotelId:'1',number:'101',floor:1,roomTypeId:'5',roomTypeName:'Standard',maxOccupancy:2,notes:'Near elevator',areaSqm:24.5,color:'#509AF3',bedNamingStrategy:'letters',bedNames:['Bed A','Bed B']};
 await page.addInitScript(()=>{sessionStorage.setItem('foh.staff.bearer.v1','room-metadata-fixture');sessionStorage.setItem('foh.staff.hotel.v1','1');});
 await page.route('**/api/v1/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname.replace('/api/v1',''),method=req.method();
  const reply=(json:unknown,status=200)=>route.fulfill({json,status});
  if(url.origin!=='http://127.0.0.1:5174')return route.abort();
  if(path==='/auth/me')return reply({data:{id:'1',name:'Demo admin',email:'admin@example.test',hotels:[{id:'1',name:'Demo hotel',role:'admin'}]}});
  if(path==='/hotels/1/room-types')return reply({data:[{id:'5',hotelId:'1',name:'Standard',maxOccupancy:2}]});
  if(path==='/hotels/1/subscription-capacity'){
   const unlimited={used:1,limit:null,remaining:null,state:'unlimited'};
   return reply({data:{assigned:false,enforced:false,rooms:unlimited,staff:unlimited}});
  }
  if(path==='/hotels/1/rooms/rack')return reply({data:{
   hotelId:'1',hotelDate:'2026-12-05',enforcedAtCheckIn:true,allowedActions:{completeInspection:true},
   rooms:[{roomId:'11',roomNumber:'101',roomTypeName:'Standard',roomTypeId:'5',maxOccupancy:2,floor:1,
    occupancy:'vacant',cleaning:'checkout_cleaning',advisoryReady:false,inspectionStatus:null,inspectionId:null,
    readinessStatus:'needs_inspection',blockers:{activeInventoryBlockToday:false,activeRoomImpactMaintenance:false,latestTurnoverIncomplete:true,newTurnoverSinceInspection:false,unfinishedHousekeeping:true,newRoomWorkSinceInspection:false},
    openHousekeepingTaskId:'1',activeMaintenanceOrderId:null,activeInventoryBlockId:null,cleanedAt:null,inspectedAt:null,reviewedAt:null,currentStay:null,upcomingStay:null}],
   arrivals:[],summary:{totalRooms:1,pmsVacantRooms:1,pmsOccupiedRooms:0,arrivalsToday:0,departuresToday:0,roomsNeedingCleaning:1,legacyPendingInspections:0,activelyBlockedRooms:0}
  },meta:{page:1,perPage:100,total:1,totalPages:1,snapshotOnly:true,availabilityGuaranteed:false,physicalOccupancyVerified:false,financialSettlementVerified:false}});
  if(path==='/hotels/1/rooms'&&method==='GET')return reply({data:[room],meta:{page:1,perPage:100,total:1,totalPages:1}});
  if(path==='/hotels/1/rooms'&&method==='POST'){
   const body=req.postDataJSON();writes.push({method,body});return reply({data:{...room,...body,id:'12'}},201);
  }
  if(path==='/hotels/1/rooms/11'&&method==='PATCH'){
   const body=req.postDataJSON();writes.push({method,body});room={...room,...body};return reply({data:room});
  }
  return reply({message:'Outside isolated room metadata fixture'},404);
 });
 await page.goto('http://127.0.0.1:5174/rooms');
 return writes;
}

test('creates room with metadata and validates custom bed names',async({page})=>{
 const writes=await setup(page);
 await page.getByRole('button',{name:'Add room',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Create room',exact:true});
 await expect(dialog).toBeVisible();
 await dialog.getByLabel('Room name / number').fill('202');
 await dialog.getByLabel('Floor (optional)').fill('2');
 await dialog.getByLabel('Notes').fill('Window facing');
 await dialog.getByLabel('Area (m²)').fill('25.5');
 await dialog.getByRole('button',{name:'Room color #FF626B',exact:true}).click();
 await dialog.getByLabel('Room type').selectOption('5');
 await dialog.getByLabel('Number of beds').fill('2');
 await dialog.getByLabel('Naming strategy').selectOption('letters');
 await expect(dialog.locator('.room-meta-preview')).toContainText('Bed B');
 await dialog.getByLabel('Naming strategy').selectOption('custom');
 await dialog.getByLabel('Custom bed names').fill('Same,same');
 await dialog.getByRole('button',{name:'Create room',exact:true}).click();
 await expect(dialog.getByRole('alert').filter({hasText:'unique name'})).toBeVisible();
 expect(writes).toEqual([]);
 await dialog.getByLabel('Custom bed names').fill('Window bed, Door bed');
 await dialog.getByRole('button',{name:'Create room',exact:true}).click();
 await expect(dialog).toBeHidden();
 expect(writes).toEqual([{method:'POST',body:{roomTypeId:'5',number:'202',floor:2,notes:'Window facing',areaSqm:25.5,color:'#FF626B',bedNamingStrategy:'custom',bedNames:['Window bed','Door bed']}}]);
});

test('edit room loads saved metadata and color clearing preserves beds',async({page})=>{
 const writes=await setup(page);
 await page.locator('.rack-tile').first().click();
 // Wide desktop uses an inline region; smaller screens use a modal drawer.
 const inline=await page.evaluate(()=>window.matchMedia('(min-width: 1440px)').matches);
 const drawer=page.getByRole(inline?'region':'dialog',{name:'Room 101 details',exact:true});
 await expect(drawer).toBeVisible();
 await drawer.getByRole('button',{name:'Manage',exact:true}).click();
 await drawer.getByRole('button',{name:'Edit room details'}).click();
 const dialog=page.getByRole('dialog',{name:'Edit room',exact:true});
 await expect(dialog.getByLabel('Notes')).toHaveValue('Near elevator');
 await expect(dialog.getByLabel('Area (m²)')).toHaveValue('24.5');
 await expect(dialog.getByRole('button',{name:'Room color #509AF3',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(dialog.locator('.room-meta-preview')).toContainText('Bed B');
 await dialog.getByRole('button',{name:'No room color'}).click();
 await dialog.getByRole('button',{name:'Save changes'}).click();
 await expect(dialog).toBeHidden();
 expect(writes).toEqual([{method:'PATCH',body:{notes:'Near elevator',areaSqm:24.5,color:null}}]);
});
