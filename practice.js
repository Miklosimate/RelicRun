// Bundle the same engine and views as a no-network practice session.
const fs=require('node:fs')
const read=file=>fs.readFileSync(__dirname+'/'+file,'utf8')
let html=read('public/index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('public/style.css')+'</style>')
  .replace(/<script src="hex.js"[\s\S]*?<\/body>/,()=>{
    const bank=read('examples/challenges.json').replace(/</g,'\\u003c')
    return '<script>window.PRACTICE=true;const SampleQuestions='+bank+';</script>\n'+['public/hex.js','map.js','game.js','public/art.js','public/csv.js','public/locale.js','public/app.js']
      .map(f=>'<script>\n'+read(f)+'\n</script>').join('\n')+'\n</body>'
  })
fs.writeFileSync(__dirname+'/RelicRun.html',html)
