import {performance} from 'node:perf_hooks';
import {expect,test,type Page} from '@playwright/test';

const frontend='http://127.0.0.1:5191';
const api='http://127.0.0.1:8204';

const workspaces=[
 {name:'Front Desk',path:'/front-desk',read:'/front-desk/manifest',
  rendered:(page:Page)=>page.getByText(/Synthetic Guest/).first()},
 {name:'Room Calendar',path:'/room-calendar',read:'/room-calendar',
  rendered:(page:Page)=>page.getByText('Room QA-001',{exact:true}).first()},
 {name:'Guest Billing',path:'/billing',read:'/finance/folios',
  rendered:(page:Page)=>page.getByRole('link',{name:/^Open folio for booking /}).first()},
 {name:'Cashier Shifts',path:'/cashier-shifts',read:'/cashier-shifts/current',
  rendered:(page:Page)=>page.getByLabel(/Opening cash in drawer/)},
 {name:'Daily Closing',path:'/night-audit',read:'/finance/business-day',
  rendered:(page:Page)=>page.getByText(/^Current business date: \d{4}-\d{2}-\d{2}/).first()},
];

test('measures interactive workspaces on a production build with real local data',async({browser})=>{
 test.skip(process.env.PMS_STAGING_URL!==frontend,'Use the isolated performance frontend on loopback port 5191.');
 test.setTimeout(150_000);
 const {FOH_QA_PAGE_EMAIL:email,FOH_QA_PAGE_PASSWORD:password,FOH_QA_PAGE_HOTEL:hotel}=process.env;
 if(!email||!password||!hotel||!/^\d+$/.test(hotel))throw new Error('Set the isolated performance account and property.');
 const repeats=process.env.FOH_QA_PAGE_SHORT_SAMPLE==='1'?1:3;
 const startedAt=new Date().toISOString();
 const samples:{width:number;run:number;workspace:string;apiMs:number;readyMs:number;startedAt:string;readyAt:string}[]=[];
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:844}});
  try{
   await context.route('**/api/v1/**',route=>new URL(route.request().url()).origin===api?route.continue():route.abort());
   const page=await context.newPage();
   page.setDefaultTimeout(12_000);
   await page.goto(frontend);
   await page.getByRole('textbox',{name:'Email address'}).fill(email);
   await page.getByLabel('Password',{exact:true}).fill(password);
   const profile=page.waitForResponse(response=>response.url()===api+'/api/v1/auth/me'&&response.ok());
   await page.getByRole('button',{name:'Sign in',exact:true}).click();
   expect((await (await profile).json()).data.hotels).toMatchObject([{id:hotel,name:'QA Load Property 01',role:'admin'}]);
   for(let run=1;run<=repeats;run++){
    for(const workspace of workspaces){
     await test.step(`${width}px ${workspace.name} navigation ${run}`,async()=>{
      const requestedAt=new Date().toISOString();
      const start=performance.now();
      const apiReady=page.waitForResponse(response=>{
       const url=new URL(response.url());
       return url.origin===api&&url.pathname===`/api/v1/hotels/${hotel}${workspace.read}`
        &&response.request().method()==='GET';
      }).then(async response=>{
       expect(response.status()).toBe(200);
       await response.finished();
       return Math.round(performance.now()-start);
      });
      await page.goto(frontend+workspace.path,{waitUntil:'domcontentloaded'});
      const apiMs=await apiReady;
      await expect(workspace.rendered(page)).toBeVisible();
      samples.push({width,run,workspace:workspace.name,apiMs,readyMs:Math.round(performance.now()-start),
       startedAt:requestedAt,readyAt:new Date().toISOString()});
     });
    }
   }
   const signOut=page.getByRole('button',{name:'Sign out',exact:true});
   if(!await signOut.isVisible())await page.locator('details.admin-profile > summary').click();
   await signOut.click();
   await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible();
  }finally{
   await context.close();
  }
 }
 console.log(JSON.stringify({startedAt,finishedAt:new Date().toISOString(),samples}));
});
