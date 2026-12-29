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
        // An optional name.json beside the pair sets its name, and whether it starts on or is its own duel.
        const info=file.replace(/-en\.csv$/i,'.json')
        const {name,enabled,category}=fs.existsSync(info)?JSON.parse(fs.readFileSync(info,'utf8')):{}
        banks.push({id,name:name||(id==='builtin/builtin'?'Built-in challenges':path.basename(dir)+' / '+entry.name.replace(/-en\.csv$/i,'')),
          enabled:enabled??id==='builtin/builtin',...(category?{category:true}:{}),bank})
      }
    }
  }
  walk(root);return banks.sort((a,b)=>Number(!!a.category)-Number(!!b.category)||Number(b.enabled)-Number(a.enabled)||a.id.localeCompare(b.id))
}
