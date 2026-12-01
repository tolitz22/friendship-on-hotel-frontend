import {expect,test} from '@playwright/test';

const localApi='http://127.0.0.1:8186';
const hotelId=process.env.FOH_QA_CLOSING_HOTEL;
const run=process.env.FOH_QA_CLOSING_RUN;
const password=process.env.FOH_QA_CLOSING_PASSWORD;

test('manager resolves the drawer blocker, records review, and closes the exact business date',async({page})=>{
 test.skip(!hotelId&&!run&&!password,'Supply a dedicated local Daily Closing fixture to run this scenario.');
 expect(hotelId).toMatch(/^[1-9]\d*$/);
 expect(run).toMatch(/^[a-f0-9]{12}$/);
 expect(password).toBeTruthy();
 const apiBase=localApi+'/api/v1/hotels/'+hotelId;
 const post=(path:string)=>page.waitForResponse(response=>response.url()===apiBase+path&&response.request().method()==='POST');
 await page.route('**/api/v1/**',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==localApi)return route.abort();
  if(url.pathname.startsWith('/api/v1/hotels/')&&url.pathname.split('/')[4]!==hotelId)return route.abort();
  return route.continue();
 });
 await page.goto('/night-audit');
 await page.getByRole('textbox',{name:'Email address'}).fill('qa-closing-'+run+'@example.test');
 await page.getByLabel('Password',{exact:true}).fill(password!);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Daily Closing',level:2,exact:true})).toBeVisible();
 const property=await page.evaluate(async url=>{
  const response=await fetch(url,{credentials:'include',headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('Unable to verify the dedicated local closing fixture.');
  return (await response.json()).data.name;
 },apiBase);
 expect(property).toBe('QA-20261130-01 Closing '+run);

 await page.getByRole('button',{name:'Review yesterday',exact:true}).click();
 const date=page.getByLabel('Date to review');
 const businessDate=await date.inputValue();
 const followingDate=new Date(businessDate+'T00:00:00Z');
 followingDate.setUTCDate(followingDate.getUTCDate()+1);
 const nextDate=followingDate.toISOString().slice(0,10);
 const closePanel=page.getByRole('region',{name:'Financial business-date close'});
 const closeDay=closePanel.getByRole('button',{name:'Close business day',exact:true});
 await closePanel.getByRole('button',{name:'Set up business date'}).click();
 const initializing=post('/finance/business-day/initialize');
 await closePanel.getByRole('button',{name:'Confirm starting date'}).click();
 const initialized=await initializing;
 expect(initialized.status()).toBe(201);
 expect((await initialized.json()).data.businessDate).toBe(businessDate);

 await page.goto('/cashier-shifts');
 const drawer=page.getByRole('region',{name:'My cash drawer'});
 await drawer.getByLabel(/Opening cash in drawer/).fill('504.21');
 const opening=post('/cashier-shifts');
 await drawer.getByRole('button',{name:'Open my cashier shift'}).click();
 const opened=await opening;
 expect(opened.status()).toBe(201);
 const shiftId=(await opened.json()).data.id;

 await page.goto('/night-audit');
 await expect(date).toHaveValue(businessDate);
 await expect(closeDay).toHaveCount(0);
 const blocker=page.getByRole('region',{name:'Closing readiness'}).getByRole('link',{name:'Review shift #'+shiftId});
 await expect(blocker).toBeVisible();
 await blocker.click();
 await drawer.getByRole('button',{name:/End cashier shift/}).click();
 const count=page.getByRole('dialog',{name:'End cashier shift'});
 await count.getByLabel(/Actual cash counted/).fill('504.21');
 await count.getByRole('checkbox',{name:/I counted the physical cash/}).check();
 const counting=post('/cashier-shifts/'+shiftId+'/close');
 await count.getByRole('button',{name:'Submit count and end shift'}).click();
 const counted=await counting;
 expect(counted.status()).toBe(200);
 expect((await counted.json()).data).toMatchObject({status:'reconciled',varianceMinor:0});

 await page.goto('/night-audit');
 await expect(blocker).toHaveCount(0);
 await expect(closeDay).toHaveCount(0);
 const review=page.getByRole('region',{name:'Business-day manager review'});
 await review.getByLabel(/Manager's findings and follow-up/).fill('Synthetic drawer count matched the opening float.');
 const recordReview=review.getByRole('button',{name:'Record reviewed preflight'});
 await expect(recordReview).toBeDisabled();
 await review.getByRole('checkbox',{name:/I reviewed the listed exceptions/}).check();
 const reviewing=post('/night-audit/review');
 await recordReview.click();
 expect((await reviewing).status()).toBe(201);
 await expect(review.getByText('Preflight reviewed',{exact:true})).toBeVisible();
 const exactDate=closePanel.getByLabel('Type '+businessDate+' to confirm the exact date');
 await exactDate.fill(nextDate);
 await closePanel.getByRole('checkbox',{name:/I verified the manager review/}).check();
 await expect(closeDay).toBeDisabled();
 await exactDate.fill(businessDate);
 const closing=post('/finance/business-day/close');
 await closeDay.click();
 const closed=await closing;
 expect(closed.status()).toBe(200);
 expect((await closed.json()).data).toMatchObject({closedBusinessDate:businessDate,nextBusinessDate:nextDate,
  reconciliationSnapshot:{journal_count:0,debits_minor:0,credits_minor:0}});
 await expect(closePanel.getByText('Closed '+businessDate+'. New business date: '+nextDate+'.')).toBeVisible();
 await expect(date).toHaveValue(businessDate);
 await page.getByRole('button',{name:'Review current business date'}).first().click();
 await expect(date).toHaveValue(nextDate);
});
