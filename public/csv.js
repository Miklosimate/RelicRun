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
      if(!en?.bank||!hu?.bank||en.bank.length!==hu.bank.length)throw Error('Pair both languages with equal row counts.')
      en.bank.forEach(([type,prompt,value],i)=>{
        const [other,translation,answer]=hu.bank[i]
        if(type!==other||en.keyColumns[i]!==hu.keyColumns[i]||(typeof value==='number'&&value!==answer))
          throw Error('Row '+(i+2)+' — Check matching types and answer keys.')
        const local={prompt:translation}
        if(type==='text'||type==='quiz')local.answer=answer
        bank.push([type,prompt,value,local])
      })
    }
    return bank
  }
  function workbook(data,engine){
    const book=engine.read(data,{type:'array',cellFormula:true,sheetRows:502})
    const sheets=book.SheetNames
    if(!sheets.length)throw Error('The workbook contains no worksheets.')
    function csv(name){
      const sheet=book.Sheets[name]
      const range=engine.utils.decode_range(sheet['!fullref']||sheet['!ref']||'A1')
      if(range.e.r>500||range.e.c>30)throw Error('Use up to 500 questions and 31 columns per worksheet.')
      if(Object.values(sheet).some(c=>c&&typeof c==='object'&&c.f))throw Error('Use values instead of spreadsheet formulas.')
      return engine.utils.sheet_to_csv(sheet,{blankrows:false})
    }
    const en=sheets.find(n=>n.toLowerCase()==='en'),hu=sheets.find(n=>n.toLowerCase()==='hu')
    if(en||hu){
      if(!en||!hu||sheets.length!==2)throw Error('Use exactly two worksheets named en and hu, or one bilingual worksheet.')
      return {bank:paired([{name:'book-en.csv',text:csv(en)},{name:'book-hu.csv',text:csv(hu)}])}
    }
    if(sheets.length!==1)throw Error('Use exactly two worksheets named en and hu, or one bilingual worksheet.')
    const parsed=parse(csv(sheets[0]))
    if(!parsed.bank)throw Error('Use the quiz template columns in your workbook.')
    return parsed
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
  return {parse,paired,workbook,toWorkbook,template:"Type,Question,Correct answer,Option A,Option B,Option C,Option D\nquiz,\"Which city is on the Danube? || Melyik város fekszik a Duna partján?\",B,Prague || Prága,Budapest,Kraków || Krakkó,Brno\nquiz,\"How many sides does a hexagon have? || Hány oldala van egy hatszögnek?\",D,Four || Négy,Five || Öt,Seven || Hét,Six || Hat\ntext,\"What is the capital of Portugal? || Mi Portugália fővárosa?\",Lisbon || Lisszabon,,,,\nhistory,\"In what year did the Berlin Wall fall? || Melyik évben omlott le a berlini fal?\",1989,,,,\nestimate,\"How many minutes are in one week? || Hány perc van egy hétben?\",10080,,,,\nmath,\"What is 15% of 240? || Mennyi 240-nek a 15 százaléka?\",36,,,,\nphysical,\"Act out an animal. Host judges the clearest mime. || Utánozz egy állatot! A játékvezető választja ki a legfelismerhetőbb alakítást.\",,,,,\ncharades,\"penguin || pingvin\",,,,,\n"}
})()
if(typeof module!=='undefined')module.exports=QuizCSV
