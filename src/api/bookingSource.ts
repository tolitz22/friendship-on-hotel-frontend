import {z} from 'zod';

export const staffBookingSourceSchema=z.enum(['direct','walk_in','phone','email','facebook','agoda','booking_com','airbnb','other']);
export const bookingSourceSchema=z.enum(['direct','walk_in','phone','email','facebook','agoda','booking_com','airbnb','other','website','unknown']);
export type StaffBookingSource=z.infer<typeof staffBookingSourceSchema>;
export type BookingSource=z.infer<typeof bookingSourceSchema>;
export const bookingSourceLabels:Record<BookingSource,string>={
 direct:'Direct (staff)',walk_in:'Walk-in',phone:'Phone',email:'Email',facebook:'Facebook',
 agoda:'Agoda',booking_com:'Booking.com',airbnb:'Airbnb',other:'Other',website:'Website',unknown:'Unknown',
};
export const staffBookingSources=staffBookingSourceSchema.options;
export const bookingSources=bookingSourceSchema.options;
export const bookingSourceLabel=(source?:BookingSource)=>bookingSourceLabels[source??'unknown'];
