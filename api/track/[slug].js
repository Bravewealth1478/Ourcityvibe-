const { createHash, randomBytes } = require("node:crypto");
const botPattern = /bot|crawler|spider|preview|facebookexternalhit|facebot|twitterbot|slackbot|telegrambot|linkedinbot|googlebot|discordbot|pinterestbot|applebot|bingbot|embedly|quora link preview/i;
function header(req,name){const v=req.headers[name.toLowerCase()];return Array.isArray(v)?v[0]:(v||"");}
function device(ua){if(/ipad|tablet/i.test(ua))return"tablet";if(/mobile|android|iphone|ipod/i.test(ua))return"mobile";return ua?"desktop":"unknown";}
function hash(ip,ua,secret){return createHash("sha256").update([ip,ua,new Date().toISOString().slice(0,10),secret].join("|")).digest("hex");}
async function db(path,method="GET",body){const url=process.env.SUPABASE_URL;const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error("Tracking is temporarily unavailable");const h={apikey:key,"content-type":"application/json"};if(!key.startsWith("sb_secret_"))h.authorization="Bearer "+key;const r=await fetch(url.replace(/\/$/,"")+"/rest/v1/"+path,{method,headers:h,body:body?JSON.stringify(body):undefined});if(!r.ok)throw new Error("Database request failed: "+r.status);return r.status===204?[]:r.json();}
module.exports=async function(req,res){
 const raw=req.query?.slug;const slug=Array.isArray(raw)?raw[0]:String(raw||"");
 if(!/^[a-z0-9-]{6,48}$/.test(slug)){res.statusCode=404;return res.end("Link not found");}
 try{
  const rows=await db("campaign_links?select=id,destination_url,source,active&slug=eq."+encodeURIComponent(slug)+"&limit=1");
  const link=rows[0];if(!link||!link.active){res.statusCode=404;return res.end("This campaign link is unavailable.");}
  let dest;try{dest=new URL(link.destination_url);}catch{throw new Error("Invalid destination");}
  if(!["http:","https:"].includes(dest.protocol)){res.statusCode=400;return res.end("Invalid destination");}
  const ua=header(req,"user-agent");const ip=header(req,"x-forwarded-for").split(",")[0].trim()||header(req,"x-real-ip");
  const src=(new URL(req.url,"https://ourcityvibe.vercel.app").searchParams.get("src")||link.source||"other").toLowerCase();
  const allowed=["instagram","tiktok","whatsapp","x","facebook","email","website","other"];
  const isBot=botPattern.test(ua);
  try{await db("campaign_clicks","POST",{campaign_link_id:link.id,referrer:(header(req,"referer")||"").slice(0,2048)||null,source:allowed.includes(src)?src:"other",device_type:device(ua),country:header(req,"x-vercel-ip-country")||null,visitor_hash:ip?hash(ip,ua,process.env.VISITOR_HASH_SECRET||"ocv-daily"):null,is_bot:isBot});}
  catch(e){console.error("Campaign click log failed",e);}
  res.statusCode=302;res.setHeader("location",dest.toString());res.setHeader("cache-control","no-store");return res.end();
 }catch(e){console.error("Campaign redirect failed",e);res.statusCode=503;return res.end("This link is temporarily unavailable.");}
};
