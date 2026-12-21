"use client";
import {useEffect,useRef,useState} from "react";
import type {Order,Site,Query} from "@/lib/orderReader";
const sites={widia:"WIDIA.TECH",trendeco:"TrendEco.eu",polmech:"POLMECH.TECH"};
const stores:Site[]=["widia","trendeco","polmech"];
type Row=Order&{site:Site};
function str(v:unknown){return typeof v==="string"||typeof v==="number"?String(v):""}
function money(n:number,c:string){return Number(n).toLocaleString("pl-PL",{minimumFractionDigits:2,maximumFractionDigits:2})+" "+str(c)}
function day(r:Row){return new Date(r.createdAt).toLocaleDateString("sv-SE",{timeZone:"Europe/Warsaw"})}
function group(rows:Row[]){
  const groups=new Map<string,Row[]>();
  for(const r of rows){
    const c=r.customer;
    const k=str(c.email).trim().toLowerCase()+"|"+str(c.phone).replace(/\D/g,"").replace(/^48(?=\d{9}$)/,"");
    const id=k==="|"?r.orderNumber:k;
    const v=groups.get(id)||[];v.push(r);groups.set(id,v);
  }
  return [...groups.values()];
}
function numberLink(phone:string){return "tel:"+str(phone).replace(/[^\d+]/g,"")}
function Card({r}:{r:Row}){
  const c=r.customer,s=r.shipping;
  return <details className="rounded-xl border border-zinc-200 bg-white p-4 [overflow-wrap:anywhere]">
    <summary className="cursor-pointer">
      <span className="text-sm text-zinc-600">{sites[r.site]} · {new Date(r.createdAt).toLocaleString("pl-PL",{timeZone:"Europe/Warsaw"})} {r.archive?" · Z archiwum e-mail":""}</span>
      <div className="mt-2 flex flex-wrap justify-between gap-2 font-bold"><span>{str(r.orderNumber)} · {str(c.name)}</span><span>{money(r.total,r.currency)}</span></div>
      <div className="mt-1 text-sm">{str(r.items[0]?.name)} {r.items.length>1?" + "+(r.items.length-1):""}</div>
    </summary>
    <div className="my-4 grid gap-4 border-y border-zinc-200 py-4 sm:grid-cols-2">
      <div><strong>Dane kupującego</strong><p>{str(c.name)}</p>
      <a className="underline" href={numberLink(c.phone)}>{str(c.phone)}</a><br/>
      <a className="underline" href={"mailto:"+encodeURIComponent(str(c.email)).replace("%40","@")}>{str(c.email)}</a>
      <p>{str(c.street)} {str(c.postalCode)} {str(c.city)}</p>
      {c.invoice||c.company||c.nip?<p>Faktura · {str(c.company)} · NIP {str(c.nip)}</p>:null}</div>
      <div><strong>Dostawa i płatność</strong>
      <p>{s?.method==="dpd_pickup"?"DPD Pickup · "+str(s.pickupCode)+" "+str(s.pickupName):r.archive?"Sprawdź dostawę w potwierdzeniu":"Kurier"}</p>
      <p>{s?.street?[s.street,s.postalCode,s.city].map(str).join(" "):!r.archive&&s?.method!=="dpd_pickup"?"Na adres kupującego":""}</p>
      <p>{r.payment==="cash_on_delivery"?"Za pobraniem":str(r.payment)} · Dostawa {money(r.shippingCost??0,r.currency)}</p></div>
    </div>
    {r.items.map((item,i)=><div className="mb-2 flex flex-wrap justify-between gap-2" key={i}>
    <span>{str(item?.name)} {item?.id?" · "+str(item.id):""}</span>
    <strong>{str(item?.quantity)} × {money(item?.unitPrice,r.currency)}</strong></div>)}
    {str(c.notes)&&<p className="mt-3 whitespace-pre-wrap rounded bg-amber-50 p-3">Uwagi · {str(c.notes)}</p>}
  </details>
}
export default function Orders(){
  const [rows,setRows]=useState<Row[]>([]);
  const [mode,setMode]=useState(false),[busy,setBusy]=useState(false),[open,setOpen]=useState(false);
  const [msg,setMsg]=useState(""),[warnings,setWarnings]=useState<string[]>([]);
  const [term,setTerm]=useState(""),[site,setSite]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState("");
  const [count,setCount]=useState(30);
  const input=useRef<HTMLInputElement>(null),run=useRef(0);
  function lock(){
    run.current++;setOpen(false);setRows([]);setMsg("");setBusy(false);setWarnings([]);setTerm("");setSite("");setFrom("");setTo("");
    if(input.current)input.current.value="";
  }
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>;
    function reset(){clearTimeout(timer);timer=setTimeout(lock,900000)}
    reset();window.addEventListener("pointerdown",reset);window.addEventListener("keydown",reset);window.addEventListener("pagehide",lock);
    return ()=>{run.current++;clearTimeout(timer);window.removeEventListener("pointerdown",reset);window.removeEventListener("keydown",reset);window.removeEventListener("pagehide",lock)}
  },[]);
  async function load(){
    const seq=++run.current,token=input.current?.value||"";
    const map=new Map<string,Row>();
    setBusy(true);setWarnings([]);setRows([]);setOpen(false);setCount(30);
    let logged=false;
    for(const archive of [false,true])for(const store of stores){
      let offset=0,after:string|undefined;
      while(seq===run.current){
        setMsg((archive?"Sprawdzam archiwum e-mail · ":"Pobieram zamówienia · ")+sites[store]);
        try{
          const q:Query={site:store,offset,after,archive};
          const res=await fetch("/api/admin/orders",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(q)});
          if(seq!==run.current)return;
          if(res.status===403||res.status===429){lock();setMsg(res.status===403?"Sprawdź klucz administratora.":"Spróbuj ponownie później.");return}
          if(!res.ok)throw Error();
          const data=await res.json();
          if(seq!==run.current)return;
          logged=true;setOpen(true);
          for(const row of data.rows as Order[]){
            if(!row.archive||!map.has(row.orderNumber))map.set(row.orderNumber,{...row,site:store});
          }
          setRows([...map.values()].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)));
          if(data.missing)setWarnings(w=>[...w,sites[store]+" · Niepełne wpisy: "+data.missing]);
          if(archive){
            if(!data.after)break;
            if(data.after===after)throw Error();
            after=data.after;
            await new Promise(resolve=>setTimeout(resolve,700));
          }else if(data.more)offset+=40;else break;
        }catch{
          if(seq!==run.current)return;
          setWarnings(w=>[...w,sites[store]+" · "+(archive?"Archiwum e-mail niedostępne lub niepełne. Sprawdź dostęp do odczytu w Resend.":"Baza zamówień niedostępna.")]);break;
        }
      }
      if(seq!==run.current)return;
      if(archive)await new Promise(resolve=>setTimeout(resolve,700));
    }
    if(seq===run.current){setBusy(false);setMsg(logged?"":"Nie udało się pobrać danych.")}
  }
  const query=term.toLowerCase().trim();
  const filtered=rows.filter(r=>(!site||r.site===site)&&(!from||day(r)>=from)&&(!to||day(r)<=to)&&
    (!query||JSON.stringify(r).toLowerCase().includes(query)||(/^\+?[\d -]+$/.test(query)&&str(r.customer.phone).replace(/\D/g,"").includes(query.replace(/\D/g,"")))));
  const groups=group(filtered);
  const field="min-w-0 rounded-lg border border-zinc-300 bg-white p-3";
  return <main className="mx-auto min-h-screen max-w-5xl bg-zinc-50 p-5 text-zinc-950 sm:p-8">
    <nav className="mb-6 flex justify-between"><a className="underline" href="/admin/opinie">← Moderacja opinii</a>{(busy||open)&&<button onClick={lock}>Wyloguj</button>}</nav>
    <h1 className="text-3xl font-bold">Zamówienia i klienci</h1>
    <p className="my-3 text-sm text-zinc-600">WIDIA.TECH · TrendEco.eu · POLMECH.TECH</p>
    <form className="my-5 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();load()}}>
      <input ref={input} hidden={open} className={field+" flex-1"} type="password" autoComplete="current-password" aria-label="Klucz administratora" placeholder="Klucz administratora WIDIA.TECH" required/>
      <button disabled={busy} className="rounded-lg bg-zinc-900 px-5 py-3 font-bold text-white disabled:opacity-60">{open?"Odśwież":"Pokaż zamówienia"}</button>
    </form>
    <p role="status">{msg}</p>
    {warnings.map((w,i)=><p key={i} className="my-1 bg-amber-100 p-2 text-sm">{w}</p>)}
    {open&&<>
      <div className="my-4 flex gap-2">{[false,true].map(m=><button key={String(m)} aria-pressed={mode===m} onClick={()=>{setMode(m);setCount(30)}} className={"rounded-lg px-4 py-2 font-semibold "+(mode===m?"bg-emerald-800 text-white":"bg-white")}>{m?"Klienci · "+groups.length:"Zamówienia · "+filtered.length}</button>)}</div>
      <div className="mb-4 grid gap-2 sm:grid-cols-2" onChange={()=>setCount(30)}>
        <input type="search" className={field} placeholder="Numer, klient, telefon, e-mail, NIP, produkt" aria-label="Szukaj" value={term} onChange={e=>setTerm(e.target.value)}/>
        <select className={field} aria-label="Sklep" value={site} onChange={e=>setSite(e.target.value)}><option value="">Wszystkie sklepy</option>{stores.map(s=><option key={s} value={s}>{sites[s]}</option>)}</select>
        <label>Od <input type="date" className={field} value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>Do <input type="date" className={field} value={to} onChange={e=>setTo(e.target.value)}/></label>
      </div>
      {mode&&<p className="mb-3 text-sm">Grupowanie według adresu e-mail i telefonu. Historia obejmuje wybrane filtry.</p>}
      <div className="grid gap-3">
        {!busy&&!filtered.length&&<p>Brak zamówień w pobranych danych dla tych filtrów.</p>}
        {mode?groups.slice(0,count).map(g=><details key={g[0].orderNumber} className="rounded-xl border bg-white p-4 [overflow-wrap:anywhere]">
          <summary className="cursor-pointer"><strong>{str(g[0].customer.name)} · {g.length} zam.</strong> · {str(g[0].customer.email)} · {str(g[0].customer.phone)}</summary>
          <div className="mt-3 grid gap-2">{g.map(r=><Card key={r.orderNumber} r={r}/>)}</div>
        </details>):filtered.slice(0,count).map(r=><Card key={r.orderNumber} r={r}/>)}
      </div>
      {(mode?groups.length:filtered.length)>count&&<button className="my-5 underline" onClick={()=>setCount(count+30)}>Pokaż kolejne</button>}
    </>}
  </main>
}
