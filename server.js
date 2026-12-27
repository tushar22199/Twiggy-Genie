import http from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {createUser,login,auth,getProfile,updateProfile,cart,restaurants} from './core.js';
import {rpc} from './mcp.js';
import {agent,history} from './agent.js';
import {call} from './tools.js';
const html=readFileSync(new URL('../public/index.html',import.meta.url));
const json=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
const bearer=req=>{let m=/^Bearer (\S+)$/i.exec(req.headers.authorization||'');return auth(m?.[1])};
async function body(req){let s='';for await(let b of req){s+=b;if(s.length>100000)throw Error('Request too large')}return s?JSON.parse(s):{}}
const server=http.createServer(async(req,res)=>{let path=new URL(req.url,'http://localhost').pathname;try{
if(req.method==='GET'&&path==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html)}
if(path==='/health')return json(res,200,{ok:true});
if(path==='/mcp'){
// Stateless Streamable HTTP: each POST is authenticated, JSON responses are supported by the transport.
let u=bearer(req);if(req.method!=='POST'){res.writeHead(405,{'Allow':'POST'});return res.end()}
let origin=req.headers.origin;if(origin){let allowed=process.env.ALLOWED_ORIGINS?.split(',')||[];let same=new URL(origin).host===req.headers.host;if(!same&&!allowed.includes(origin))return json(res,403,{error:'Origin not allowed'})}
let msg=await body(req),out=rpc(u,msg);if(!out){res.writeHead(202);return res.end()}return json(res,200,out);
}
if(req.method==='POST'&&path==='/api/eval/token'){let p=await body(req);let result=createUser(p);return json(res,201,{token:result.token})}
if(req.method==='POST'&&path==='/api/signup'){let b=await body(req);return json(res,201,createUser(b.profile,b.email,b.password))}
if(req.method==='POST'&&path==='/api/login'){let b=await body(req);return json(res,200,login(b.email,b.password))}
let u=bearer(req);
if(path==='/api/profile'&&req.method==='GET')return json(res,200,getProfile(u));
if(path==='/api/profile'&&req.method==='PUT')return json(res,200,updateProfile(u,await body(req)));
if(path.startsWith('/api/commerce/')&&req.method==='POST'){let name=path.slice('/api/commerce/'.length);return json(res,200,call(u,name,await body(req)))}
if(path==='/api/cart'&&req.method==='GET')return json(res,200,cart(u));
if(path==='/api/cart/clear'&&req.method==='POST')return json(res,200,call(u,'add_to_cart',{mode:'clear'}));
if(path==='/api/history'&&req.method==='GET')return json(res,200,history(u).map(({role,content})=>({role,content})));
if(path==='/api/chat'&&req.method==='POST'){let b=await body(req);res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','X-Accel-Buffering':'no'});const send=o=>res.write('data: '+JSON.stringify(o)+'\n\n');try{let result=await agent(u,b.message,send);send({type:'done',...result})}catch(e){send({type:'error',message:e.message})}return res.end()}
return json(res,404,{error:'Not found'});
}catch(e){if(res.headersSent)return res.end();let status=e.message==='Unauthorized'?401:e.code?.includes('CONSTRAINT')?409:400;return json(res,status,{error:e.message})}});
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Twiggy listening',server.address().port));
