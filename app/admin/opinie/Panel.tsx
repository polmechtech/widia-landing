"use client";
import {useState,useRef} from "react";
import type {Review} from "../../../lib/productReviews";
export default function Panel(){
  const pass=useRef<HTMLInputElement>(null);
  const [rows,setRows]=useState<Review[]>([]);
  const [published,setPublished]=useState(false);
  const [msg,setMsg]=useState("");
  const [busy,setBusy]=useState(false);
  async function run(action:string,r?:Review){
    setBusy(true);setMsg("");
    try{
      const res=await fetch("/api/opinie",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+pass.current?.value},
        body:JSON.stringify({action,id:r?.id,site:r?.site,sku:r?.sku})});
      if(!res.ok){setMsg(res.status===403?"Sprawdź klucz administratora.":"Nie udało się wykonać operacji. Odśwież listę.");return;}
      if(action==="list"){
        const data=await res.json();setPublished(false);setRows(data);setMsg("Oczekujące: "+data.length);
      }else{
        setRows(old=>old.filter(x=>x.id!==r?.id));setMsg("Zapisano. Aktualizacja strony może potrwać kilka minut.");
      }
    }catch{setMsg("Błąd połączenia.");}finally{setBusy(false);}
  }
  async function show(url:string){
    try{
      const u=new URL(url),sku=u.pathname.split("-").pop()||"";
      const res=await fetch("/api/opinie?"+new URLSearchParams({site:u.hostname,sku}));
      if(!res.ok)throw Error();
      const data=await res.json();setRows(data);setPublished(true);setMsg("Opublikowane: "+data.length);
    }catch{setMsg("Sprawdź adres produktu lub spróbuj ponownie.");}
  }
  return <main className="mx-auto min-h-screen max-w-3xl bg-white p-6 text-zinc-950">
    <a className="mb-5 inline-block rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white" href="/admin/zamowienia">Zamówienia i klienci →</a><h1 className="text-3xl font-bold">Moderacja opinii</h1>
    <p className="my-4">Sprawdź produkt i treść. Publikuj również krytyczne opinie. Odrzucaj spam, dane kontaktowe i wpisy niezwiązane z produktem.</p>
    <form onSubmit={e=>{e.preventDefault();run("list")}}>
      <input type="password" ref={pass} required placeholder="Klucz administratora WIDIA.TECH" className="w-full rounded border p-3"/>
      <button disabled={busy} className="my-3 rounded bg-black p-3 text-white">Pokaż oczekujące</button>
    </form>
    <form onSubmit={e=>{e.preventDefault();show(String(new FormData(e.currentTarget).get("url")))}}>
      <input type="url" required name="url" placeholder="Adres strony produktu" className="w-full rounded border p-3"/>
      <button className="my-3 underline" disabled={busy}>Pokaż opublikowane dla produktu</button>
    </form>
    <p role="status">{msg}</p>
    {rows.map(r=><article key={r.id} className="my-4 rounded-xl border p-4 [overflow-wrap:anywhere]">
      <a target="_blank" rel="noreferrer" className="underline" href={"https://"+r.site+r.path}>{r.site}{r.path}</a>
      <p className="font-bold">{r.name} · {r.rating}/5 · {r.date}</p><p className="my-4 whitespace-pre-wrap">{r.body}</p>
      {!published&&<button disabled={busy} onClick={()=>run("approve",r)} className="mr-3 rounded bg-green-800 p-3 text-white">Opublikuj</button>}
      <button disabled={busy} onClick={()=>{if(confirm("Usunąć opinię?"))run(published?"remove":"reject",r)}} className="rounded border p-3 text-red-800">{published?"Usuń":"Odrzuć"}</button>
    </article>)}
  </main>
}
