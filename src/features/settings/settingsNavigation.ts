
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
export function visibleSettingsGroups(admin:boolean){
 return admin?settingsGroups:settingsGroups.slice(0,1);
}
export function websiteSectionFor(section:SettingsSection):WebsiteSection|null{
 return section.startsWith('website:')?section.slice(8) as WebsiteSection:null;
}
