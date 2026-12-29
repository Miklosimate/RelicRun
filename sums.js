// Generated mental math. Every answer is a whole number from 0 up.
const Sums = (H=>{
  const int=(min,max)=>min+Math.floor(Math.random()*(max-min+1))
  const pick=a=>a[int(0,a.length-1)]
  const raised={2:'²',3:'³',4:'⁴',5:'⁵',6:'⁶',7:'⁷',8:'⁸',9:'⁹',10:'¹⁰'}
  // Each maker takes the level (0 easy, 1 medium, 2 hard) and returns the expression, answer and optional Hungarian text.
  const make={
    add(l){const [min,max]=[[5,40],[25,180],[150,900]][l],a=int(min,max),b=int(min,max);return [a+' + '+b,a+b]},
    sub(l){const [min,max]=[[3,30],[20,150],[120,800]][l],b=int(min,max),c=int(min,max);return [(b+c)+' − '+b,c]},
    mul(l){const a=int(...[[3,10],[6,22],[13,49]][l]),b=int(...[[2,10],[3,12],[6,19]][l]);return [a+' × '+b,a*b]},
    div(l){const c=int(...[[2,10],[6,22],[12,45]][l]),b=int(...[[2,10],[3,12],[6,19]][l]);return [b*c+' ÷ '+b,c]},
    mixed(l){
      const x=int(...[[2,10],[6,22],[12,35]][l]),y=int(...[[2,6],[3,12],[6,15]][l]),z=int(...[[1,15],[0,26],[15,99]][l])
      return [x+' × '+y+' + '+z,x*y+z]
    },
    brackets(l){
      const a=int(...[[2,9],[5,20],[12,45]][l]),b=int(...[[1,8],[3,15],[8,35]][l]),c=int(...[[2,5],[3,9],[6,15]][l])
      return pick([()=>['('+a+' + '+b+') × '+c,(a+b)*c],()=>[c+' × ('+(a+b)+' − '+b+')',a*c]])()
    },
    square(l){const a=int(...[[2,10],[5,16],[11,30]][l]);return [a+'²',a*a]},
    power(l){
      const [base,exp]=pick([
        [[2,3],[2,4],[2,5],[3,3],[4,3],[5,3],[10,3]],
        [[2,5],[2,6],[2,7],[2,8],[3,3],[3,4],[4,3],[5,3],[6,3],[10,4]],
        [[2,8],[2,9],[2,10],[3,5],[4,4],[5,4],[6,3],[7,3],[8,3],[9,3],[11,3],[12,3]]
      ][l])
      return [base+raised[exp],base**exp]
    },
    root(l){const a=int(...[[2,10],[5,16],[11,30]][l]);return ['√'+a*a,a]},
    percent(l){
      const [p,step]=pick([[[10,10],[50,2],[25,4]],[[5,20],[10,10],[20,5],[25,4],[75,4]],[[5,20],[15,20],[30,10],[35,20],[45,20],[60,5],[75,4]]][l])
      const n=step*int(...[[2,10],[3,20],[6,30]][l])
      return [p+'% of '+n,p*n/100,n+' '+p+'%-a']
    }
  }
  function clean(v){
    if(!v||!Array.isArray(v.kinds)||!v.kinds.every(k=>H.sumKinds.includes(k))||!H.sumLevels.includes(v.level))throw Error('Check the mental math settings.')
    const kinds=H.sumKinds.filter(k=>v.kinds.includes(k))
    if(!kinds.length)throw Error('Pick at least one kind of sum.')
    return {kinds,level:v.level}
  }
  function generate({kinds,level}){
    const [text,answer,hu]=make[pick(kinds)](H.sumLevels.indexOf(level))
    return {prompt:text+' = ?',answer,promptHU:hu&&hu+' = ?'}
  }
  return {clean,generate}
})(typeof require==='function'?require('./public/hex'):Hex)
if(typeof module!=='undefined')module.exports=Sums
