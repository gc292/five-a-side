const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch();
 try{
 const p=await b.newPage();
 for(const size of [16,32,64]){
 await p.setViewportSize({width:size,height:size});
 await p.setContent('<style>body{margin:0}svg{display:block;width:100%;height:auto}</style>'+require('node:fs').readFileSync(__dirname+'/'+(size<=32?'small':'leather')+'.svg','utf8'));
 await p.screenshot({path:__dirname+'/../../public/favicon'+(size===64?'':'-'+size)+'.png',omitBackground:true})
 }
 }finally{await b.close()}
})();
