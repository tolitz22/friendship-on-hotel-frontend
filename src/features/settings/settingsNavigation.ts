
export const settingsGroups=[
 {label:'Property',items:[{id:'general',label:'General & branding'},{id:'rooms',label:'Rooms & floors'},{id:'policies',label:'Operating policies'}]},
 {label:'Website setup',items:[{id:'website:profile',label:'Property profile'},{id:'website:rooms',label:'Room listings'},{id:'website:booking',label:'Booking settings'},{id:'website:preview',label:'Booking preview'}]},
 {label:'Online bookings',items:[{id:'website:holds',label:'Online holds'},{id:'website:requests',label:'Booking requests'},{id:'website:cancellations',label:'Cancellation requests'},{id:'website:multi-room',label:'Multi-room requests'},{id:'website:payments',label:'Online payments'}]},
 {label:'Website pricing',items:[{id:'website:promotions',label:'Promotions'},{id:'website:inventory',label:'Inventory restrictions'},{id:'website:pricing-calendar',label:'Pricing calendar'}]},
] as const;
export type SettingsSection=typeof settingsGroups[number]['items'][number]['id'];
export type WebsiteSection=SettingsSection extends infer T?T extends `website:${infer S}`?S:never:never;
export function initialSettingsSection(requestId?:string,cancellationId?:string):SettingsSection{
 return cancellationId?'website:cancellations':requestId?'website:requests':'general';
}
export const settingsAccess:Partial<Record<SettingsSection,readonly string[]>>={
 general:['settings.general_edit','settings.branding'],
 rooms:['rooms.catalog_manage'],
 policies:['rates.calendar'],
 'website:profile':['settings.website_profile'],
 'website:rooms':['settings.website_rooms'],
};
export function canAccessSettingsSection(admin:boolean,permissions:readonly string[]|undefined,section:SettingsSection){
 return admin||settingsAccess[section]?.some(key=>permissions?.includes(key)===true)===true;
}
export function visibleSettingsGroups(admin:boolean,permissions?:readonly string[]){
 return admin?settingsGroups:settingsGroups.map(group=>({...group,items:group.items.filter(item=>canAccessSettingsSection(false,permissions,item.id))})).filter(group=>group.items.length>0);
}
export function hasSettingsAccess(admin:boolean,permissions?:readonly string[]){
 return visibleSettingsGroups(admin,permissions).length>0;
}
export function websiteSectionFor(section:SettingsSection):WebsiteSection|null{
 return section.startsWith('website:')?section.slice(8) as WebsiteSection:null;
}
