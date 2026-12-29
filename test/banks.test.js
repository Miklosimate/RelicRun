const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const Game=require('../game'),CSV=require('../public/csv'),XLSX=require('../public/xlsx.full.min')
const load=require('../quiz-banks')
const bytes=book=>XLSX.write(book,{type:'buffer',bookType:'xlsx'})
test('CSV migration preserves the original 73 bilingual questions and adds built-in Charades words',()=>{
  const original=require('../examples/challenges.json'),g=new Game()
  for(let i=0;i<original.length;i++){
    const [type,prompt,value,hu]=original[i],actual=g.bank[i]
    assert.equal(actual[0],type);assert.equal(actual[1],prompt)
    if(type!=='physical')assert.deepEqual(actual[2],value)
    assert.equal(actual[3].prompt,hu.prompt)
    if(['quiz','text'].includes(type))assert.deepEqual(actual[3].answer,hu.answer??value)
  }
  const charades=g.bank.filter(row=>row[0]==='charades')
  assert.equal(charades.length,15)
  assert(charades.some(row=>row[1]==='penguin'&&row[3].prompt==='pingvin'))
  assert(charades.every(row=>row[3]?.prompt))
  assert.deepEqual(g.banks.map(b=>b.bank.length),[88,100,100,76,88])
  assert.deepEqual(g.banks.slice(3).map(b=>[b.name,b.category,b.enabled]),[['Bible Guess',true,true],['CLC Charter',true,true]])
  for(const b of g.banks.slice(3))assert(b.bank.every(q=>q[3]?.prompt&&q[3].prompt!==q[1]))
  for(const b of load())assert.deepEqual(CSV.workbook(bytes(CSV.toWorkbook(b.bank,XLSX)),XLSX).bank,b.bank)
})
test('banks toggle independently, survive round resets and do not leak to phones',()=>{
  const g=new Game(),banks=JSON.parse(JSON.stringify(g.banks))
  banks[0].enabled=false;banks[1].enabled=true
  g.admin({op:'bank',banks})
  assert.equal(g.bank.length,100);assert.deepEqual(g.bank,banks[1].bank)
  assert.equal(g.view(1).banks,undefined);assert.equal(g.view().bank,undefined)
  g.lobby();assert.equal(JSON.stringify(g.view(null,true).banks),JSON.stringify(banks))
  banks[1].enabled=false;g.admin({op:'bank',banks});assert.equal(g.bank.length,0)
  assert(!g.available().includes('quiz'))
  banks[2].enabled=true;g.admin({op:'bank',banks});assert.deepEqual(g.bank,banks[2].bank)
  const before=JSON.stringify(g.banks)
  banks[2].bank[0][2]=['same','same','same','same']
  assert.throws(()=>g.admin({op:'bank',banks,enabled:[]}));assert.equal(JSON.stringify(g.banks),before)
  assert(g.cfg.quiz)
})
test('XLSX accepts inline bilingual fields, rejects mismatches, formulas and oversized sheets',()=>{
  const book=XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Type','Question','Answer'],['text','Capital? || Főváros?','Rome || Róma']]),'Questions')
  const g=new Game();g.admin({op:'bank',bank:CSV.workbook(bytes(book),XLSX).bank})
  assert.equal(g.bank[0][3].answer,'Róma')
  book.Sheets.Questions.C2.f='1+1'
  assert.throws(()=>CSV.workbook(bytes(book),XLSX),/formulas/)
  const pair=CSV.toWorkbook(load()[0].bank,XLSX)
  pair.Sheets.hu.C2.v='B'
  assert.throws(()=>CSV.workbook(bytes(pair),XLSX),/matching/)
  delete pair.Sheets.hu;pair.SheetNames=['en']
  const alone=CSV.workbook(bytes(pair),XLSX)
  assert.equal(alone.lang,'en');assert.equal(alone.bank.length,88)
  const large=XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(large,XLSX.utils.aoa_to_sheet([['Question','Answer'],...Array.from({length:501},()=>['Test','1'])]),'Questions')
  assert.throws(()=>CSV.workbook(bytes(large),XLSX),/500 questions/)
})
test('Charades imports as bilingual phrases without an answer key',()=>{
  const english='Type,Question,Correct answer\ncharades,apple,\n'
  const hungarian='Type,Question,Correct answer\ncharades,alma,\n'
  assert.deepEqual(CSV.parse(english).bank,[['charades','apple',undefined]])
  const paired=CSV.paired([
    {name:'words-en.csv',text:english},
    {name:'words-hu.csv',text:hungarian}
  ])
  assert.deepEqual(paired,[['charades','apple',undefined,{prompt:'alma'}]])
  const g=new Game()
  g.admin({op:'bank',bank:paired})
  assert.deepEqual(g.bank,[['charades','apple',undefined,{prompt:'alma'}]])
  assert.deepEqual(CSV.workbook(bytes(CSV.toWorkbook(g.bank,XLSX)),XLSX).bank,g.bank)
})
test('LAN service restores stored banks and switches while adding newly bundled banks',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'relic-banks-')),file=path.join(dir,'saved.json')
  try{
    const b={id:'import-test',name:'Geography',enabled:true,bank:[['text','City?','Rome',{prompt:'Város?',answer:'Róma'}]]}
    fs.writeFileSync(file,JSON.stringify({banks:[b],enabled:['text']}))
    const {game}=require('../server').service(4173,[],file)
    assert.deepEqual(game.banks[0],b);assert.equal(game.banks.length,6)
    assert(game.available().includes('bank/clc-charter%2Fclc-charter'))
    assert.equal(game.cfg.math,false);assert.equal(game.cfg.text,true)
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('language files pair by name, folder or a lone file per language, and reject mismatches',()=>{
  const en='Type,Question,Correct answer,Option A,Option B,Option C,Option D\nquiz,Color?,B,Blue,Red,Green,Pink\nestimate,How many?,5,,,,\n'
  const hu='Type,Question,Correct answer,Option A,Option B,Option C,Option D\nquiz,Szín?,B,Kék,Piros,Zöld,Rózsaszín\nestimate,Mennyi?,5,,,,\n'
  const want=[['quiz','Color?',['Red','Blue','Green','Pink'],{prompt:'Szín?',answer:['Piros','Kék','Zöld','Rózsaszín']}],['estimate','How many?',5,{prompt:'Mennyi?'}]]
  const f=(name,text,path='')=>({name,text,path:path+name})
  for(const files of [
    [f('art-hu.csv',hu),f('art-en.csv',en)],
    [f('art.csv',en),f('art_magyar.csv',hu)],
    [f('art (en).csv',en),f('art (hu).csv',hu)],
    [f('art.csv',en,'x/en/'),f('art.csv',hu,'x/hu/')],
    [f('colors-en.csv',en),f('szinek-hu.csv',hu)]
  ]){
    const items=CSV.read(files,XLSX)
    assert.equal(items.length,1,files[0].path);assert.equal(items[0].lang,'both');assert.deepEqual(items[0].bank,want)
  }
  const many=CSV.read([f('a-en.csv',en),f('a-hu.csv',hu),f('b.csv',hu)],XLSX)
  assert.deepEqual(many.map(x=>[x.name,x.lang]),[['a','both'],['b','hu']])
  const [english]=CSV.read([f('a-en.csv',en)],XLSX),[magyar]=CSV.read([f('a-hu.csv',hu)],XLSX)
  assert.deepEqual(CSV.translate(english,magyar,'hu').bank,want)
  assert.deepEqual(CSV.translate(magyar,english,'en').bank,want)
  assert.throws(()=>CSV.translate(english,magyar,'en'),/other language/)
  assert.throws(()=>CSV.read([f('a-en.csv',en),f('a-hu.csv',hu.replace(',B,',',C,'))],XLSX),/Row 2/)
  assert.throws(()=>CSV.read([f('a-en.csv',en),f('a-hu.csv',hu.replace(/estimate.*\n/,''))],XLSX),/equal row counts/)
  assert.throws(()=>CSV.read([f('a.csv',en),f('a.tsv',en)],XLSX),/same name/)
})
test('blank spare worksheets and formatting below the questions do not block a workbook',()=>{
  const book=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet([['Question','Answer'],['One?','1']])
  sheet.A900={t:'s',v:''};sheet['!ref']='A1:B900'
  XLSX.utils.book_append_sheet(book,sheet,'Sheet1');XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([]),'Sheet2')
  assert.deepEqual(CSV.workbook(bytes(book),XLSX).bank,[['estimate','One?',1]])
})
