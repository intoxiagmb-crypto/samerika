import { isSameOrigin, secureCookie } from '@/lib/request-origin.mjs';
import { getDatabase } from '@/lib/database.mjs';
export const runtime = 'nodejs';
import { login,readSessionCookie,SESSION_COOKIE } from '@/lib/local-auth.mjs';
import { isAndroidApp } from '@/lib/app-presentation.mjs';
import { errorResponse } from '@/lib/business.mjs';
import { readLimitedBody } from '@/lib/request-body';
export async function POST(req:Request){
 const headers={'Cache-Control':'no-store'};
 if(!isSameOrigin(req))return Response.json({error:'Request origin is not permitted.'},{status:403,headers});
 if(!req.headers.get('content-type')?.includes('application/json'))return Response.json({error:'Use JSON.'},{status:415,headers});
 try{
  const db=getDatabase();
  let data;try{data=JSON.parse(new TextDecoder().decode(await readLimitedBody(req,4096)));}catch{return Response.json({error:'Invalid sign-in request.'},{status:400,headers});}
  const {token,sessionSeconds}=await login(db,data||{},readSessionCookie(req.headers.get('cookie')||''),{androidApp:isAndroidApp(req.headers.get('user-agent')||'')});
  return Response.json({ok:true,redirect:'/portal'},{headers:{...headers,'Set-Cookie':`${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionSeconds}${secureCookie(req)?'; Secure':''}`}});
 }catch(e){const r=errorResponse(e);return Response.json(r,{status:r.status,headers});}
}
