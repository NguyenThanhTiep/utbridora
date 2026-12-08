// Static-only fixture server: no proxy, database, Docker or application backend.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../dist'),port=Number(process.env.NAVIGATION_TEST_PORT||5189);
if(!fs.existsSync(path.join(root,'index.html')))throw Error('Build web-demo before navigation UI fixtures.');
http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname.startsWith('/api/')){res.writeHead(501,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'FIXTURE_SERVER_HAS_NO_BACKEND'}));return;}
 const file=path.resolve(root,'.'+decodeURIComponent(url.pathname)),inside=file.startsWith(root+path.sep);
 const target=inside&&fs.existsSync(file)&&fs.statSync(file).isFile()?file:path.join(root,'index.html');
 const ext=path.extname(target),types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
 res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(target).pipe(res);
}).listen(port,'127.0.0.1',()=>process.stdout.write('NAVIGATION_FIXTURE_READY\n'));
