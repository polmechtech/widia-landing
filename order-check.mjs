import {readOrders,archive} from "./lib/orderReader.ts";
if(process.env.VERCEL_ENV==="production"){
for(const site of ["widia","trendeco","polmech"]){
 for(const history of [false,true]){
 let after,offset=0,count=0,missing=0;
 try{
 do{
 const q={site,archive:history,offset,after};
 let data;
 if(site==="widia")data=history?await archive(q):await readOrders(q);
 else{
 const response=await fetch("https://trendeco.eu/api/admin/orders",{method:"POST",redirect:"error",headers:{Authorization:"Bearer "+process.env.ORDER_READER_SECRET,"Content-Type":"application/json"},body:JSON.stringify(q),signal:AbortSignal.timeout(51000)});
 if(!response.ok)throw Error();
 data=await response.json();
 }
 count+=data.rows.length;missing+=data.missing;
 if(history)await new Promise(r=>setTimeout(r,700));
 if(!data.more&&!data.after)break;
 offset+=40;after=data.after;
 if(offset>=4000)throw Error();
 }while(true);
 console.log("OrderCheck",site,history?"archive":"database","OK",count,missing);
 }catch{console.log("OrderCheck",site,history?"archive":"database","incomplete",count,missing);}
 }
}
}