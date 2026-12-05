// Follow the maker's public free Standard download flow. No account or payment.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const base='https://quaternius.itch.io/universal-animation-library';
const cookies=new Map();
async function request(url,opts={}){
 const r=await fetch(url,{...opts,signal:AbortSignal.timeout(120000),headers:{Cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),...opts.headers}});
 for(const cookie of r.headers.getSetCookie()){const pair=cookie.split(';')[0],at=pair.indexOf('=');cookies.set(pair.slice(0,at),pair.slice(at+1));}
 return r;
}
function attr(tag,name){return tag.match(new RegExp(name+'=["\']([^"\']+)["\']'))?.[1];}
function csrf(text){return attr(text.match(/<meta[^>]*name=["']csrf_token["'][^>]*>/)?.[0]||'','value');}
try{
 const page=await request(base+'/purchase'),html=await page.text();let token=csrf(html);if(!token)throw Error('Missing public CSRF form');
 const generated=await request(base+'/download_url',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Origin:'https://quaternius.itch.io',Referer:base+'/purchase'},body:new URLSearchParams({csrf_token:token})});
 const link=await generated.json();if(!link.url)throw Error('No official free link');
 const listing=await request(link.url),text=await listing.text();token=csrf(text)||token;
 const button=[...text.matchAll(/<a\b[^>]+>/g)].map(x=>x[0]).find(x=>/download_btn/.test(x)&&/data-upload_id/.test(x));
 if(!button)throw Error('No free download button on '+(text.match(/<title>([^<]+)/)?.[1]||'page'));
 const upload=attr(button,'data-upload_id');
 const response=await request(base+'/file/'+upload,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Origin:'https://quaternius.itch.io',Referer:link.url},body:new URLSearchParams({csrf_token:token})});
 const file=await response.json();if(!file.url)throw Error('No Standard file URL');
 const zip=await request(file.url);if(!zip.ok)throw Error('ZIP HTTP '+zip.status);
 const bytes=Buffer.from(await zip.arrayBuffer());
 if(bytes.readUInt32LE(0)!==0x04034b50)throw Error('Expected ZIP data');
 await fs.writeFile('.utmp/RealisticCharacters/ual-official-standard.zip',bytes);
 const record={source:base,edition:'Standard (free)',uploadId:upload,date:'2026-12-05',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 await fs.writeFile('.utmp/RealisticCharacters/ual-official-download.json',JSON.stringify(record,null,2));console.log(JSON.stringify(record));
}catch(error){console.error(error.message);process.exitCode=1;}
