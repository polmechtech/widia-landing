import {createHmac,randomUUID,timingSafeEqual} from "node:crypto";
import type {Review} from "../../../lib/productReviews";

const sites=["widia.tech","trendeco.eu","polmech.tech"];
const queue="reviews:v1:pending";
const key=(site:string,sku:string)=>"reviews:v1:public:"+site+":"+sku;
const valid=(site:string,sku:string)=>sites.includes(site)&&/^\d{6,18}$/.test(sku);
function reply(req:Request,data:unknown,status=200) {
  const origin=req.headers.get("origin")||"";
  const headers=new Headers({"Cache-Control":"no-store",Vary:"Origin"});
  if(sites.some(s=>origin==="https://"+s)){
    headers.set("Access-Control-Allow-Origin",origin);
    headers.set("Access-Control-Allow-Headers","Content-Type");
    headers.set("Access-Control-Allow-Methods","POST, OPTIONS");
  }
  return Response.json(data,{headers,status});
}
async function db(...args:(number|string)[]){
  const url=process.env.KV_REST_API_URL,token=process.env.KV_REST_API_TOKEN;
  if(!url||!token) throw Error();
  const res=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify(args),cache:"no-store",signal:AbortSignal.timeout(3000)});
  if(!res.ok) throw Error();
  const out=await res.json();
  if(out.error) throw Error();
  return out.result;
}
async function list(k:string){
  const values:string[]=await db("HVALS",k);
  return values.map(v=>JSON.parse(v) as Review).sort((a,b)=>b.date.localeCompare(a.date));
}
export function OPTIONS(req:Request){return reply(req,{});}
export async function GET(req:Request){
  const p=new URL(req.url).searchParams;
  const site=p.get("site")||"",sku=p.get("sku")||"";
  if(!valid(site,sku))return reply(req,null,400);
  try{return reply(req,await list(key(site,sku)));}
  catch{return reply(req,null,503);}
}
async function limited(req:Request,kind:string,max:number){
  const ip=req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-real-ip")||"unknown";
  const hash=createHmac("sha256",process.env.KV_REST_API_TOKEN!).update(ip).digest("hex");
  return (await db("EVAL","local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],3600) end; return n",1,"reviews:limit:"+kind+":"+hash))>max;
}
export async function POST(req:Request){
  const origin=req.headers.get("origin");
  if(!sites.some(s=>origin==="https://"+s))return reply(req,null,403);
  if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>10000)return reply(req,null,400);
  const raw=await req.text();
  if(raw.length>10000)return reply(req,null,400);
  let input;
  try {input=JSON.parse(raw);}catch{return reply(req,null,400);}
  if(!input||typeof input!=="object")return reply(req,null,400);
  const {site,sku,path,rating,action,id}=input;
  try{
    if(action){
      if(origin!=="https://widia.tech")return reply(req,null,403);
      const secret=Buffer.from(process.env.ADMIN_SECRET||"");
      const supplied=Buffer.from(req.headers.get("authorization")?.replace(/^Bearer /,"")||"");
      if(!secret.length||secret.length!==supplied.length||!timingSafeEqual(secret,supplied)){
        return reply(req,null,await limited(req,"admin",10)?429:403);
      }
      if(action==="list")return reply(req,await list(queue));
      if(!valid(site,sku)||typeof id!=="string"||!/^[a-f0-9-]{36}$/.test(id))return reply(req,null,400);
      if(action==="remove")return reply(req,await db("HDEL",key(site,sku),id));
      if(action==="reject")return reply(req,await db("HDEL",queue,id));
      if(action!=="approve")return reply(req,null,400);
      const value=await db("HGET",queue,id);
      if(!value)return reply(req,null,409);
      const r:Review=JSON.parse(value);
      if(r.site!==site||r.sku!==sku)return reply(req,null,400);
      const ok=await db("EVAL","if redis.call('HGET',KEYS[1],ARGV[1])~=ARGV[2] then return 0 end; redis.call('HSET',KEYS[2],ARGV[1],ARGV[2]); return redis.call('HDEL',KEYS[1],ARGV[1])",2,queue,key(site,sku),id,value);
      return reply(req,ok,ok?200:409);
    }
    const name=typeof input.name==="string"?input.name.trim():"";
    const body=typeof input.body==="string"?input.body.trim():"";
    if(typeof sku!=="string"||!valid(site,sku)||origin!=="https://"+site||
      typeof path!=="string"||path.length>400||!/^\/oferta\/[a-z0-9-]+$/.test(path)||!path.endsWith("-"+sku)||
      !Number.isInteger(rating)||rating<1||rating>5||name.length<2||name.length>50||
      !/^[\p{L}\p{M}][\p{L}\p{M}\d ._’'-]+$/u.test(name)||body.length<10||body.length>1500||
      /https?:|www\.|@/i.test(body))return reply(req,null,400);
    if(await limited(req,"post",5))return reply(req,null,429);
    const item:Review={id:randomUUID(),site,sku,path,name,rating,body,date:new Date().toISOString().slice(0,10)};
    const ok=await db("EVAL","if redis.call('HLEN',KEYS[1])>=500 then return 0 end; return redis.call('HSET',KEYS[1],ARGV[1],ARGV[2])",1,queue,item.id,JSON.stringify(item));
    return reply(req,null,ok?201:503);
  }catch{return reply(req,null,503);}
}
