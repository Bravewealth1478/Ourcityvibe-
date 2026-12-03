const { randomBytes } = require("node:crypto");
const sources=["instagram","tiktok","whatsapp","x","facebook","email","website","other"];
async function db(path,method="GET",body,prefer){const url=process.env.SUPABASE_URL;const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error("Server configuration is incomplete");const headers={apikey:key,"content-type":"application/json"};if(!key.startsWith("sb_secret_"))headers.authorization="Bearer "+key;if(prefer)headers.prefer=prefer;const r=await fetch(url.replace(/\/$/,"")+"/rest/v1/"+path,{method,headers,body:body?JSON.stringify(body):undefined});const t=await r.text();if(!r.ok)throw new Error("Database request failed ("+r.status+")");return t?JSON.parse(t):[];}
function respond(res,status,data){res.statusCode=status;res.setHeader("content-type","application/json; charset=utf-8");res.setHeader("cache-control","no-store");return res.end(JSON.stringify(data));}
function slugify(s){return s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,25)||"campaign";}
module.exports=async function(req,res){
 if(req.method==="OPTIONS"){res.statusCode=204;return res.end();}
 const host=req.headers.host;const origin=req.headers.origin;
 if(req.method!=="GET"&&(!origin||!host||new URL(origin).host!==host))return respond(res,403,{error:"Request origin could not be verified."});
 try{
  if(req.method==="GET"){
   const links=await db("campaign_links?select=id,title,slug,destination_url,campaign,source,medium,active,created_at&order=created_at.desc");
   const stats=await db("campaign_clicks?select=campaign_link_id,is_bot,created_at");
   const totals={};for(const c of stats){const x=totals[c.campaign_link_id]||(totals[c.campaign_link_id]={clicks:0,bots:0});if(c.is_bot)x.bots++;else x.clicks++;}
   return respond(res,200,{links:links.map(l=>({...l,stats:totals[l.id]||{clicks:0,bots:0}}))});
  }
  if(req.method!=="POST")return respond(res,405,{error:"Method not allowed"});
  const body=typeof req.body==="string"?JSON.parse(req.body||"{}"):(req.body||{});
  const title=String(body.title||"").trim();if(!title||title.length>180)return respond(res,400,{error:"Enter a campaign link name (maximum 180 characters)."});
  let dest;try{dest=new URL(String(body.destination_url||""));}catch{return respond(res,400,{error:"Enter a valid destination URL."});}
  if(!["http:","https:"].includes(dest.protocol))return respond(res,400,{error:"Destination must use HTTP or HTTPS."});
  const source=String(body.source||"other").toLowerCase();if(!sources.includes(source))return respond(res,400,{error:"Choose a supported traffic source."});
  const base=slugify(title);let slug;
  for(let i=0;i<8;i++){slug=(base.slice(0,32)+"-"+randomBytes(3).toString("hex")).slice(0,48);const found=await db("campaign_links?select=id&slug=eq."+slug+"&limit=1");if(!found.length)break;slug=null;}
  if(!slug)return respond(res,500,{error:"Could not create a unique tracking link. Try again."});
  const rows=await db("campaign_links?select=id,title,slug,destination_url,campaign,source,medium,active,created_at","POST",{title,slug,destination_url:dest.toString(),campaign:String(body.campaign||"").trim().slice(0,120)||null,source,medium:String(body.medium||"").trim().slice(0,80)||null},"return=representation");
  return respond(res,201,{link:rows[0]});
 }catch(e){console.error("Campaign links API failed",e);return respond(res,500,{error:"We couldn't complete that request. Please try again."});}
};
