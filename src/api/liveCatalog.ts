import {getJson,requestJson} from './http';
import {hotelPath} from './session';
import type {CollectionResponse,Id,ItemResponse} from './types';

export interface LiveProperty{
 id:Id;name:string;address:string|null;contactEmail:string|null;contactPhone:string|null;
 timeZone:string;currency:string;
 requireIndependentPaymentReview?:boolean;
}
export type RoomKind='private'|'shared';
export interface LiveRoomType{id:Id;hotelId:Id;name:string;maxOccupancy:number;roomKind?:RoomKind;baseOccupancy?:number;photoHash?:string|null;baseRateId?:string|null;baseNightlyMinor?:number|null;}
export type BedNamingStrategy='numbers'|'letters'|'custom';
export interface RoomMetadata{notes?:string|null;areaSqm?:number|null;color?:string|null;bedNamingStrategy?:BedNamingStrategy|null;bedNames?:string[]|null;}
export interface LiveRoom extends RoomMetadata{id:Id;hotelId:Id;number:string;floor:number|null;roomTypeId:Id;roomTypeName:string;maxOccupancy:number;}
export interface LiveCatalogSummary{
 hotelId:Id;totalRooms:number;totalRoomTypes:number;
 roomTypes:Array<{id:Id;name:string;maxOccupancy:number;roomCount:number}>;
 floors:Array<{number:number|null;roomCount:number}>;
}
export type LiveCatalogSummaryResponse={data:LiveCatalogSummary;meta:{isAvailability:false;isOccupancy:false;scope:string}};
export type LiveRoomFilters={page?:number;perPage?:number;floor?:number;search?:string};

export const getLiveProperty=()=>getJson<ItemResponse<LiveProperty>>(hotelPath(''));
export interface UpdateHotelProfileInput{
 name:string;address:string|null;contactEmail:string|null;contactPhone:string|null;
 requireIndependentPaymentReview?:boolean;
}
export const updateLiveProperty=(body:UpdateHotelProfileInput)=>
 requestJson<ItemResponse<LiveProperty>>(hotelPath(''),{method:'PATCH',body});

export const getLiveRoomTypes=()=>getJson<{data:LiveRoomType[]}>(hotelPath('/room-types'));
export const getLiveRooms=(filters:LiveRoomFilters={})=>getJson<CollectionResponse<LiveRoom>>(
 hotelPath('/rooms'),{page:filters.page,per_page:filters.perPage,floor:filters.floor,search:filters.search});
export const getLiveCatalogSummary=()=>getJson<LiveCatalogSummaryResponse>(hotelPath('/catalog-summary'));

export interface CreateRoomTypeInput{name:string;maxOccupancy:number;roomKind?:RoomKind;baseOccupancy?:number;baseNightlyMinor?:number;photo?:string|null;}
export interface CreateRoomInput extends RoomMetadata{roomTypeId:string;number:string;floor:number|null;}
export const createLiveRoomType=(body:CreateRoomTypeInput)=>requestJson<ItemResponse<LiveRoomType>>(
 hotelPath('/room-types'),{method:'POST',body});
export const createLiveRoom=(body:CreateRoomInput)=>requestJson<ItemResponse<LiveRoom>>(
 hotelPath('/rooms'),{method:'POST',body});

export type UpdateRoomInput=Partial<CreateRoomInput>;
export type UpdateRoomTypeInput=Partial<{name:string;maxOccupancy:number;roomKind:RoomKind;baseOccupancy:number;photo:string|null;baseRateId:string;baseNightlyMinor:number;expectedNightlyMinor:number}>;
export interface CatalogAuditEvent{
 id:string;subjectType:'room'|'room_type';subjectId:string;actorId:string;actorName?:string|null;
 before:Record<string,string|number|null>;after:Record<string,string|number|null>;createdAt:string;
}
export const updateLiveRoom=(id:string,body:UpdateRoomInput)=>requestJson<ItemResponse<LiveRoom>>(
 hotelPath('/rooms/'+encodeURIComponent(id)),{method:'PATCH',body});
export const updateLiveRoomType=(id:string,body:UpdateRoomTypeInput)=>requestJson<ItemResponse<LiveRoomType>>(
 hotelPath('/room-types/'+encodeURIComponent(id)),{method:'PATCH',body});
export const getCatalogAudit=(subjectType:'room'|'room_type',subjectId:string)=>
 getJson<CollectionResponse<CatalogAuditEvent>>(hotelPath('/catalog-audit'),{subjectType,subjectId,per_page:20});
