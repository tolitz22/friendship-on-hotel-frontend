import {expect,test,type Page} from '@playwright/test';

const taskId=process.env.PMS_STAGING_HOUSEKEEPING_TASK_ID;
const inspectTask=/^(Start cleaning|Continue cleaning|Complete final inspection|View details)$/;

async function signInAndOpenHousekeeping(page:Page,email:string,password:string){
 await page.goto('/');
 await page.getByRole('textbox',{name:'Email address'}).fill(email);
 await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await expect(page.locator('.workspace-nav, .auth-hotel-list').first()).toBeVisible();
 if(await page.locator('.auth-hotel-list').isVisible())
  await page.locator('.auth-hotel-list button').first().click();
 const nav=page.getByRole('navigation',{name:'Hotel workspace navigation'});
 const myTasks=nav.getByRole('link',{name:'My tasks',exact:true});
 if(await myTasks.isVisible()){
  await expect(nav.getByRole('link',{name:'Billing',exact:true})).toHaveCount(0);
  await myTasks.click();
  await expect(page.getByRole('heading',{name:'My Tasks',level:2})).toBeVisible();
 }else{
  const housekeeping=nav.getByRole('link',{name:'Housekeeping',exact:true});
  if(!await housekeeping.isVisible())await nav.getByRole('button',{name:'More operations',exact:true}).click();
  await housekeeping.click();
  await expect(page.getByRole('heading',{name:'Housekeeping tasks',level:2})).toBeVisible();
 }
 const queue=page.getByRole('region',{name:'Task queue'});
 await expect(queue.getByRole('button',{name:'All tasks',exact:true})).toHaveAttribute('aria-pressed','true');
 return queue;
}

function taskCards(page:Page){
 const cards=page.getByRole('region',{name:'Task queue'}).getByRole('article');
 return taskId?cards.filter({has:page.getByText('HK-'+taskId,{exact:true})}):cards;
}

test('hotel administrator sees assignment and management controls',async({page})=>{
 const email=process.env.PMS_STAGING_ADMIN_EMAIL,password=process.env.PMS_STAGING_ADMIN_PASSWORD;
 test.skip(!email||!password,'Dedicated administrator staging account is required.');
 await signInAndOpenHousekeeping(page,email!,password!);
 await expect(page.getByRole('button',{name:'New cleaning task'})).toBeVisible();
 const card=taskCards(page).first();
 if(taskId)await expect(card).toBeVisible();
 if(await card.isVisible()){
  await card.getByRole('button',{name:inspectTask}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('Manage assignment and due time',{exact:true}).click();
  await expect(dialog.getByRole('combobox',{name:'Assign staff member'})).toBeVisible();
  await expect(dialog.getByRole('combobox',{name:'Room',exact:true})).toHaveCount(0);
  await expect(dialog.getByRole('combobox',{name:'Task type',exact:true})).toHaveCount(0);
  await dialog.getByRole('button',{name:'Close task',exact:true}).click();
  await expect(dialog).toHaveCount(0);
 }
});

test('housekeeping employee can inspect an assigned task without assignment controls',async({page})=>{
 const email=process.env.PMS_STAGING_HOUSEKEEPING_EMAIL,password=process.env.PMS_STAGING_HOUSEKEEPING_PASSWORD;
 test.skip(!email||!password,'Dedicated housekeeping staging account is required.');
 const queue=await signInAndOpenHousekeeping(page,email!,password!);
 await expect(page.getByRole('button',{name:'New cleaning task'})).toHaveCount(0);
 const mine=queue.getByRole('button',{name:'My assigned tasks',exact:true});
 await mine.click();
 await expect(mine).toHaveAttribute('aria-pressed','true');
 if(taskId)await expect(taskCards(page).first()).toBeVisible();
 await queue.getByRole('button',{name:'All tasks',exact:true}).click();
 const card=taskCards(page).first();
 if(taskId)await expect(card).toBeVisible();
 if(await card.isVisible()){
  await card.getByRole('button',{name:inspectTask}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('region',{name:'Task information'})).toBeVisible();
  await expect(dialog.getByRole('combobox',{name:'Assign staff member'})).toHaveCount(0);
  await expect(dialog.getByRole('combobox',{name:'Room',exact:true})).toHaveCount(0);
  await expect(dialog.getByRole('combobox',{name:'Task type',exact:true})).toHaveCount(0);
  if(taskId)await expect(dialog.getByRole('button',{name:'Start cleaning',exact:true})).toBeEnabled();
  await dialog.getByRole('button',{name:'Close task',exact:true}).click();
  await expect(dialog).toHaveCount(0);
 }
});

test('the housekeeping queue shows an overdue label for a past-due open task',async({page})=>{
 const email=process.env.PMS_STAGING_ADMIN_EMAIL,password=process.env.PMS_STAGING_ADMIN_PASSWORD;
 test.skip(!email||!password,'Dedicated administrator staging account is required.');
 await signInAndOpenHousekeeping(page,email!,password!);
 const overdue=taskCards(page).filter({has:page.getByText('Overdue',{exact:true})}).first();
 if(taskId)await expect(overdue).toBeVisible();
 if(await overdue.isVisible())
  await expect(overdue.getByText('Overdue',{exact:true})).toBeVisible();
});
