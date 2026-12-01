type RatePlan={id:string;roomTypeId:string;name:string;active:boolean;nightlyMinor:number;currency:string};
type RoomType={id:string;name:string};

// These exact names were introduced by ClientDemoSeeder and can become
// misleading after a room type is renamed. Do not strip genuine custom names.
const legacyDemoName=/^(Standard|Deluxe|Family) Demo Rate$/i;
function isLegacy(plan:RatePlan){return legacyDemoName.test(plan.name.trim());}
function sameTypePlans(plan:RatePlan,plans:readonly RatePlan[]){
 return plans.filter(other=>other.active&&other.roomTypeId===plan.roomTypeId);
}
export function displayRatePlanName(plan:RatePlan,plans:readonly RatePlan[]):string{
 if(!isLegacy(plan))return plan.name;
 const peers=sameTypePlans(plan,plans);
 const ambiguous=peers.filter(other=>isLegacy(other)||other.name.trim().toLowerCase()==='base rate').length>1;
 return ambiguous?'Base rate (#'+plan.id+')':'Base rate';
}
export function displayRatePlanOption(plan:RatePlan,types:readonly RoomType[],plans:readonly RatePlan[]):string{
 const room=types.find(type=>type.id===plan.roomTypeId)?.name??'Room type #'+plan.roomTypeId;
 const peers=sameTypePlans(plan,plans);
 if(isLegacy(plan)&&peers.length<=1)return room;
 return room+' · '+displayRatePlanName(plan,plans);
}
