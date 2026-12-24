import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.json':'application/json','.webp':'image/webp','.css':'text/css;charset=utf-8'};
const port=Number(process.env.PORT||4175);
createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const path=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/examples/':url.pathname));
    if(path!==root.slice(0,-1)&&!path.startsWith(root))throw new Error('Outside project');
    const file=(await stat(path)).isDirectory()?resolve(path,'index.html'):path;
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('Selene examples: http://localhost:'+port));
