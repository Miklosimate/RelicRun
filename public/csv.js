// Read tabular question banks and native Google Forms response files locally.
// Values are always treated as text. No spreadsheet formulas are evaluated.
const QuizCSV=(()=>{
  function rows(text,delimiter){
    const records=[]
    let row=[],value='',quoted=false
    for(let i=0;i<text.length;i++){
      const c=text[i]
      if(quoted){
        if(c==='"'&&text[i+1]==='"'){value+='"';i++}
        else if(c==='"')quoted=false
        else value+=c
      }else if(c==='"'&&!value)quoted=true
      else if(c===delimiter){row.push(value.trim());value=''}
      else if(c==='\n'||c==='\r'){
        row.push(value.trim());value=''
        if(row.some(Boolean))records.push(row)
        row=[]
        if(c==='\r'&&text[i+1]==='\n')i++
      }else value+=c
    }
    if(quoted)throw Error('Unclosed quote in CSV.')
    row.push(value.trim())
    if(row.some(Boolean))records.push(row)
    return records
  }
  const clean=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')
  const numeric=x=>/^[+-]?\d+([.,]\d+)?$/.test(x)
  const number=x=>Number(x.replace(',','.'))
  function parse(raw){
    const text=raw.replace(/^\uFEFF/,'')
    const candidates=[',',';','\t'].map(delim=>{
      try{return rows(text,delim)}catch{return []}
    }).sort((a,b)=>(b[0]?.length||0)-(a[0]?.length||0))
    const [heads,...data]=candidates[0]
    if(!heads||!data.length)throw Error('Expected a header and at least one row. Unzip the Forms download first.')
    if(data.some(r=>r.length>heads.length))throw Error('Extra column found. Check the delimiter and quote marks.')
    const header=heads.map(clean)
    const col=(...labels)=>header.findIndex(x=>labels.includes(x))
    const question=col('question','questiontext','prompt','kerdes','kerdesszovege')
    const answer=col('correctanswer','answerkey','correct','answer','helyesvalasz','valasz','megoldas')
    const type=col('type','category','kind','tipus','kategoria')
    const choices=['a','b','c','d'].map((l,i)=>col(l,'option'+l,'choice'+l,'answer'+l,'option'+(i+1),'choice'+(i+1),'valasz'+(i+1)))
    const wrong=[1,2,3].map(i=>col('wrong'+i,'wronganswer'+i,'distractor'+i,'alternative'+i,'rosszvalasz'+i))
    if(question>=0&&answer>=0){
      const keyColumns=[]
      const bank=data.map((row,i)=>{
        const error=message=>{throw Error('Row '+(i+2)+' — '+message)}
        const q=row[question],a=row[answer],t=clean(row[type]||'')
        if(!q)error('Missing question.')
        if(['ttt','tictactoe','amoba'].includes(t))error('Tic-tac-toe has no question bank.')
        if(['penalty','penalties','penaltyshootout','tizenegyes','tizenegyesparbaj'].includes(t))error('Penalty shootout has no question bank.')
        if(['rps','rockpaperscissors','kopapirollo'].includes(t))error('Rock, paper, scissors has no question bank.')
        if(['physical','task','feladat','helysziniproba'].includes(t))return ['physical',q]
        if(['charades','mime','acting','activity','mutogatas'].includes(t))return ['charades',q,undefined]
        if(!a)error('Missing answer key.')
        const opts=choices.map(j=>row[j]||'')
        const fake=wrong.map(j=>row[j]||'')
        if(opts.some(Boolean)){
          if(!opts.every(Boolean))error('Provide all four options.')
          let index=opts.findIndex(v=>v.toLowerCase()===a.toLowerCase())
          if(index<0&&/^[a-d]$/i.test(a))index='abcd'.indexOf(a.toLowerCase())
          if(index<0)error('Key must match an option or A–D.')
          keyColumns[i]=index
          return ['quiz',q,[opts[index],...opts.filter((_,k)=>k!==index)]]
        }
        if(fake.some(Boolean)||['quiz','mcq','kviz','knowledgequiz','muveltsegikviz'].includes(t)){
          if(!fake.every(Boolean))error('Provide three alternative answers.')
          return ['quiz',q,[a,...fake]]
        }
        const history=['history','year','tortenelem','evszam'].includes(t)
        const math=['math','maths','mentalmath','arithmetic','matematika','matek','fejszamolas'].includes(t)
        if(math||history||['estimate','number','numeric','becsles','closestguess','tippverseny'].includes(t)||(!t&&numeric(a))){
          if(!numeric(a))error('Expected a number.')
          return [math?'math':history?'history':'estimate',q,number(a)]
        }
        return ['text',q,a]
      })
      return {bank,keyColumns}
    }
    const meta=/^(timestamp|time|date|score|points|email|emailaddress|respondentemail|username|name|firstname|lastname|fullname|studentname|id|phone|phonenumber|idosbelyeg|idobelyeg|pontszam|osszesen|emailcim|nev|teljesnev|telefonszam|vezeteknev|keresztnev|felhasznalonev)$/
    const columns=heads.flatMap((name,i)=>name&&!meta.test(header[i])?[{i,name}]:[])
    if(!columns.length)throw Error('The file contains no usable question columns.')
    return {columns,count:data.length,read(index,selected,kinds={}){
      if(!Number.isInteger(index)||!data[index])throw Error('Select a known correct response row.')
      return columns.filter(c=>selected.includes(c.i)).map(c=>{
        const a=data[index][c.i]
        if(!a)throw Error('Answer missing for '+c.name+'. Uncheck it or choose another row.')
        const type=kinds[c.i]||'auto'
        if(type==='text'||(type==='auto'&&!numeric(a)))return ['text',c.name,a]
        if(!numeric(a))throw Error('Expected a number.')
        return [type==='auto'?'estimate':type,c.name,number(a)]
      })
    }}
  }
  // Pair language exports by matching file stem, then by original row number.
  // Check the answer column before moving the key into the first position.
  function paired(files){
    const groups=new Map()
    for(const {name,text} of files){
      const parts=/^(.*?)[._ -](en|hu)\.(csv|tsv)$/i.exec(name)
      if(!parts)throw Error('Choose a single bank or matching -en.csv and -hu.csv files.')
      const [,base,lang]=parts.map(x=>x.toLowerCase())
      const pair=groups.get(base)||{}
      if(pair[lang])throw Error('Choose a single bank or matching -en.csv and -hu.csv files.')
      pair[lang]=parse(text);groups.set(base,pair)
    }
    const bank=[]
    for(const {en,hu} of groups.values()){
      if(!en?.bank||!hu?.bank)throw Error('Pair both languages with equal row counts.')
      bank.push(...merge(en,hu))
    }
    return bank
  }
  function merge(en,hu){
    if(en.bank.length!==hu.bank.length)throw Error('Pair both languages with equal row counts.')
    return en.bank.map(([type,prompt,value],i)=>{
      const [other,translation,answer]=hu.bank[i]
      const moved=en.keyColumns&&hu.keyColumns&&en.keyColumns[i]!==hu.keyColumns[i]
      if(type!==other||moved||(typeof value==='number'&&value!==answer))
        throw Error('Row '+(i+2)+' — Check matching types and answer keys.')
      const local={prompt:translation}
      if(type==='text'||type==='quiz')local.answer=answer
      return [type,prompt,value,local]
    })
  }
  const languages={en:'en',eng:'en',english:'en',angol:'en',hu:'hu',hun:'hu',hungarian:'hu',magyar:'hu'}
  const languageOf=name=>Object.hasOwn(languages,name.trim().toLowerCase())?languages[name.trim().toLowerCase()]:undefined
  // Turn English || Magyar fields into a stored translation.
  function split(row){
    const [type,prompt,value,hu]=row
    if(hu)return row
    const pair=v=>typeof v==='string'?v.split('||').map(x=>x.trim()):[v]
    const p=pair(prompt),v=(Array.isArray(value)?value:[value]).map(pair)
    if(p.length<2&&v.every(x=>x.length<2))return row
    const first=v.map(x=>x[0]),second=v.map(x=>x[1]||x[0]),many=Array.isArray(value)
    const local={prompt:p[1]||p[0]}
    if(type==='text'||type==='quiz')local.answer=many?second:second[0]
    return [type,p[0],many?first:first[0],local]
  }
  const side=(bank,lang)=>bank.map(split).map(([type,prompt,value,hu])=>
    lang==='hu'&&hu?[type,hu.prompt,hu.answer??value]:[type,prompt,value])
  // Add or replace one language of a bank. Rows are matched by their order.
  function translate(item,file,lang){
    if(file.known&&file.lang!=='both'&&file.lang!==lang)throw Error('This file is marked as the other language.')
    const added={bank:side(file.bank,lang),keyColumns:file.keyColumns}
    const kept={bank:side(item.bank,lang==='en'?'hu':'en'),keyColumns:item.keyColumns}
    return {...item,lang:'both',keyColumns:undefined,bank:lang==='en'?merge(added,kept):merge(kept,added)}
  }
  // Read any mix of workbooks and CSV files. Languages come from worksheet names,
  // file names (geo-en, geo_magyar) or folders (en/geo). Matching names are paired.
  function read(files,engine){
    const groups=new Map(),result=[]
    for(const f of files){
      const base=f.name.replace(/\.[^.]+$/,'')
      const tag=/^(?:(.*?)[\s._([-]+)?([a-z]+)[)\]]?$/i.exec(base)
      let lang=tag&&languageOf(tag[2]),stem=lang?(tag[1]||'').trim():base
      const folders=(f.path||'').split('/').slice(0,-1)
      lang??=folders.map(languageOf).find(Boolean)
      const dirs=folders.filter(d=>!languageOf(d))
      let parsed
      try{
        parsed=f.data?workbook(f.data,engine):parse(f.text)
        if(!parsed.bank)throw Error('Use the quiz template columns in your workbook.')
      }catch(error){throw files.length>1?Error(f.name+' — '+error.message):error}
      const bank=parsed.bank.map(split)
      lang=bank.some(q=>q[3])?'both':parsed.lang||lang
      const item={name:stem||dirs.at(-1)||'',lang,known:!!lang,bank,keyColumns:parsed.keyColumns}
      if(lang==='both'){result.push(item);continue}
      const key=[...dirs,stem].join('/').toLowerCase()
      groups.set(key,[...(groups.get(key)||[]),item])
    }
    const opposite=(a,b)=>{
      if(a.known===b.known)return a.known&&a.lang!==b.lang
      const [set,open]=a.known?[a,b]:[b,a]
      open.lang=set.lang==='en'?'hu':'en'
      return true
    }
    const join=(a,b)=>({name:a.name,lang:'both',known:true,bank:a.lang==='en'?merge(a,b):merge(b,a)})
    let single=[]
    for(const list of groups.values()){
      if(list.length===1){single.push(list[0]);continue}
      if(list.length>2||!opposite(...list))throw Error('Two files have the same name and language.')
      result.push(join(...list))
    }
    // One file per language with different names, such as quiz-en and kviz-hu.
    if(!result.length&&single.length===2&&single.every(x=>x.known)&&opposite(...single)){
      result.push(join(...single));single=[]
    }
    for(const item of single)if(!item.lang){
      const accented=item.bank.filter(q=>/[áéíóöőúüű]/i.test(q[1])).length
      item.lang=accented*4>item.bank.length?'hu':'en'
    }
    return [...result,...single]
  }
  function workbook(data,engine){
    const book=engine.read(data,{type:'array',cellFormula:true,sheetRows:5001})
    // Formatting can extend past the questions, and new workbooks have spare blank sheets.
    const sheets=book.SheetNames.filter(name=>{
      const sheet=book.Sheets[name]
      let r=-1,c=-1
      for(const [ref,cell] of Object.entries(sheet))if(ref[0]!=='!'&&(cell.f||String(cell.v??'').trim())){
        const at=engine.utils.decode_cell(ref);r=Math.max(r,at.r);c=Math.max(c,at.c)
      }
      if(r>=0)sheet['!ref']=engine.utils.encode_range({s:{r:0,c:0},e:{r,c}})
      return r>=0
    })
    if(!sheets.length)throw Error('The workbook contains no worksheets.')
    function csv(name){
      const sheet=book.Sheets[name],range=engine.utils.decode_range(sheet['!ref'])
      if(range.e.r>500||range.e.c>30)throw Error('Use up to 500 questions and 31 columns per worksheet.')
      if(Object.values(sheet).some(c=>c&&typeof c==='object'&&c.f))throw Error('Use values instead of spreadsheet formulas.')
      return engine.utils.sheet_to_csv(sheet,{blankrows:false})
    }
    const en=sheets.find(n=>languageOf(n)==='en'),hu=sheets.find(n=>languageOf(n)==='hu')
    if(en&&hu)return {lang:'both',bank:paired([{name:'book-en.csv',text:csv(en)},{name:'book-hu.csv',text:csv(hu)}])}
    const only=en||hu||(sheets.length===1&&sheets[0])
    if(!only)throw Error('Name the worksheets en and hu, or use a single worksheet.')
    const parsed=parse(csv(only))
    if(!parsed.bank)throw Error('Use the quiz template columns in your workbook.')
    return {...parsed,lang:languageOf(only)}
  }
  function toWorkbook(bank,engine){
    const book=engine.utils.book_new()
    for(const lang of ['en','hu']){
      const rows=[['Type','Question','Correct answer','Option A','Option B','Option C','Option D'],...bank.map(([type,prompt,value,hu])=>{
        if(lang==='hu'){prompt=hu?.prompt??prompt;value=hu?.answer??value}
        return [type,prompt,type==='quiz'?'A':value??'',...(type==='quiz'?value:['','','',''])]
      })]
      engine.utils.book_append_sheet(book,engine.utils.aoa_to_sheet(rows),lang)
    }
    return book
  }
  return {parse,paired,split,read,translate,workbook,toWorkbook,template:"Type,Question,Correct answer,Option A,Option B,Option C,Option D\nquiz,\"Which city is on the Danube? || Melyik város fekszik a Duna partján?\",B,Prague || Prága,Budapest,Kraków || Krakkó,Brno\nquiz,\"How many sides does a hexagon have? || Hány oldala van egy hatszögnek?\",D,Four || Négy,Five || Öt,Seven || Hét,Six || Hat\ntext,\"What is the capital of Portugal? || Mi Portugália fővárosa?\",Lisbon || Lisszabon,,,,\nhistory,\"In what year did the Berlin Wall fall? || Melyik évben omlott le a berlini fal?\",1989,,,,\nestimate,\"How many minutes are in one week? || Hány perc van egy hétben?\",10080,,,,\nmath,\"What is 15% of 240? || Mennyi 240-nek a 15 százaléka?\",36,,,,\nphysical,\"Act out an animal. Host judges the clearest mime. || Utánozz egy állatot! A játékvezető választja ki a legfelismerhetőbb alakítást.\",,,,,\ncharades,\"penguin || pingvin\",,,,,\n"}
})()
if(typeof module!=='undefined')module.exports=QuizCSV
