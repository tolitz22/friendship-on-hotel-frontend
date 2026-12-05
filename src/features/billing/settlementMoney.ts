export function settlementMoney(value:number,currency:string){
 return currency==='PHP'
  ?new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(value/100)
  :value.toLocaleString()+' '+currency+' minor units';
}
