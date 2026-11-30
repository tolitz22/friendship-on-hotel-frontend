import {useState} from 'react';
import {Building2,ChevronRight,LogOut,Search,X} from 'lucide-react';
import {useHotelAuth} from './AuthProvider';

function roleLabel(role:string){
 switch(role){
  case 'admin':return 'Administrator';
  case 'front_desk':return 'Front desk';
  case 'housekeeping':return 'Housekeeping';
  case 'maintenance':return 'Maintenance';
  default:return role.replace(/[_-]+/g,' ').replace(/^./,letter=>letter.toUpperCase());
 }
}

export function HotelChooser(){
 const {user,selectHotel,signOut,pending}=useHotelAuth();
 const [search,setSearch]=useState('');
 if(!user)return null;
 const count=user.hotels.length;
 const query=count>=6?search.trim().toLowerCase():'';
 const hotels=user.hotels.filter(h=>!query||h.name.toLowerCase().includes(query)||roleLabel(h.role).toLowerCase().includes(query));
 return <main className="flex min-h-screen min-h-dvh flex-col items-center justify-center bg-[var(--canvas)] px-5 py-8 text-[var(--text)] sm:px-8 sm:py-12">
  <div className="w-full max-w-[460px]">
   <header className="mb-7 flex flex-col items-center text-center">
    <span aria-hidden="true" className="mb-3 grid size-12 place-items-center rounded-xl bg-[#f28c00] text-lg font-extrabold text-[#222326]">FO</span>
    <p className="text-base font-semibold tracking-tight">Friendship On Hotel</p>
    <p className="mt-0.5 text-xs text-[var(--muted)]">Property management system</p>
   </header>
   <section aria-labelledby="property-heading" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
    <h1 id="property-heading" className="text-2xl font-semibold tracking-tight">Choose a property</h1>
    <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">Select a hotel to open your workspace.</p>
    {count>0?<div className="mt-6">
     <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-sm font-medium">Your properties</h2>
      <span className="text-xs text-[var(--muted)]">{count} {count===1?'property':'properties'}</span>
     </div>
     {count>=6&&<div className="relative mb-3">
      <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"/>
      <input type="search" aria-label="Search properties" placeholder="Search properties" value={search} onChange={event=>setSearch(event.target.value)} disabled={pending} className="min-h-11 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--canvas)] py-2 pl-10 pr-12 text-base text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] [&::-webkit-search-cancel-button]:hidden"/>
      {search&&<button type="button" aria-label="Clear property search" onClick={()=>setSearch('')} disabled={pending} className="absolute right-0 top-0 grid size-11 place-items-center rounded-lg text-[var(--muted)] hover:text-[var(--text)]"><X size={17} aria-hidden="true"/></button>}
     </div>}
     <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {hotels.map(h=><li key={h.id}>
       <button type="button" onClick={()=>selectHotel(h.id)} disabled={pending} className="group flex min-h-[76px] w-full min-w-0 items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--canvas)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--canvas)] text-[var(--muted)] group-hover:text-[var(--text)]"><Building2 size={21}/></span>
        <span className="min-w-0 flex-1">
         <span className="block break-words text-sm font-semibold leading-snug text-[var(--text)]">{h.name}</span>
         <span className="mt-1 block break-words text-xs leading-relaxed text-[var(--muted)]">{roleLabel(h.role)}</span>
        </span>
        <ChevronRight size={19} aria-hidden="true" className="shrink-0 text-[var(--muted)] group-hover:text-[var(--text)]"/>
       </button>
      </li>)}
     </ul>
     {hotels.length===0&&<p role="status" className="rounded-lg border border-dashed border-[var(--border)] p-4 text-center text-sm text-[var(--muted)]">No properties match your search.</p>}
    </div>:<div role="alert" className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-4 text-sm leading-relaxed">
     <p className="font-semibold">No properties assigned</p>
     <p className="mt-1 text-[var(--muted)]">Your account has no active hotel memberships. Contact your administrator.</p>
    </div>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-[var(--border)] pt-4">
     <div className="min-w-0 flex-1 basis-[150px]">
      <p className="text-xs text-[var(--muted)]">Signed in as</p>
      <p className="mt-0.5 break-words text-sm font-medium">{user.name||user.email}</p>
      {user.name&&<p className="break-all text-xs text-[var(--muted)]">{user.email}</p>}
     </div>
     <button type="button" onClick={()=>void signOut()} disabled={pending} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-[var(--muted)] hover:bg-[var(--canvas)] hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-60">
      <LogOut size={16} aria-hidden="true"/>{pending?'Signing out…':'Sign out'}
     </button>
    </div>
   </section>
   <footer className="mt-5 text-center text-xs leading-relaxed text-[var(--muted)]">Missing a property? Contact your hotel administrator.</footer>
  </div>
 </main>;
}
