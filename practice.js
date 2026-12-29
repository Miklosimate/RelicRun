// Bundle the same engine and views as a no-network practice session.
const fs=require('node:fs')
const read=file=>fs.readFileSync(__dirname+'/'+file,'utf8')
let html=read('public/index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('public/style.css')+'</style>')
  .replace(/<script src="hex.js"[\s\S]*?<\/body>/,()=>{
    const bank=JSON.stringify(require('./quiz-banks')()).replace(/</g,'\\u003c')
    return '<script>window.PRACTICE=true;const SampleBanks='+bank+';</script>\n'+['public/hex.js','map.js','sums.js','penalty/public/pitch.js','penalty/penalty.js','game.js','public/art.js','public/xlsx.full.min.js','public/csv.js','public/locale.js','penalty/public/swipe.js','penalty/public/scene.js','penalty/public/sound.js','public/app.js']
      .map(f=>'<script>\n'+read(f)+'\n</script>').join('\n')+'\n</body>'
  })
fs.writeFileSync(__dirname+'/RelicRun.html',html)
