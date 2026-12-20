// Folder CSV pairs are the source of truth for bundled banks.
const fs=require('node:fs'),path=require('node:path'),CSV=require('./public/csv')
module.exports=function loadBanks(root=path.join(__dirname,'quiz')){
  const banks=[]
  function walk(dir){
    const entries=fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))
    for(const entry of entries){
      const file=path.join(dir,entry.name)
      if(entry.isDirectory())walk(file)
      else if(/-en\.csv$/i.test(entry.name)){
        const hu=file.replace(/-en\.csv$/i,'-hu.csv')
        const id=path.relative(root,file).replace(/-en\.csv$/i,'').split(path.sep).join('/')
        const bank=CSV.paired([file,hu].map(f=>({name:path.basename(f),text:fs.readFileSync(f,'utf8')})))
        banks.push({id,name:id==='builtin/builtin'?'Built-in challenges':path.basename(dir)+' / '+entry.name.replace(/-en\.csv$/i,''),enabled:id==='builtin/builtin',bank})
      }
    }
  }
  walk(root);return banks.sort((a,b)=>Number(b.enabled)-Number(a.enabled)||a.id.localeCompare(b.id))
}
