import {auth,out,readOrders,archive,valid,failed,type Query} from "@/lib/orderReader";
export const maxDuration=60;
export async function POST(req:Request){
  if(req.headers.get("origin")!=="https://widia.tech")return out(null,403);
  if(!auth(req,process.env.ADMIN_SECRET))return out(null,await failed(req)?429:403);
  const q:Query=await req.json().catch(()=>null);
  if(!valid(q))return out(null,400);
  try{
    if(q.site!=="widia"){
      const secret=process.env.ORDER_READER_SECRET;
      if(!secret)return out(null,503);
      const r=await fetch("https://trendeco.eu/api/admin/orders",{method:"POST",redirect:"error",cache:"no-store",
        headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify(q),signal:AbortSignal.timeout(49000)});
      if(!r.ok)return out(null,503);
      return out(await r.json());
    }
    return out(await (q.archive?archive(q):readOrders(q)));
  }catch{return out(null,503);}
}
