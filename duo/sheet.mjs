import http from 'http';import fs from 'fs';import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');
const s=http.createServer((q,r)=>{try{const b=fs.readFileSync('.'+q.url.split('?')[0]);r.setHeader('content-type',/js$/.test(q.url.split('?')[0])?'text/javascript':'text/html');r.end(b)}catch{r.statusCode=404;r.end()}}).listen(0);
const b=await chromium.launch(),p=await b.newPage({viewport:{width:2080,height:2050}});p.on('pageerror',e=>console.log(e.message));p.on('console',m=>console.log(m.text()));
await p.goto(`http://127.0.0.1:${s.address().port}/${process.argv[2]}`);await p.waitForFunction('window.ok',{timeout:15000});await (await p.$('canvas')).screenshot({path:process.argv[3]});await b.close();s.close();
