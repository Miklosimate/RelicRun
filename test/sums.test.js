const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const Game=require('../game'),H=require('../public/hex'),Sums=require('../sums'),{service}=require('../server')
const digits='⁰¹²³⁴⁵⁶⁷⁸⁹'
const solve=prompt=>Function('return '+prompt.replace(' = ?','').replace(/(\d+)% of (\d+)/,'$1*$2/100').replace(/√(\d+)/,'Math.sqrt($1)')
  .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,e=>'**'+[...e].map(c=>digits.indexOf(c)).join('')).replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-'))()
const signs={add:/\+/,sub:/−/,mul:/×/,div:/÷/,mixed:/× \d+ \+/,brackets:/\(/,square:/²/,power:/[³-⁹⁰]/,root:/√/,percent:/%/}
test('every kind and level gives a correct whole answer with enough variety',()=>{
  for(const kind of H.sumKinds)for(const level of H.sumLevels){
    const seen=new Set()
    for(let i=0;i<400;i++){
      const q=Sums.generate({kinds:[kind],level});seen.add(q.prompt)
      assert.match(q.prompt,signs[kind]);assert.equal(solve(q.prompt),q.answer,q.prompt)
      assert(Number.isInteger(q.answer)&&q.answer>=0,q.prompt)
      if(kind==='percent')assert.match(q.promptHU,/^\d+ \d+%-a = \?$/)
    }
    // The room holds back the last four sums and one excluded prompt.
    assert(seen.size>5,kind+' '+level)
  }
})
test('the host picks the kinds of sums, bad settings change nothing, and duels use them',()=>{
  const g=new Game();g.add('A',0,'local');g.add('B',1,'local')
  g.admin({op:'bank',bank:[],enabled:['math'],sums:{kinds:['square','brackets'],level:'easy'}})
  assert.deepEqual(g.cfg.sums,{kinds:['brackets','square'],level:'easy'})
  for(const sums of [{kinds:[],level:'easy'},{kinds:['cube'],level:'easy'},{kinds:['add'],level:'extreme'},null]){
    assert.throws(()=>g.admin({op:'bank',bank:[],enabled:['rps'],sums}))
    assert.throws(()=>g.admin({op:'config',cfg:{sums}}))
  }
  assert(g.cfg.math&&!g.cfg.rps)
  g.admin({op:'config',cfg:{seconds:20}});assert.equal(g.cfg.sums.level,'easy')
  g.start()
  let last
  for(let i=0;i<60;i++){
    g.duel=null;g.challenge(...g.p,'math')
    assert.match(g.duel.prompt,/²|\(/);assert.notEqual(g.duel.prompt,last);last=g.duel.prompt
  }
})
test('the chosen sums survive a server restart, and older saved files still load',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'relic-sums-')),file=path.join(dir,'saved-banks.json')
  try{
    const banks=[{id:'x',name:'X',enabled:true,bank:[]}]
    fs.writeFileSync(file,JSON.stringify({banks,enabled:['math']}))
    assert.deepEqual(service(1,[],file).game.cfg.sums,{kinds:['mixed'],level:'medium'})
    fs.writeFileSync(file,JSON.stringify({banks,enabled:['math'],sums:{kinds:['root'],level:'hard'}}))
    assert.deepEqual(service(1,[],file).game.cfg.sums,{kinds:['root'],level:'hard'})
  }finally{fs.rmSync(dir,{recursive:true})}
})
