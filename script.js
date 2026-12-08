(function(){'use strict';
/* ===== core helpers ===== */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const NS='http://www.w3.org/2000/svg';
function h(tag,props,...kids){const e=document.createElement(tag);
  if(props)for(const k in props){const v=props[k];if(v==null||v===false)continue;
    if(k==='class')e.className=v;else if(k==='html')e.innerHTML=v;else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}
  for(const c of kids.flat(9)){if(c==null||c===false)continue;e.append(c.nodeType?c:document.createTextNode(String(c)))}return e}
function sv(tag,props,...kids){const e=document.createElementNS(NS,tag);
  if(props)for(const k in props){if(props[k]!=null)e.setAttribute(k,props[k])}
  for(const c of kids.flat(9)){if(c==null)continue;e.append(c.nodeType?c:document.createTextNode(String(c)))}return e}
const store={get(k,d){try{const v=localStorage.getItem('cnb:'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},
  set(k,v){try{localStorage.setItem('cnb:'+k,JSON.stringify(v))}catch(e){}}};
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const hex=n=>'0x'+n.toString(16).toUpperCase();
const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const W={};            // widget registry
const D={};            // diagram registry
const listeners=[];    // refresh hooks (done-state)

/* ===== syntax highlighter + code boxes ===== */
const KW=new Set('auto break case continue default do else enum extern for goto if register return sizeof static struct switch typedef union volatile while inline restrict const'.split(' '));
const TY=new Set('int char float double void long short signed unsigned FILE size_t Node Stack Queue T E Student Point bool ll u64 int32_t int64_t uint8_t uint64_t'.split(' '));
function hl(src){
  const re=/(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(^[ \t]*#[ \t]*\w+)|(\b0x[0-9a-fA-F]+\b|\b\d+\.?\d*(?:[eE][-+]?\d+)?[fFlLuU]*\b)|([A-Za-z_]\w*)([ \t]*\()?/gm;
  let out='',last=0,m;
  while((m=re.exec(src))){
    out+=esc(src.slice(last,m.index));
    if(m[1])out+='<span class="tk-c">'+esc(m[1])+'</span>';
    else if(m[2])out+='<span class="tk-s">'+esc(m[2])+'</span>';
    else if(m[3])out+='<span class="tk-p">'+esc(m[3])+'</span>';
    else if(m[4])out+='<span class="tk-n">'+esc(m[4])+'</span>';
    else{const w=m[5],p=m[6]||'';
      if(KW.has(w))out+='<span class="tk-k">'+w+'</span>'+p;
      else if(TY.has(w))out+='<span class="tk-t">'+w+'</span>'+p;
      else if(p)out+='<span class="tk-f">'+w+'</span>'+p;
      else out+=w}
    last=re.lastIndex}
  return out+esc(src.slice(last))}
function copyText(t,btn){
  const done=()=>{const o=btn.textContent;btn.textContent='copied ✓';setTimeout(()=>btn.textContent=o,1200)};
  const fb=()=>{const ta=h('textarea',{style:'position:fixed;opacity:0'});ta.value=t;document.body.append(ta);ta.select();try{document.execCommand('copy');done()}catch(e){}ta.remove()};
  try{navigator.clipboard.writeText(t).then(done,fb)}catch(e){fb()}}
$$('script[type="text/x-c"]').forEach(s=>{
  let txt=s.textContent.replace(/^\n/,'').replace(/\s+$/,''),out=null;
  const i=txt.indexOf('\n---OUT---');
  if(i>=0){out=txt.slice(i+10).replace(/^\n/,'');txt=txt.slice(0,i)}
  const box=h('div',{class:'codebox'},
    h('div',{class:'tab'},h('span',null,s.dataset.file||'code.c'),h('button',{onclick:e=>copyText(txt,e.target),'aria-label':'Copy code'},'copy')),
    h('pre',{html:hl(txt)}));
  if(out!==null)box.append(h('pre',{class:'out',html:'<span style="opacity:.6">$ ./a.out</span>\n'+esc(out)}));
  s.replaceWith(box)});

/* ===== stepper ===== */
function stepper(host,render,total,speed){
  let i=0,timer=null;
  const lab=h('span',{class:'mu'});
  const play=h('button',{class:'btn','aria-label':'Play'},'▶▶ play');
  const mk=(t,f,l)=>h('button',{class:'btn',onclick:f,'aria-label':l},t);
  const bar=h('div',{class:'ctl'},mk('⏮',()=>{stop();go(0)},'Restart'),mk('◀ back',()=>{stop();go(i-1)},'Step back'),mk('next ▶',()=>{stop();go(i+1)},'Step forward'),play,lab);
  function sp(){return typeof speed==='function'?speed():(speed||700)}
  function stop(){if(timer){clearInterval(timer);timer=null}play.textContent='▶▶ play'}
  function go(k){const t=total();i=Math.max(0,Math.min(t,k));render(i);lab.textContent='step '+i+' / '+t;if(i>=t)stop()}
  play.addEventListener('click',()=>{if(timer){stop();return}if(i>=total())go(0);play.textContent='❚❚ pause';timer=setInterval(()=>go(i+1),sp())});
  host.append(bar);
  return{go,stop,reset(){stop();go(0)},get i(){return i}}}
function widgetTitle(el,t,sub){el.append(h('div',{class:'wt'},'✏ '+t,sub?h('small',null,sub):null))}
function field(label,input){return h('label',null,label,input)}
function num(v,min,max,onin,w){const e=h('input',{type:'number',value:v,min,max,style:'width:'+(w||90)+'px'});e.addEventListener('input',()=>onin(e));return e}
function sel(opts,val,onch){const e=h('select',null,opts.map(o=>h('option',{value:Array.isArray(o)?o[0]:o},Array.isArray(o)?o[1]:o)));e.value=val;e.addEventListener('change',()=>onch(e.value));return e}

/* ===== SVG figure kit (hand-drawn look) ===== */
function Fig(Wd,Ht){
  const s=sv('svg',{viewBox:'0 0 '+Wd+' '+Ht,class:'dg',role:'img','aria-label':'diagram'});
  const shapes=sv('g',{class:'sk'}),texts=sv('g');s.append(shapes,texts);
  const A={el:s};
  A.box=(x,y,w,hh,label,o={})=>{shapes.append(sv('rect',{x,y,width:w,height:hh,rx:o.rx??7,class:'bx '+(o.c||'')+(o.dash?' dash':'')+(o.s?' s-'+o.s:'')}));if(label!=null&&label!=='')A.t(x+w/2,y+hh/2,label,{...o,a:'middle',mid:true});return A};
  A.t=(x,y,str,o={})=>{const sz=o.sz||17,L=String(str).split('\n');
    const t=sv('text',{x,y:y+(o.mid?sz*.3-(L.length-1)*(sz+3)/2:0),class:(o.mono?'m ':'')+(o.c?'c-'+o.c+' ':'')+(o.nb?'nb':''),'text-anchor':o.a||'start','font-size':sz});
    L.forEach((l,i)=>t.append(sv('tspan',{x,dy:i?sz+3:0},l)));texts.append(t);return A};
  A.ln=(x1,y1,x2,y2,o={})=>{shapes.append(sv('line',{x1,y1,x2,y2,class:'ln'+(o.c?' s-'+o.c:'')+(o.dash?' dash':'')}));return A};
  A.ar=(x1,y1,x2,y2,o={})=>{const l=sv('line',{x1,y1,x2,y2,class:'ln'+(o.c?' s-'+o.c:'')+(o.dash?' dash':'')});
    l.setAttribute('marker-end','url(#'+(o.c==='red'?'arrR':o.c==='blue'?'arrB':'arr')+')');shapes.append(l);return A};
  A.path=(d,o={})=>{const p=sv('path',{d,class:'ln'+(o.c?' s-'+o.c:'')+(o.dash?' dash':'')});
    if(o.arrow)p.setAttribute('marker-end','url(#'+(o.c==='red'?'arrR':o.c==='blue'?'arrB':'arr')+')');shapes.append(p);return A};
  A.circ=(cx,cy,r,label,o={})=>{shapes.append(sv('circle',{cx,cy,r,class:'bx '+(o.c||'')+(o.s?' s-'+o.s:'')}));if(label!=null)A.t(cx,cy,label,{...o,a:'middle',mid:true});return A};
  A.poly=(pts,label,o={})=>{shapes.append(sv('polygon',{points:pts.map(p=>p.join(',')).join(' '),class:'bx '+(o.c||'')}));
    if(label){const cx=pts.reduce((a,p)=>a+p[0],0)/pts.length,cy=pts.reduce((a,p)=>a+p[1],0)/pts.length;A.t(cx,cy,label,{...o,a:'middle',mid:true})}return A};
  A.dia=(cx,cy,hw,hh,label,o={})=>A.poly([[cx,cy-hh],[cx+hw,cy],[cx,cy+hh],[cx-hw,cy]],label,o);
  A.oval=(x,y,w,hh,label,o={})=>A.box(x,y,w,hh,label,{...o,rx:hh/2});
  A.para=(cx,y,w,hh,label,o={})=>A.poly([[cx-w/2+16,y],[cx+w/2,y],[cx+w/2-16,y+hh],[cx-w/2,y+hh]],label,o);
  return A}

/* ===== static diagrams ===== */
D.flowmax=()=>{const A=Fig(340,480),cx=140;
  A.oval(cx-55,4,110,32,'Start',{c:'g'});A.ar(cx,36,cx,56);
  A.para(cx,56,170,34,'READ a, b, c',{c:'b',sz:16});A.ar(cx,90,cx,110);
  A.box(cx-65,110,130,34,'max ← a',{c:'y'});A.ar(cx,144,cx,160);
  A.dia(cx,198,80,38,'b > max ?',{sz:16});
  A.ar(cx+80,198,230,198);A.t(236,190,'yes',{c:'green',sz:15});A.box(230,180,96,36,'max ← b',{c:'y',sz:16});
  A.ar(cx,236,cx,262);A.t(cx+6,254,'no',{c:'red',sz:15});
  A.path('M278 216 L278 246 L'+(cx+2)+' 246',{arrow:true});
  A.dia(cx,300,80,38,'c > max ?',{sz:16});
  A.ar(cx+80,300,230,300);A.t(236,292,'yes',{c:'green',sz:15});A.box(230,282,96,36,'max ← c',{c:'y',sz:16});
  A.ar(cx,338,cx,368);A.t(cx+6,358,'no',{c:'red',sz:15});
  A.path('M278 318 L278 350 L'+(cx+2)+' 350',{arrow:true});
  A.para(cx,368,170,34,'PRINT max',{c:'b',sz:16});A.ar(cx,402,cx,424);
  A.oval(cx-55,424,110,32,'End',{c:'g'});return A};
D.framework=()=>{const A=Fig(880,300),w=190,hh=64,xs=[0,230,460,690];
  const T=['1 Understand\nthe problem','2 Input &\nOutput','3 Constraints','4 Think of\nexamples','5 Create\nlogic','6 Write\npseudocode','7 Dry run','8 Write\nC code','9 Test edge\ncases','10 Debug','11 Optimize'];
  const C=['y','y','y','y','g','g','g','b','p','p','p'];
  const pos=[];xs.forEach((x,i)=>pos.push([x,0]));[690,460,230,0].forEach(x=>pos.push([x,100]));[0,230,460].forEach(x=>pos.push([x,200]));
  pos.forEach((p,i)=>A.box(p[0],p[1],w,hh,T[i],{c:C[i],sz:19}));
  for(let i=0;i<3;i++)A.ar(xs[i]+w,32,xs[i+1],32);
  A.ar(785,64,785,100);
  for(let i=0;i<3;i++){const a=[690,460,230,0];A.ar(a[i],132,a[i+1]+w,132)}
  A.ar(95,164,95,200);A.ar(190,232,230,232);A.ar(420,232,460,232);
  A.path('M650 232 L760 232 L760 270 L440 270 L440 236',{c:'red',dash:true,arrow:true});
  A.t(440,292,'repeat until all tests pass',{a:'middle',c:'red',sz:16});return A};
D.history=()=>{const A=Fig(560,230),it=[['1967','BCPL'],['1969','B · Ken Thompson'],['1972','C born · Ritchie'],['1978','K&R book'],['1989','ANSI C (C89)'],['1999','C99: //, long long'],['2011','C11: threads'],['2018','C17: bug fixes'],['2023','C23: bool, nullptr']];
  it.forEach((v,i)=>{const x=(i%3)*195,y=Math.floor(i/3)*78;A.box(x,y,170,58,v[0]+'\n'+v[1],{c:i===2?'y':'b',sz:16});if(i%3<2)A.ar(x+170,y+29,x+195,y+29)});
  A.t(280,224,'1972 Bell Labs: C was created to rewrite UNIX',{a:'middle',c:'red',sz:16});return A};
D.promote=()=>{const A=Fig(560,140),n1=['char','short','int','long'],n2=['long\nlong','float','double','long\ndouble'];
  n1.forEach((t,i)=>{A.box(i*150,0,110,44,t,{c:'b'});if(i<3)A.ar(i*150+110,22,(i+1)*150,22)});
  A.ar(505,44,505,86);
  [450,300,150,0].forEach((x,i)=>{A.box(x,86,110,50,n2[i],{c:i===0?'b':'o',sz:16});if(i<3)A.ar(x,111,x-40,111)});
  A.t(2,76,'integers ↑ widen',{sz:14,c:'mu'});A.t(2,-2,'',{});return A};
D.ifflow=()=>{const A=Fig(460,340),cx=120;
  const Y=[40,120,200];A.oval(cx-45,-4,90,24,'start',{c:'g',sz:14});
  Y.forEach((y,i)=>{A.dia(cx,y,70,28,'cond '+(i+1)+'?',{sz:15});A.ar(cx+70,y,230,y);A.t(172,y-6,'true',{c:'green',sz:14});A.box(230,y-17,100,34,'block '+'ABC'[i],{c:'g',sz:15});A.ln(330,y,400,y);
    if(i<2){A.ar(cx,y+28,cx,Y[i+1]-28);A.t(cx+6,y+46,'false',{c:'red',sz:14})}});
  A.ar(cx,28+200,cx,262);A.t(cx+6,246,'false',{c:'red',sz:14});A.box(cx-50,262,100,34,'else D',{c:'p',sz:15});
  A.el.setAttribute('viewBox','0 -34 460 384');A.ln(400,40,400,335);A.ln(cx+50,279,400,279);A.ar(400,335,cx+62,335);
  A.oval(cx-62,322,124,26,'next statement',{sz:14});return A};
D.loops=()=>{const A=Fig(570,280);
  const lp=(ox,title,kind)=>{const bx=ox+15,mx=ox+75;
    A.t(mx,276,title,{a:'middle',c:'blue',sz:19});
    if(kind==='for'){A.box(bx,0,120,28,'init',{c:'g',sz:15});A.ar(mx,28,mx,52);A.dia(mx,76,56,24,'cond?',{sz:15});A.ar(mx,100,mx,128);A.t(mx+6,118,'T',{c:'green',sz:14});
      A.box(bx,128,120,28,'body',{c:'y',sz:15});A.ar(mx,156,mx,184);A.box(bx,184,120,28,'update',{c:'b',sz:15});
      A.path('M'+bx+' 198 L'+(ox+2)+' 198 L'+(ox+2)+' 76 L'+(mx-56)+' 76',{arrow:true});A.ar(mx+56,76,ox+168,76);A.t(ox+138,68,'F',{c:'red',sz:14});A.t(ox+150,96,'exit',{sz:13,c:'mu'})}
    if(kind==='while'){A.dia(mx,40,56,24,'cond?',{sz:15});A.ar(mx,64,mx,100);A.t(mx+6,88,'T',{c:'green',sz:14});A.box(bx,100,120,28,'body',{c:'y',sz:15});
      A.path('M'+bx+' 114 L'+(ox+2)+' 114 L'+(ox+2)+' 40 L'+(mx-56)+' 40',{arrow:true});A.ar(mx+56,40,ox+168,40);A.t(ox+138,32,'F',{c:'red',sz:14});A.t(ox+150,60,'exit',{sz:13,c:'mu'});
      A.t(mx,160,'test FIRST',{a:'middle',sz:15,c:'red'})}
    if(kind==='do'){A.box(bx,10,120,28,'body',{c:'y',sz:15});A.ar(mx,38,mx,66);A.dia(mx,90,56,24,'cond?',{sz:15});
      A.path('M'+(mx+56)+' 90 L'+(ox+166)+' 90 L'+(ox+166)+' 24 L'+(bx+120)+' 24',{arrow:true});A.t(ox+130,82,'T',{c:'green',sz:14});
      A.ar(mx,114,mx,150);A.t(mx+6,138,'F',{c:'red',sz:14});A.t(mx,170,'exit',{a:'middle',sz:13,c:'mu'});A.t(mx,200,'body runs\nat least ONCE',{a:'middle',sz:15,c:'red'})}};
  lp(0,'for','for');lp(195,'while','while');lp(390,'do … while','do');return A};
D.digits=()=>{const A=Fig(560,200),v=['1234','123','12','1','0'];
  v.forEach((t,i)=>{const x=i*120;A.box(x,10,80,44,t,{c:i===4?'g':'y',mono:true,sz:18});if(i<4){A.ar(x+80,32,x+120,32);A.t(x+100,24,'÷10',{a:'middle',sz:14,c:'blue'});A.ar(x+40,54,x+40,112,{c:'red'});A.t(x+46,90,'%10',{sz:14,c:'red'});A.box(x,112,80,40,'d = '+'4321'[i],{c:'b',mono:true,sz:15})}});
  A.t(280,190,'digits come out last → first   (that is why reverse = rev*10 + d)',{a:'middle',sz:16,c:'mu'});return A};
D.callval=()=>{const A=Fig(560,230);
  A.box(0,10,230,150,'',{dash:true});A.t(115,36,'main()',{a:'middle',c:'blue'});A.box(20,50,90,40,'a = 1',{c:'g',mono:true,sz:15});A.box(20,104,90,40,'b = 2',{c:'g',mono:true,sz:15});
  A.box(310,10,250,150,'',{dash:true});A.t(435,36,'swap(int x, int y)',{a:'middle',c:'blue',sz:16});A.box(330,50,100,40,'x: 1 → 2',{c:'p',mono:true,sz:14});A.box(330,104,100,40,'y: 2 → 1',{c:'p',mono:true,sz:14});
  A.ar(110,70,330,70,{dash:true});A.ar(110,124,330,124,{dash:true});A.t(220,62,'copy',{a:'middle',sz:15,c:'red'});A.t(220,116,'copy',{a:'middle',sz:15,c:'red'});
  A.t(280,198,'swap changes only its OWN x and y.  main still has a = 1, b = 2  ✘',{a:'middle',sz:17,c:'red'});return A};
D.callstack=()=>{const A=Fig(560,230);
  A.box(20,170,280,50,'main()\nlocals: x = 5',{c:'b',sz:15});A.box(20,100,280,50,'f(n = 5)\nreturn address → main',{c:'y',sz:15});A.box(20,30,280,50,'g(k = 4)    ← running now',{c:'g',sz:16});
  A.ar(340,190,340,40,{c:'blue'});A.t(352,120,'each call\npushes a frame',{sz:16,c:'blue'});A.t(470,215,'bottom = first call',{a:'middle',sz:14,c:'mu'});
  A.t(20,16,'top of stack (lowest address)',{sz:14,c:'mu'});return A};
D.fibtree=()=>{const A=Fig(560,260);let k=0;const nodes=[];
  function build(n,d){const nd={n,d,kids:[]};if(n>=2){nd.kids=[build(n-1,d+1),build(n-2,d+1)]}nd.x=0;nodes.push(nd);return nd}
  const root=build(5,0);const order=[];(function walk(t){if(t.kids[0])walk(t.kids[0]);t.x=k++;if(t.kids[1])walk(t.kids[1])})(root);
  const sp=520/(k-1);const X=t=>20+t.x*sp,Y=t=>20+t.d*46;
  nodes.forEach(t=>t.kids.forEach(c=>A.ln(X(t),Y(t),X(c),Y(c))));
  nodes.forEach(t=>A.circ(X(t),Y(t),14,t.n,{c:t.n===3?'g':t.n===2?'p':t.n===4?'':'',sz:15}));
  A.t(560,12,'fib(3) ×2',{a:'end',sz:15,c:'green'});A.t(560,32,'fib(2) ×3',{a:'end',sz:15,c:'red'});return A};
D.arraymem=()=>{const A=Fig(560,160),v=[10,20,30,40,50];
  v.forEach((x,i)=>{const px=30+i*100;A.box(px,52,100,46,x,{c:'y',mono:true});A.t(px+50,40,'a['+i+']',{a:'middle',sz:16,c:'blue'});A.t(px+50,120,String(1000+i*4),{a:'middle',sz:15,mono:true,c:'red'})});
  A.t(30,148,'address →',{sz:14,c:'mu'});A.t(550,148,'each int = 4 bytes → addresses step by 4',{a:'end',sz:14,c:'mu'});return A};
D.window=()=>{const A=Fig(560,246);
  const a=[1,3,4,6,8,11],b=[2,1,5,1,3,2];
  A.t(10,18,'TWO POINTERS (sorted): want pair summing to 14',{sz:16,c:'blue'});
  a.forEach((x,i)=>A.box(30+i*70,30,62,40,x,{c:i===1||i===5?'g':'',mono:true}));
  A.ar(61,110,61,76,{c:'red'});A.t(61,128,'l',{a:'middle',c:'red'});A.ar(471,110,471,76,{c:'red'});A.t(471,128,'r',{a:'middle',c:'red'});A.t(280,100,'3 + 11 = 14 ✓',{a:'middle',sz:17,c:'green'});
  A.t(10,158,'SLIDING WINDOW k = 3',{sz:16,c:'blue'});
  b.forEach((x,i)=>A.box(30+i*70,170,62,40,x,{c:i>=2&&i<=4?'y':'',mono:true}));
  A.box(24,164,218,52,'',{dash:true,s:'red',c:'n'});A.box(164,164,218,52,'',{dash:true,s:'blue',c:'n'});
  A.t(30,236,'slide: new sum = old sum − left item + new right item',{sz:15,c:'red'});return A};
D.matrixmem=()=>{const A=Fig(560,200),cols=['y','g','b'];let n=1;
  for(let i=0;i<3;i++)for(let j=0;j<4;j++){A.box(j*46,i*38,46,38,n,{c:cols[i],mono:true,sz:14});n++}
  A.t(220,20,'← m[0][0..3]  row 0',{sz:15,c:'mu'});A.t(220,58,'← m[1][0..3]  row 1',{sz:15,c:'mu'});A.t(220,96,'← m[2][0..3]  row 2',{sz:15,c:'mu'});
  for(let k=0;k<12;k++){A.box(k*46,132,46,34,k+1,{c:cols[Math.floor(k/4)],mono:true,sz:14});A.t(k*46+23,182,String(k),{a:'middle',sz:13,c:'red',mono:true})}
  A.t(0,124,'in memory (one strip):',{sz:14,c:'blue'});A.t(560,198,'offset = i×COLS + j',{a:'end',sz:15,c:'red'});return A};
D.ptr1=()=>{const A=Fig(560,190);
  A.t(60,36,'x',{c:'blue'});A.box(60,44,140,56,'10',{c:'y',mono:true});A.t(60,126,'address 0x1000',{sz:15,mono:true,c:'red'});
  A.t(360,36,'p',{c:'blue'});A.box(360,44,140,56,'0x1000',{c:'g',mono:true});A.t(360,126,'address 0x2008',{sz:15,mono:true,c:'red'});
  A.ar(360,72,202,72,{c:'red'});A.t(280,62,'points to',{a:'middle',sz:15,c:'red'});A.t(280,172,'*p  means  "go to 0x1000 and use what is there"  →  10',{a:'middle',sz:17});return A};
D.ptr2=()=>{const A=Fig(560,150),n=[['pp','0x3000','0x4010'],['p','0x2008','0x3000'],['x','10','0x2008']];
  n.forEach((t,i)=>{const x=i*200;A.t(x,22,t[0],{c:'blue'});A.box(x,30,130,52,t[2]==='0x2008'&&i===2?'10':(i===0?'0x2008':'0x3000'),{c:['g','b','y'][i],mono:true,sz:16});A.t(x,104,'@ '+['0x4010','0x2008','0x3000'][i],{sz:14,mono:true,c:'red'});if(i<2)A.ar(x+130,56,x+200,56,{c:'red'})});
  A.t(280,140,'**pp  →  *p  →  x  =  10',{a:'middle',sz:17});return A};
D.memlayout=()=>{const A=Fig(560,350);
  const seg=[['Stack',10,70,'b'],['(free space)',100,56,''],['Heap',166,60,'o'],['BSS',232,36,'p'],['Data',274,36,'g'],['Text (code)',316,34,'y']];
  seg.forEach(s=>A.box(130,s[1],230,s[2],s[0]==='(free space)'?'':s[0],{c:s[3],dash:s[0]==='(free space)'}));A.t(145,134,'(free space)',{sz:16,c:'mu'});
  A.ar(330,84,330,112,{c:'red'});A.ar(330,162,330,134,{c:'red'});
  A.t(10,28,'HIGH\naddress',{sz:14,c:'mu'});A.t(10,342,'LOW address',{sz:14,c:'mu'});
  const nt=[[40,'locals, parameters,\nreturn addresses'],[190,'malloc / calloc blocks'],[250,'uninitialised globals (0)'],[292,'initialised globals, static'],[336,'machine code (read-only)']];
  nt.forEach(n=>A.t(372,n[0],n[1],{sz:15,c:'blue'}));A.t(372,128,'stack ↓ and heap ↑\ngrow toward each other',{sz:15,c:'red'});return A};
D.fileflow=()=>{const A=Fig(560,150);
  A.box(0,40,120,60,'your\nprogram',{c:'y'});A.box(190,40,170,60,'FILE * buffer\n(in RAM)',{c:'b'});A.box(430,40,130,60,'file on disk',{c:'g'});
  A.ar(120,60,190,60);A.t(155,50,'fprintf',{a:'middle',sz:14,c:'blue'});A.ar(190,84,120,84);A.t(155,102,'fscanf',{a:'middle',sz:14,c:'blue'});
  A.ar(360,70,430,70,{c:'red'});A.t(395,58,'flush',{a:'middle',sz:14,c:'red'});A.t(395,92,'fclose',{a:'middle',sz:14,c:'red'});
  A.t(280,136,'fclose(fp) empties the buffer to disk',{a:'middle',sz:16,c:'mu'});return A};
D.ll=()=>{const A=Fig(560,270);
  const row1=(y)=>{A.t(0,y-6,'singly',{sz:15,c:'mu'});A.t(12,y+34,'head',{sz:14,c:'red'});[10,20,30].forEach((v,i)=>{const x=60+i*120;A.box(x,y,48,34,v,{c:'y',mono:true,sz:15});A.box(x+48,y,36,34,'•',{c:'b'});if(i<2)A.ar(x+66,y+17,x+120,y+17)});A.ar(366,y+17,430,y+17);A.t(436,y+23,'NULL',{sz:16,c:'red'})};row1(24);
  A.t(0,94,'doubly',{sz:15,c:'mu'});[10,20,30].forEach((v,i)=>{const x=20+i*170;A.box(x,100,32,34,'•',{c:'b'});A.box(x+32,100,40,34,v,{c:'y',mono:true,sz:15});A.box(x+72,100,32,34,'•',{c:'b'});if(i<2){A.ar(x+88,108,x+170+16,108);A.ar(x+170+16,128,x+88,128)}});A.t(486,124,'NULL ←→ …',{sz:14,c:'red'});
  A.t(0,170,'circular',{sz:15,c:'mu'});[10,20,30].forEach((v,i)=>{const x=60+i*120;A.box(x,184,48,34,v,{c:'y',mono:true,sz:15});A.box(x+48,184,36,34,'•',{c:'b'});if(i<2)A.ar(x+66,201,x+120,201)});
  A.path('M366 201 L410 201 L410 250 L84 250 L84 220',{c:'red',arrow:true});A.t(420,244,'last → first',{sz:14,c:'red'});return A};
D.treeterms=()=>{const A=Fig(560,280);
  const P={A:[230,26],B:[110,98],C:[350,98],D:[50,170],E:[170,170],F:[350,170],G:[350,242]};
  [['A','B'],['A','C'],['B','D'],['B','E'],['C','F'],['F','G']].forEach(e=>A.ln(P[e[0]][0],P[e[0]][1],P[e[1]][0],P[e[1]][1]));
  Object.keys(P).forEach(k=>A.circ(P[k][0],P[k][1],18,k,{c:['A'].includes(k)?'y':['D','E','G'].includes(k)?'g':'b'}));
  A.t(262,18,'← root (no parent)',{sz:15,c:'red'});A.t(215,138,'B = parent of D, E',{sz:14,c:'blue'});A.t(84,215,'leaf (no children)',{sz:14,c:'green'});A.t(378,246,'← leaf',{sz:14,c:'green'});A.t(150,52,'edge',{sz:14,c:'mu'});
  A.t(560,30,'depth 0',{a:'end',sz:14,c:'mu'});A.t(560,102,'depth 1',{a:'end',sz:14,c:'mu'});A.t(560,174,'depth 2',{a:'end',sz:14,c:'mu'});A.t(560,246,'depth 3',{a:'end',sz:14,c:'mu'});
  A.t(10,255,'height = 3  (edges on the longest root → leaf path)',{sz:15,c:'red'});return A};
D.heaparr=()=>{const A=Fig(560,290),v=[90,70,80,40,60,20];
  const P=[[130,28],[65,98],[195,98],[30,168],[100,168],[195,168]];
  [[0,1],[0,2],[1,3],[1,4],[2,5]].forEach(e=>A.ln(P[e[0]][0],P[e[0]][1],P[e[1]][0],P[e[1]][1]));
  P.forEach((p,i)=>A.circ(p[0],p[1],19,v[i],{c:i===0?'y':'b',sz:16}));
  A.t(300,40,'max-heap rule:\nparent ≥ children',{sz:17,c:'red'});A.t(300,100,'parent(i) = (i−1)/2\nleft(i)   = 2i+1\nright(i)  = 2i+2',{sz:16,mono:true});
  v.forEach((x,i)=>{A.box(20+i*70,226,64,36,x,{c:i===0?'y':'b',mono:true});A.t(52+i*70,280,'['+i+']',{a:'middle',sz:14,c:'mu',mono:true})});
  A.t(20,216,'the same heap stored in an array →',{sz:15,c:'blue'});return A};
D.graphtypes=()=>{const A=Fig(570,190);
  const P=(ox)=>({A:[ox+30,40],B:[ox+130,40],C:[ox+30,130],D:[ox+130,130]});
  const edge=(p,q,arrow,lbl)=>{const dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy),r=15,ux=dx/L,uy=dy/L;
    const x1=p[0]+ux*(arrow?r:0),y1=p[1]+uy*(arrow?r:0),x2=q[0]-ux*(arrow?r+3:0),y2=q[1]-uy*(arrow?r+3:0);
    arrow?A.ar(x1,y1,x2,y2):A.ln(x1,y1,x2,y2);if(lbl!=null)A.t((p[0]+q[0])/2+6,(p[1]+q[1])/2-4,lbl,{sz:15,c:'red'})};
  const draw=(ox,title,mode)=>{const p=P(ox);
    const E=[['A','B',4],['A','C',2],['B','D',5],['C','D',1]];
    if(mode==='dir'){edge(p.A,p.B,1);edge(p.A,p.C,1);edge(p.B,p.D,1);edge(p.D,p.C,1)}
    else E.forEach(e=>edge(p[e[0]],p[e[1]],0,mode==='w'?e[2]:null));
    if(mode==='u')edge(p.A,p.D,0);
    Object.keys(p).forEach(k=>A.circ(p[k][0],p[k][1],15,k,{c:'y',sz:15}));A.t(ox+80,176,title,{a:'middle',sz:18,c:'blue'})};
  draw(0,'undirected','u');draw(195,'directed','dir');draw(390,'weighted','w');return A};

/* ===== widgets part 1 ===== */
W.roadmap=el=>{
  const groups=[['A','Foundations',['c0','c1','c2','c3','c4','c5']],['B','Building blocks',['c6','c7','c8','c9']],['C','Memory mastery',['c10','c11','c12','c13','c14','c15']],['D','Data structures',['c16','c17','c18','c19','c20']],['E','Algorithms & projects',['c21','c22','c23','c24','c25','plan','cheat']]];
  const wrap=h('div');
  groups.forEach(g=>{wrap.append(h('h4',{style:'margin:8px 0 4px'},'Part '+g[0]+' · '+g[1]),h('div',{class:'chips',id:'chips'+g[0]},g[2].map(id=>{const s=document.getElementById(id);
    return h('a',{class:'chip '+g[0],href:'#'+id,'data-id':id},(s.dataset.lvl.replace('LEVEL ','L').replace('UNIT ','U')+' '+s.dataset.title.split(' & ')[0]).slice(0,34))})))});
  el.append(h('div',{class:'wt'},'🗺 Roadmap: tap any chip',h('small',null,'crossed-out = chapter marked done')),wrap);
  listeners.push(()=>{const d=store.get('done',{});$$('.chip[data-id]',el).forEach(c=>c.classList.toggle('done',!!d[c.dataset.id]))})};

W.brute=el=>{widgetTitle(el,'Brute force vs smart','how many operations?');
  let N=1e6;const out=h('div');
  const s=sel([[10,'N = 10'],[1000,'N = 1,000'],[1e6,'N = 1,000,000'],[1e9,'N = 1,000,000,000'],[1e12,'N = 10¹²']],N,v=>{N=+v;draw()});s.value=1e6;
  function secs(x){const t=x/1e8;return t<1e-6?'instant':t<1?(t*1000).toFixed(2)+' ms':t<120?t.toFixed(1)+' s':t<86400*2?(t/3600).toFixed(1)+' hours':(t/86400/365).toFixed(1)+' years'}
  function row(t,ops){const w=Math.max(1,Math.log10(ops+1)/12*100);return h('div',{style:'margin:6px 0'},h('div',null,t+' → ',h('b',null,ops.toLocaleString('en-US',{maximumFractionDigits:0})+' ops'),' ≈ '+secs(ops)),h('div',{style:'height:14px;border:2px solid var(--ink);border-radius:7px;background:var(--paper)'},h('div',{style:'height:100%;width:'+w+'%;background:var(--y);border-radius:5px'})))}
  function draw(){out.replaceChildren(row('Sum 1..N with a loop',N),row('Sum 1..N with N(N+1)/2',3),row('Prime test, try every divisor 2..N−1',N-2),row('Prime test, divisors up to √N',Math.sqrt(N)),h('p',{class:'cap'},'(assuming ~100 million simple operations per second; bars are log scale)'))}
  el.append(h('div',{class:'ctl'},s),out);draw()};

W.compile=el=>{widgetTitle(el,'Compilation pipeline','click each stage');
  const st=[
   ['Source','hello.c','(you write it)','Human-readable C text. Nothing has happened yet.','#include <stdio.h>\n#define N 2\nint main(void){ printf("%d", N*3); }','—'],
   ['1 Preprocessor','hello.i','gcc -E hello.c -o hello.i','Handles every # line: pastes the header files in, replaces macros, deletes comments. Output is still C text.','/* ~800 lines of stdio.h declarations pasted here */\nint main(void){ printf("%d", 2*3); }','#include "x.h" file not found'],
   ['2 Compiler','hello.s','gcc -S hello.c','Checks syntax and types, then translates C into assembly for your CPU. Optimisations happen here.','main:\n  push rbp\n  mov  esi, 6      ; 2*3 computed at compile time\n  lea  rdi, .LC0   ; "%d"\n  call printf\n  ret','syntax errors, undeclared names, wrong types'],
   ['3 Assembler','hello.o','gcc -c hello.c','Turns assembly text into binary machine code in an object file. printf\'s address is still a blank.','7f 45 4c 46 ... 55 48 89 e5 be 06 00 00 00 ...\n(machine code; call printf = "fill in later")','rare'],
   ['4 Linker','a.out','gcc hello.o -o hello','Joins your object files with library code (printf lives in libc), fixes all addresses, adds start-up code that calls main().','ELF executable: your code + printf + _start\n→ ./hello prints 6','undefined reference to \'f\' (function never defined / file not compiled)']];
  let k=0;const btns=st.map((s,i)=>h('button',{class:'btn',onclick:()=>show(i)},s[0]));
  const info=h('div');el.append(h('div',{class:'ctl'},btns),info);
  function show(i){k=i;btns.forEach((b,j)=>b.classList.toggle('on',j===i));const s=st[i];
    info.replaceChildren(h('p',null,h('b',null,'File: '),h('code',null,s[1]),'  ',h('b',null,'Command: '),h('code',null,s[2])),h('p',null,s[3]),h('div',{class:'stat'},s[4]),h('p',{class:'r'},'Errors found here: '+s[5]),
      h('div',{class:'cap'},'source.c → .i → .s → .o → executable'))}
  show(0)};

W.types=el=>{widgetTitle(el,'Type explorer','size, range and overflow');
  const T=[['char',8,1],['unsigned char',8,0],['short',16,1],['unsigned short',16,0],['int',32,1],['unsigned int',32,0],['long long',64,1],['unsigned long long',64,0]];
  let t=T[4],v=0n;const info=h('div'),bits=h('div',{class:'stat'}),msg=h('div',{class:'msg'});
  const mx=()=>t[2]?(1n<<BigInt(t[1]-1))-1n:(1n<<BigInt(t[1]))-1n,mn=()=>t[2]?-(1n<<BigInt(t[1]-1)):0n;
  const wrap=x=>t[2]?BigInt.asIntN(t[1],x):BigInt.asUintN(t[1],x);
  const s=sel(T.map((x,i)=>[i,x[0]]),4,i=>{t=T[i];v=mx();draw('')});
  function draw(m){const b=BigInt.asUintN(t[1],v).toString(2).padStart(t[1],'0').replace(/(.{8})(?=.)/g,'$1 ');
    info.replaceChildren(h('div',{class:'stat'},'sizeof('+t[0]+') = '+t[1]/8+' byte'+(t[1]>8?'s':'')+'   ('+t[1]+' bits)\nmin = '+mn()+'\nmax = '+mx()+'\nvalue now = '+v));
    bits.textContent='bits: '+b+(t[2]?'\n(leftmost bit = sign bit, weight −2^'+(t[1]-1)+')':'');msg.textContent=m}
  el.append(h('div',{class:'ctl'},s,h('button',{class:'btn',onclick:()=>{v=wrap(v+1n);draw(v===mn()?(t[2]?'MAX + 1 wrapped to MIN! (signed overflow is undefined behaviour in C; unsigned wraps by definition)':'wrapped to 0 (defined for unsigned)'):'')}},'value + 1'),h('button',{class:'btn',onclick:()=>{v=wrap(v-1n);draw(v===mx()?'wrapped around the other way!':'')}},'value − 1'),h('button',{class:'btn',onclick:()=>{v=mx();draw('')}},'set MAX'),h('button',{class:'btn',onclick:()=>{v=mn();draw('')}},'set MIN')),info,bits,msg,
    h('p',{class:'mu'},'float: 4 bytes, ≈7 digits, up to ±3.4×10³⁸ · double: 8 bytes, ≈15 digits, up to ±1.8×10³⁰⁸'));
  v=mx();draw('')};

W.fp=el=>{widgetTitle(el,'Why 0.1 + 0.2 ≠ 0.3');
  const inp=h('input',{type:'text',value:'0.1',style:'width:110px'}),out=h('div',{class:'stat'});
  function draw(){const x=parseFloat(inp.value);if(isNaN(x)){out.textContent='enter a decimal number';return}
    out.textContent='you typed          : '+inp.value+'\nstored as double   : '+x.toFixed(25)+'\nstored as float    : '+Math.fround(x).toFixed(25)+
    '\n\n0.1 + 0.2         = '+(0.1+0.2).toFixed(20)+'\n0.1 + 0.2 == 0.3  → '+((0.1+0.2)===0.3?'1 (true)':'0 (FALSE)')+'\nfabs(a-b) < 1e-9  → '+(Math.abs(0.1+0.2-0.3)<1e-9?'1 (true) ✓':'0')+
    '\nadd 0.1 ten times = '+(()=>{let s=0;for(let i=0;i<10;i++)s+=0.1;return s.toFixed(20)})()}
  inp.addEventListener('input',draw);el.append(h('div',{class:'ctl'},field('decimal: ',inp)),out);draw()};

W.oplab=el=>{widgetTitle(el,'Operator lab','C results for int a, b');
  let a=7,b=-3;const out=h('div',{class:'scroll'});
  const ia=num(a,-1000,1000,e=>{a=e.valueAsNumber|0;draw()},80),ib=num(b,-1000,1000,e=>{b=e.valueAsNumber|0;draw()},80);
  function draw(){const z=b===0,R=[['a / b',z?'undefined: crash':Math.trunc(a/b),'integer division truncates toward 0'],['a % b',z?'undefined: crash':a%b,'sign follows a (C99)'],['(double)a / b',z?'inf':(a/b).toFixed(4),'cast BEFORE dividing'],
    ['a + b · a * b',(a+b)+' · '+(a*b),''],['a > b · a == b',(+(a>b))+' · '+(+(a===b)),'relational gives 1 or 0'],['a && b · a || b · !a',(+(!!a&&!!b))+' · '+(+(!!a||!!b))+' · '+(+!a),'non-zero = true'],
    ['a & b · a | b · a ^ b',(a&b)+' · '+(a|b)+' · '+(a^b),'bitwise (Level 15)'],['~a',~a,'= −a − 1'],['a << 1 · a >> 1',(a<<1)+' · '+(a>>1),'×2 and ÷2 (floor)'],['(a > b) ? a : b',a>b?a:b,'ternary max'],['a++ then a',a+' → '+(a+1),'post: use old value first']];
    out.replaceChildren(h('table',{class:'ht'},h('tr',null,['expression','result','note'].map(x=>h('th',null,x))),R.map(r=>h('tr',null,h('td',null,h('code',null,r[0])),h('td',null,String(r[1])),h('td',{class:'mu'},r[2])))))}
  el.append(h('div',{class:'ctl'},field('a = ',ia),field('b = ',ib)),out);draw()};

W.ifcheck=el=>{widgetTitle(el,'Condition checker','see which tests fire');
  const P={leap:{n:'Leap year',f:[['year',2024]],run:v=>{const y=v[0],a=y%4===0,b=y%100!==0,c=y%400===0;return{s:[[y+' % 4 == 0',a],[y+' % 100 != 0',b],[y+' % 400 == 0',c]],r:(a&&b)||c?y+' is a LEAP year':y+' is NOT a leap year',note:'(a && b) || c'}}},
   tri:{n:'Triangle',f:[['a',3],['b',4],['c',5]],run:v=>{const[a,b,c]=v,ok=a+b>c&&a+c>b&&b+c>a,s=[[a+'+'+b+' > '+c,a+b>c],[a+'+'+c+' > '+b,a+c>b],[b+'+'+c+' > '+a,b+c>a]];
     if(!ok)return{s,r:'NOT a valid triangle'};const e=(a===b)+(b===c)+(a===c);s.push(['all three equal',a===b&&b===c],['exactly two equal',e===1]);return{s,r:a===b&&b===c?'valid: equilateral':e===1?'valid: isosceles':'valid: scalene'}}},
   grade:{n:'Grade ladder',f:[['marks',82]],run:v=>{const m=v[0],L=[['m < 0 || m > 100',m<0||m>100,'Invalid'],['m >= 90',m>=90,'A'],['m >= 75',m>=75,'B'],['m >= 50',m>=50,'C']];const s=[];let r='Fail';let hit=false;
     for(const l of L){if(hit){s.push([l[0]+'  (skipped)',null]);continue}s.push([l[0],l[1]]);if(l[1]){r=l[2];hit=true}}return{s,r:'Result: '+r}}},
   quad:{n:'Quadratic',f:[['a',1],['b',-3],['c',2]],run:v=>{const[a,b,c]=v;if(a===0)return{s:[['a != 0',false]],r:'not quadratic (a = 0): linear equation'};const d=b*b-4*a*c;const s=[['a != 0',true],['D = b²−4ac = '+d,null],['D > 0',d>0],['D == 0',d===0]];
     return{s,r:d>0?'two real roots: '+((-b+Math.sqrt(d))/(2*a)).toFixed(3)+' and '+((-b-Math.sqrt(d))/(2*a)).toFixed(3):d===0?'one root: '+(-b/(2*a)).toFixed(3):'complex roots (D < 0)'}}}};
  let k='leap',vals=P.leap.f.map(x=>x[1]);const ins=h('span',{class:'ctl'}),out=h('div');
  function build(){vals=P[k].f.map(x=>x[1]);ins.replaceChildren(...P[k].f.map((f,i)=>field(f[0]+' = ',num(f[1],-9999,99999,e=>{vals[i]=e.valueAsNumber||0;draw()},80))));draw()}
  function draw(){const r=P[k].run(vals);out.replaceChildren(h('div',{class:'stat'},r.s.map(x=>h('div',null,(x[1]===null?'  · ':x[1]?'✓ TRUE   ':'✗ false  ')+x[0]))),h('div',{class:'big gn'},r.r))}
  el.append(h('div',{class:'ctl'},sel(Object.keys(P).map(x=>[x,P[x].n]),'leap',v=>{k=v;build()}),ins),out);build()};

W.looptrace=el=>{widgetTitle(el,'Loop tracer','watch the variables change');
  let prog='sum',n=6,m=18;const code=h('pre',{class:'stat'}),tbl=h('div',{class:'scroll'}),res=h('div',{class:'big gn'});
  const progs={
   sum:{n:'sum 1..n',c:'int sum = 0;\nfor (int i = 1; i <= n; i++)\n    sum += i;',cols:['i','sum'],run(n){const r=[['-',0]];let s=0;for(let i=1;i<=n;i++){s+=i;r.push([i,s])}return[r,'sum = '+s]}},
   fact:{n:'factorial',c:'long long f = 1;\nfor (int i = 2; i <= n; i++)\n    f *= i;',cols:['i','f'],run(n){const r=[['-',1n]];let f=1n;for(let i=2;i<=Math.min(n,20);i++){f*=BigInt(i);r.push([i,f])}return[r,n+'! = '+f+(n>20?'  (stopped at 20!: longer overflows long long)':'')]}},
   rev:{n:'reverse number',c:'int rev = 0;\nwhile (n > 0) {\n    int d = n % 10;\n    rev = rev*10 + d;\n    n /= 10;\n}',cols:['n','d = n%10','rev'],run(n){const r=[[n,'-',0]];let x=n,rv=0;while(x>0){const d=x%10;rv=rv*10+d;x=Math.floor(x/10);r.push([x,d,rv])}return[r,'reversed = '+rv]}},
   dsum:{n:'sum of digits',c:'int s = 0;\nwhile (n > 0) {\n    s += n % 10;\n    n /= 10;\n}',cols:['n','s'],run(n){const r=[[n,0]];let x=n,s=0;while(x>0){s+=x%10;x=Math.floor(x/10);r.push([x,s])}return[r,'digit sum = '+s]}},
   gcd:{n:'gcd(n, m)',c:'while (b != 0) {\n    int t = a % b;\n    a = b;\n    b = t;\n}\n// answer = a',cols:['a','b','a % b'],run(n,m){const r=[];let a=n,b=m;while(b){r.push([a,b,a%b]);const t=a%b;a=b;b=t}r.push([a,0,'-']);return[r,'gcd = '+a+'   lcm = '+(n&&m?n/a*m:0)]}},
   fib:{n:'fibonacci',c:'int a = 0, b = 1;\nfor (int i = 0; i < n; i++) {\n    printf("%d ", a);\n    int next = a + b;\n    a = b;  b = next;\n}',cols:['i','a (printed)','b','next'],run(n){const r=[];let a=0,b=1;for(let i=0;i<n;i++){r.push([i,a,b,a+b]);const t=a+b;a=b;b=t}return[r,'first '+n+' terms printed']}},
   prime:{n:'is n prime?',c:'if (n < 2) return 0;\nfor (int i = 2; i*i <= n; i++)\n    if (n % i == 0) return 0;   // divisor found\nreturn 1;',cols:['i','i*i','n % i'],run(n){const r=[];if(n<2)return[r,n+' is not prime (< 2)'];let p=true;for(let i=2;i*i<=n;i++){r.push([i,i*i,n%i]);if(n%i===0){p=false;break}}return[r,n+(p?' is PRIME':' is NOT prime')+'  ('+r.length+' divisions instead of '+(n-2)+')']}}};
  let rows=[],st;
  function build(){const p=progs[prog];code.textContent=p.c;const[r,t]=p.run(n,m);rows=r;res.textContent='';st&&st.go(0);draw(0,t)}
  function draw(i,t){const p=progs[prog];tbl.replaceChildren(h('table',{class:'tr'},h('tr',null,p.cols.map(c=>h('th',null,c))),rows.slice(0,Math.max(1,i)).map((r,j,a)=>h('tr',{class:j===a.length-1?'cur':''},r.map(x=>h('td',null,String(x)))))));
    res.textContent=i>=rows.length?(t||progs[prog].run(n,m)[1]):''}
  const nin=num(n,0,999999999,e=>{n=Math.max(0,e.valueAsNumber|0);build()},110),min=num(m,0,9999,e=>{m=Math.max(0,e.valueAsNumber|0);build()},80);
  el.append(h('div',{class:'ctl'},sel(Object.keys(progs).map(x=>[x,progs[x].n]),'sum',v=>{prog=v;build()}),field('n = ',nin),field('m = (gcd only) ',min)),h('div',{class:'cols'},code,h('div',null,tbl)));
  st=stepper(el,i=>draw(i),()=>rows.length,600);el.append(res);build()};

W.pattern=el=>{widgetTitle(el,'Pattern generator','spaces + symbols per row');
  const pats={rt:['Right triangle',n=>[...Array(n)].map((_,i)=>'*'.repeat(i+1))],inv:['Inverted triangle',n=>[...Array(n)].map((_,i)=>'*'.repeat(n-i))],
   pyr:['Pyramid',n=>[...Array(n)].map((_,i)=>' '.repeat(n-1-i)+'*'.repeat(2*i+1))],ipy:['Inverted pyramid',n=>[...Array(n)].map((_,i)=>' '.repeat(i)+'*'.repeat(2*(n-i)-1))],
   dia:['Diamond',n=>{const t=[...Array(n)].map((_,i)=>' '.repeat(n-1-i)+'*'.repeat(2*i+1));return t.concat(t.slice(0,-1).reverse())}],
   hsq:['Hollow square',n=>[...Array(n)].map((_,i)=>[...Array(n)].map((_,j)=>i===0||j===0||i===n-1||j===n-1?'*':' ').join(''))],
   hpy:['Hollow pyramid',n=>[...Array(n)].map((_,i)=>{const w=2*i+1;return ' '.repeat(n-1-i)+(i===n-1?'*'.repeat(w):'*'+' '.repeat(Math.max(0,w-2))+(w>1?'*':''))})],
   flo:['Floyd\'s triangle',n=>{let k=1;return[...Array(n)].map((_,i)=>[...Array(i+1)].map(()=>String(k++).padStart(3)).join(''))}],
   pas:['Pascal\'s triangle',n=>[...Array(n)].map((_,i)=>{let c=1,s=' '.repeat((n-1-i)*2);for(let j=0;j<=i;j++){s+=String(c).padStart(4);c=c*(i-j)/(j+1)}return s})],
   alp:['Alphabet triangle',n=>[...Array(n)].map((_,i)=>[...Array(i+1)].map((_,j)=>String.fromCharCode(65+j)).join(''))],
   num:['1 / 12 / 123',n=>[...Array(n)].map((_,i)=>[...Array(i+1)].map((_,j)=>j+1).join(''))],
   xx:['X pattern',n=>[...Array(n)].map((_,i)=>[...Array(n)].map((_,j)=>i===j||i+j===n-1?'*':' ').join(''))]};
  let k='pyr',n=5;const out=h('pre',{class:'stat',style:'line-height:1.2;font-size:15px'}),tb=h('div',{class:'scroll'});
  function draw(){const L=pats[k][1](n);out.textContent=L.join('\n');
    tb.replaceChildren(h('table',{class:'tr'},h('tr',null,['row i','spaces','symbols'].map(x=>h('th',null,x))),L.map((l,i)=>h('tr',null,h('td',null,i+1),h('td',null,l.length-l.trimStart().length),h('td',null,l.replace(/\s/g,'').length)))))}
  el.append(h('div',{class:'ctl'},sel(Object.keys(pats).map(x=>[x,pats[x][0]]),k,v=>{k=v;draw()}),field('rows n = ',h('input',{type:'range',min:2,max:9,value:n,oninput:e=>{n=+e.target.value;draw()}}))),h('div',{class:'cols'},out,tb));draw()};

/* recursion stack */
W.recstack=el=>{widgetTitle(el,'Recursion stack viewer','calls push, returns pop');
  let fn='fact',n=4;const view=h('div'),msg=h('div',{class:'msg big'});let ev=[];
  const F={fact:{n:'factorial(n)',max:8},fib:{n:'fib(n)',max:6},sum:{n:'sum(n) = n + sum(n−1)',max:9},pow:{n:'2^n',max:8}};
  function gen(){ev=[];let calls=0;const st=[];
    const snap=m=>ev.push({s:st.slice(),m});
    function f(k){calls++;const nm=fn+'('+k+')';st.push(nm);snap('CALL '+nm);let r;
      if(fn==='fact'){r=k<=1?1:k*f(k-1)}else if(fn==='fib'){r=k<2?k:f(k-1)+f(k-2)}else if(fn==='sum'){r=k<=0?0:k+f(k-1)}else{r=k<=0?1:2*f(k-1)}
      snap('RETURN '+nm+' = '+r);st.pop();return r}
    const r=f(n);ev.push({s:[],m:'✔ answer = '+r+'   ·   total calls: '+calls});ev.unshift({s:[],m:'press next ▶ to start'})}
  function draw(i){const e=ev[i];view.replaceChildren(h('div',{class:'stack'},e.s.map((x,j)=>h('div',{class:j===e.s.length-1?'top':''},x))));msg.textContent=e.m}
  const st=stepper(el,draw,()=>ev.length-1,450);
  const ctl=h('div',{class:'ctl'},sel(Object.keys(F).map(x=>[x,F[x].n]),fn,v=>{fn=v;n=Math.min(n,F[fn].max);ni.value=n;gen();st.go(0)}),field('n = ',null));
  const ni=num(n,1,9,e=>{n=Math.max(1,Math.min(F[fn].max,e.valueAsNumber|0));gen();st.go(0)},70);ctl.lastChild.append(ni);
  el.insertBefore(ctl,el.children[1]);el.append(view,msg,h('p',{class:'cap'},'fib(30) would make 2,692,537 calls. That is why DP / memoisation matters.'));gen();st.go(0)};
/* fix: title placement */
W.hanoi=el=>{widgetTitle(el,'Tower of Hanoi','2ⁿ − 1 moves');
  let n=3,moves=[];const pegs=h('div',{style:'display:flex;gap:10px;margin:8px 0'}),msg=h('div',{class:'msg big'});
  function gen(){moves=[];(function mv(k,a,b,c){if(!k)return;mv(k-1,a,c,b);moves.push([k,a,c]);mv(k-1,b,a,c)})(n,0,1,2)}
  function draw(i){const P=[[],[],[]];for(let d=n;d>=1;d--)P[0].push(d);for(let j=0;j<i;j++){const m=moves[j];P[m[1]].pop();P[m[2]].push(m[0])}
    pegs.replaceChildren(...P.map((p,x)=>h('div',{style:'flex:1;min-width:0;min-height:'+(n*24+30)+'px;display:flex;flex-direction:column-reverse;align-items:center;gap:2px;border-bottom:4px solid var(--ink);padding-bottom:2px;background:linear-gradient(var(--ink),var(--ink)) center/3px 100% no-repeat'},
      p.map(d=>h('div',{style:'width:'+(18+d*16)+'%;height:20px;border:2px solid var(--ink);border-radius:6px;background:var(--'+['y','g','b','p','o'][d%5]+');font-size:12px;text-align:center;line-height:16px'},d)),h('b',{style:'position:absolute'},'' ))));
    msg.textContent=i===0?'start: all disks on peg A (A, B, C left → right)':i<=moves.length?'move '+i+'/'+moves.length+': disk '+moves[i-1][0]+' from '+'ABC'[moves[i-1][1]]+' → '+'ABC'[moves[i-1][2]]+(i===moves.length?'   ✔ done':''):''}
  el.append(h('div',{class:'ctl'},field('disks: ',sel([1,2,3,4,5],3,v=>{n=+v;gen();st.go(0)}))));
  const st=stepper(el,draw,()=>moves.length,500);el.append(pegs,msg);gen();st.go(0)};

W.bsearch=el=>{widgetTitle(el,'Binary search','halve the range each step');
  let a=[],key=0,steps=[];const cells=h('div',{class:'cells'}),msg=h('div',{class:'msg big'});
  function fresh(){const s=new Set();while(s.size<15)s.add(rnd(1,60));a=[...s].sort((x,y)=>x-y);key=a[rnd(0,14)];ki.value=key;gen()}
  function gen(){steps=[];let lo=0,hi=a.length-1;steps.push({lo,hi,mid:-1,m:'search '+key+' in the sorted array: lo=0, hi=14'});
    while(lo<=hi){const mid=lo+((hi-lo)>>1);if(a[mid]===key){steps.push({lo,hi,mid,m:'a['+mid+'] = '+a[mid]+' == '+key+'  FOUND at index '+mid,f:1});return}
      if(a[mid]<key){steps.push({lo,hi,mid,m:'a['+mid+'] = '+a[mid]+' < '+key+' → throw away left half: lo = '+(mid+1)});lo=mid+1}else{steps.push({lo,hi,mid,m:'a['+mid+'] = '+a[mid]+' > '+key+' → throw away right half: hi = '+(mid-1)});hi=mid-1}}
    steps.push({lo,hi,mid:-1,m:'lo > hi → '+key+' is NOT in the array (return −1)'})}
  function draw(i){const s=steps[Math.min(i,steps.length-1)];cells.replaceChildren(...a.map((v,j)=>h('div',{class:'cell'+(j===s.mid?(s.f?' g':' hl'):''),style:j<s.lo||j>s.hi?'opacity:.3':''},h('small',null,j),v)));msg.textContent=s.m}
  const ki=num(0,0,99,e=>{key=e.valueAsNumber|0;gen();st.go(0)},70);
  el.append(h('div',{class:'ctl'},field('key = ',ki),h('button',{class:'btn',onclick:()=>{fresh();st.go(0)}},'new array')));
  const st=stepper(el,draw,()=>steps.length-1,800);el.append(cells,msg);fresh();st.go(0)};

W.sort=el=>{widgetTitle(el,'Sorting visualiser','compare · swap · done');
  let alg='bubble',size=14,base=[],steps=[],spd=120;const bars=h('div',{class:'bars'}),msg=h('div',{class:'stat'});
  function shuffle(){base=[...Array(size)].map(()=>rnd(5,100))}
  function gen(){const a=base.slice(),S=[];let c=0,w=0;const done=new Set();
    const push=(act,kind)=>S.push({a:a.slice(),act:act||[],kind,done:new Set(done),c,w});
    const swap=(i,j)=>{[a[i],a[j]]=[a[j],a[i]];w++;push([i,j],'swap')};
    push([],'');
    if(alg==='bubble'){for(let p=0;p<size-1;p++){let sw=0;for(let j=0;j<size-1-p;j++){c++;push([j,j+1],'cmp');if(a[j]>a[j+1]){swap(j,j+1);sw=1}}done.add(size-1-p);if(!sw)break}}
    else if(alg==='selection'){for(let i=0;i<size-1;i++){let m=i;for(let j=i+1;j<size;j++){c++;push([j,m],'cmp');if(a[j]<a[m])m=j}if(m!==i)swap(i,m);done.add(i)}}
    else if(alg==='insertion'){for(let i=1;i<size;i++){let j=i;while(j>0){c++;push([j-1,j],'cmp');if(a[j-1]>a[j]){swap(j-1,j);j--}else break}}}
    else if(alg==='merge'){(function ms(l,r){if(l>=r)return;const m=(l+r)>>1;ms(l,m);ms(m+1,r);const t=[];let i=l,j=m+1;while(i<=m&&j<=r){c++;t.push(a[i]<=a[j]?a[i++]:a[j++])}while(i<=m)t.push(a[i++]);while(j<=r)t.push(a[j++]);for(let k=0;k<t.length;k++){a[l+k]=t[k];w++;push([l+k],'swap')}})(0,size-1)}
    else{(function qs(l,r){if(l>=r){if(l===r)done.add(l);return}const p=a[r];let i=l-1;for(let j=l;j<r;j++){c++;push([j,r],'cmp');if(a[j]<=p){i++;if(i!==j)swap(i,j)}}if(i+1!==r)swap(i+1,r);done.add(i+1);qs(l,i);qs(i+2,r)})(0,size-1)}
    for(let i=0;i<size;i++)done.add(i);push([],'done');steps=S}
  function draw(i){const s=steps[Math.min(i,steps.length-1)];bars.replaceChildren(...s.a.map((v,j)=>h('div',{class:s.done.has(j)?'s':s.act.includes(j)?(s.kind==='swap'?'c':'a'):'',style:'height:'+v+'%'},size<=18?v:'')));
    msg.textContent='comparisons: '+s.c+'   writes/swaps: '+s.w+'   '+(s.kind==='done'?'✔ sorted':'')}
  const info={bubble:'O(n²) · stable · early exit makes best case O(n)',selection:'O(n²) always · few swaps (≤ n−1)',insertion:'O(n²) worst, O(n) nearly-sorted · great for small/almost sorted data',merge:'O(n log n) always · needs extra array · yellow = value written into place',quick:'O(n log n) average, O(n²) worst · green = pivot placed for good'};
  const note=h('p',{class:'cap'});
  const rebuild=()=>{gen();note.textContent=info[alg];st.go(0)};
  el.append(h('div',{class:'ctl'},sel([['bubble','Bubble'],['selection','Selection'],['insertion','Insertion'],['merge','Merge'],['quick','Quick (Lomuto)']],alg,v=>{alg=v;rebuild()}),field('size ',h('input',{type:'range',min:6,max:30,value:size,onchange:e=>{size=+e.target.value;shuffle();rebuild()}})),field('speed ',h('input',{type:'range',min:20,max:500,value:spd,style:'direction:rtl',oninput:e=>{spd=+e.target.value}})),h('button',{class:'btn',onclick:()=>{shuffle();rebuild()}},'🔀 shuffle')));
  const st=stepper(el,draw,()=>steps.length-1,()=>spd);el.append(bars,msg,note);shuffle();rebuild()};

W.kadane=el=>{widgetTitle(el,'Kadane: max subarray','extend or restart?');
  let arr=[-2,1,-3,4,-1,2,1,-5,4],rows=[],best;const cells=h('div',{class:'cells'}),tb=h('div',{class:'scroll'}),msg=h('div',{class:'msg big'});
  function gen(){rows=[];let cur=arr[0],bs=arr[0],cs=0,s=0,e=0;rows.push({i:0,cur,bs,s:0,e:0,cs:0,m:'start: cur = best = a[0] = '+arr[0]});
    for(let i=1;i<arr.length;i++){let m;if(arr[i]>cur+arr[i]){cur=arr[i];cs=i;m='a[i] alone ('+arr[i]+') beats cur+a[i] → RESTART at '+i}else{cur+=arr[i];m='extend: cur = cur + a[i] = '+cur}
      if(cur>bs){bs=cur;s=cs;e=i;m+='  ·  new best!'}rows.push({i,cur,bs,s,e,cs,m})}best={bs,s,e}}
  function draw(k){const r=rows[Math.min(k,rows.length-1)];cells.replaceChildren(...arr.map((v,j)=>h('div',{class:'cell'+(j>=r.s&&j<=r.e?' g':j>=r.cs&&j<=r.i?' hl':'')+(j>r.i?'':''),style:j>r.i?'opacity:.4':''},h('small',null,j),v)));
    tb.replaceChildren(h('table',{class:'tr'},h('tr',null,['i','a[i]','cur','best'].map(x=>h('th',null,x))),rows.slice(0,k+1).map((q,j,a)=>h('tr',{class:j===a.length-1?'cur':''},h('td',null,q.i),h('td',null,arr[q.i]),h('td',null,q.cur),h('td',null,q.bs)))));
    msg.textContent=r.m+(k>=rows.length-1?'   ✔ max sum = '+best.bs+' (indices '+best.s+'..'+best.e+')':'')}
  const inp=h('input',{type:'text',value:arr.join(','),style:'width:min(100%,300px)',oninput:e=>{const v=e.target.value.split(',').map(x=>parseInt(x.trim(),10)).filter(x=>!isNaN(x)).slice(0,14);if(v.length){arr=v;gen();st.go(0)}}});
  el.append(h('div',{class:'ctl'},field('array: ',inp)));const st=stepper(el,draw,()=>rows.length-1,800);el.append(cells,tb,msg);gen();st.go(0)};

W.matrix=el=>{widgetTitle(el,'Matrix explorer','hover a cell for its memory offset');
  let n=4,mode='main',st=null;const grid=h('div',{style:'display:grid;gap:3px;width:fit-content'}),msg=h('div',{class:'msg'}),side=h('div');
  const spiral=()=>{const o=[];let t=0,b=n-1,l=0,r=n-1;while(t<=b&&l<=r){for(let j=l;j<=r;j++)o.push([t,j]);t++;for(let i=t;i<=b;i++)o.push([i,r]);r--;if(t<=b){for(let j=r;j>=l;j--)o.push([b,j]);b--}if(l<=r){for(let i=b;i>=t;i--)o.push([i,l]);l++}}return o};
  const modes={main:['Main diagonal  i==j',(i,j)=>i===j],anti:['Anti-diagonal  i+j==n−1',(i,j)=>i+j===n-1],upper:['Upper triangle  j>i',(i,j)=>j>i],border:['Boundary',(i,j)=>!i||!j||i===n-1||j===n-1],spiral:['Spiral order',null],transpose:['Transpose',null],rotate:['Rotate 90° clockwise',null]};
  function draw(k){const sp=spiral();grid.style.gridTemplateColumns='repeat('+n+',54px)';const cells=[];
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){let on=false,lab=i*n+j+1;
      if(modes[mode][1])on=modes[mode][1](i,j);else if(mode==='spiral'){const p=sp.findIndex(q=>q[0]===i&&q[1]===j);on=p<k;lab=p<k?p+1:lab}
      cells.push(h('div',{class:'cell'+(on?' hl':''),style:'min-width:0;padding:6px 0',title:'m['+i+']['+j+'] offset '+(i*n+j),onmouseenter:()=>msg.textContent='m['+i+']['+j+']  → offset = '+i+'×'+n+' + '+j+' = '+(i*n+j)+' elements = '+(i*n+j)*4+' bytes from base'},lab))}
    grid.replaceChildren(...cells);side.replaceChildren();
    if(mode==='transpose'||mode==='rotate'){const g=h('div',{style:'display:grid;gap:3px;width:fit-content;grid-template-columns:repeat('+n+',54px)'});
      for(let i=0;i<n;i++)for(let j=0;j<n;j++){const v=mode==='transpose'?j*n+i+1:(n-1-j)*n+i+1;g.append(h('div',{class:'cell g',style:'min-width:0;padding:6px 0'},v))}
      side.append(h('b',null,mode==='transpose'?'result: t[j][i] = a[i][j]':'result: transpose, then reverse each row'),g)}}
  const spd=()=>{if(mode==='spiral'){stw.style.display='';st.go(0)}else{stw.style.display='none';draw(0)}};
  el.append(h('div',{class:'ctl'},sel(Object.keys(modes).map(x=>[x,modes[x][0]]),mode,v=>{mode=v;spd()}),sel([3,4,5],4,v=>{n=+v;spd()})));
  const stw=h('div');st=stepper(stw,draw,()=>n*n,350);el.append(stw,h('div',{class:'cols'},grid,side),msg);spd()};

W.strmem=el=>{widgetTitle(el,'String in memory','the invisible \\0');
  let txt='HELLO',size=8,erase=false;const cells=h('div',{class:'cells'}),info=h('div',{class:'stat'});
  function draw(){const L=txt.length;const arr=[];const total=Math.max(size,L+1);
    for(let i=0;i<total;i++){let ch,cls='',code;if(i<L){ch=txt[i];code=txt.charCodeAt(i);cls=' b'}else if(i===L&&!erase){ch='\\0';code=0;cls=' g'}else{ch='?';code='junk';cls=''}
      if(i>=size){cls=' p'}arr.push(h('div',{class:'cell'+cls,style:'min-width:46px'},h('small',null,'['+i+']'),ch,h('small',null,code)))}
    cells.replaceChildren(...arr);
    const over=L+1>size;info.textContent='strlen(s) = '+L+'   (counts up to \\0)\nbytes needed = '+(L+1)+'   (length + 1 for \\0)\nbuffer size = '+size+(over?'\n⚠ BUFFER OVERFLOW: '+(L+1-size)+' byte(s) written past the array (red cells) → undefined behaviour':'\nfits ✔')+(erase?'\n⚠ no \\0: printf keeps reading into junk memory until it happens to hit a 0':'')}
  el.append(h('div',{class:'ctl'},field('text: ',h('input',{type:'text',value:txt,maxlength:12,style:'width:150px',oninput:e=>{txt=e.target.value;draw()}})),field('char buf[ ] size ',h('input',{type:'range',min:2,max:14,value:size,oninput:e=>{size=+e.target.value;draw()}})),field('',h('label',null,h('input',{type:'checkbox',onchange:e=>{erase=e.target.checked;draw()}}),' erase the \\0'))),cells,info);draw()};

/* ===== widgets part 2 ===== */
W.memsim=el=>{widgetTitle(el,'Pointer memory simulator','step through, watch addresses & values');
  const V=(n,t,a,v)=>({n,t,a,v});
  const SC={
   basics:{n:'Pointer basics',lines:['int a = 10, b = 20;','int *p = &a;','*p = 30;','p = &b;','*p = *p + 5;','int **pp = &p;','**pp = 1;','*pp = &a;'],
    ops:[s=>s.push(V('a','int',0x1000,10),V('b','int',0x1004,20)),s=>s.push(V('p','int *',0x1008,0x1000)),s=>{s[0].v=30},s=>{s[2].v=0x1004},s=>{s[1].v+=5},s=>s.push(V('pp','int **',0x1010,0x1008)),s=>{s[1].v=1},s=>{s[2].v=0x1000}],
    why:['two ints created side by side (4 bytes apart)','p stores the ADDRESS of a','*p = go to the address in p → a becomes 30','p now stores b\'s address; a is untouched','*p is b → b = 20 + 5','pp stores the address of p','**pp: pp → p → b, so b = 1','*pp is p itself → p now points to a again']},
   swap:{n:'swap(&a, &b)',lines:['int a = 1, b = 2;   // in main','swap(&a, &b);       // pa, pb receive addresses','int t = *pa;','*pa = *pb;','*pb = t;','}                   // swap returns, its variables die'],
    ops:[s=>s.push(V('a','int',0x2000,1),V('b','int',0x2004,2)),s=>s.push(V('pa','int *',0x1F00,0x2000),V('pb','int *',0x1F08,0x2004)),s=>s.push(V('t','int',0x1EFC,s[0].v)),s=>{s[0].v=s[1].v},s=>{s[1].v=s[4].v+0*0},s=>{s.splice(2,3)}],
    why:['main\'s variables','copies of the ADDRESSES (call by value still!), but they lead to main\'s a and b','t = value at pa = 1','a = value at pb = 2','b = t = 1','frame popped: pa, pb, t vanish. a=2, b=1 stay swapped ✔']}};
  let key='basics',states=[];
  function build(){const sc=SC[key];states=[[]];let cur=[];sc.ops.forEach(op=>{cur=cur.map(x=>({...x}));op(cur);states.push(cur)});
    if(key==='swap'){/* fix t reference: recompute explicitly */states[5]=states[4].map(x=>({...x,v:x.n==='b'?1:x.v}))}}
  const code=h('div',{class:'stat'}),tbl=h('div',{class:'scroll'}),why=h('div',{class:'msg big'});
  function draw(i){const sc=SC[key],cur=states[i],prev=states[Math.max(0,i-1)];
    code.replaceChildren(...sc.lines.map((l,j)=>h('div',{style:j===i-1?'background:var(--y);font-weight:700':j>=i?'opacity:.45':''},(j===i-1?'▶ ':'  ')+l)));
    tbl.replaceChildren(h('table',{class:'tr'},h('tr',null,['name','type','address','value','points to'].map(x=>h('th',null,x))),
      cur.map(x=>{const ch=(prev.find(y=>y.n===x.n)||{}).v!==x.v||!prev.find(y=>y.n===x.n);const isP=x.t.includes('*');const tgt=isP?cur.find(y=>y.a===x.v):null;
       return h('tr',{class:ch&&i>0?'cur':''},h('td',null,x.n),h('td',null,x.t),h('td',null,hex(x.a)),h('td',null,isP?hex(x.v):x.v),h('td',null,isP?(tgt?tgt.n+' ('+hex(tgt.a)+')':'—'):''))})));
    why.textContent=i===0?'press next ▶':sc.why[i-1]}
  el.append(h('div',{class:'ctl'},sel(Object.keys(SC).map(x=>[x,SC[x].n]),key,v=>{key=v;build();st.go(0)})));
  const st=stepper(el,draw,()=>states.length-1,1100);el.append(h('div',{class:'cols'},code,tbl),why);build();st.go(0)};

W.ptrarith=el=>{widgetTitle(el,'Pointer arithmetic','p + 1 moves by sizeof(type)');
  let size=4,k=0;const mem=h('div',{class:'cells'}),info=h('div',{class:'stat'});
  const T=[['char',1],['short',2],['int',4],['double',8]];
  function draw(){const total=24,els=total/size;k=Math.max(0,Math.min(els-1,k));const cs=[];
    for(let b=0;b<total;b++){const e=Math.floor(b/size);cs.push(h('div',{class:'cell'+(e===k?' hl':e%2?' b':''),style:'min-width:30px;font-size:11px;padding:2px 2px'},h('small',null,(0x1000+b).toString(16)),b%size===0?'a['+e+']':'·'))}
    mem.replaceChildren(...cs);info.textContent='int-like array of '+els+' elements, each '+size+' byte(s)\np = a + '+k+'   →   address = 0x1000 + '+k+' × '+size+' = '+hex(0x1000+k*size)+'\n*p = a['+k+']          (highlighted bytes)\np + 1 would be '+hex(0x1000+(k+1)*size)+'  (moved by '+size+', not by 1)'}
  el.append(h('div',{class:'ctl'},sel(T.map(x=>[x[1],x[0]+'*  (size '+x[1]+')']),4,v=>{size=+v;k=0;draw()}),h('button',{class:'btn',onclick:()=>{k++;draw()}},'p++'),h('button',{class:'btn',onclick:()=>{k--;draw()}},'p--'),h('button',{class:'btn',onclick:()=>{k+=2;draw()}},'p += 2'),h('button',{class:'btn',onclick:()=>{k=0;draw()}},'reset')),mem,info);draw()};

W.heap=el=>{widgetTitle(el,'Heap simulator','malloc · free · leaks · dangling');
  const N=24;let blocks=[],ptrs={A:null,B:null,C:null,D:null},nm='A',sz=4,idc=0;const grid=h('div',{class:'cells'}),pt=h('div',{class:'stat'}),msg=h('div',{class:'msg big'});
  const live=b=>!b.freed,ref=b=>Object.values(ptrs).some(p=>p&&p.blk===b&&!b.freed);
  function covered(){const c=Array(N).fill(null);blocks.filter(live).forEach(b=>{for(let i=b.start;i<b.start+b.size;i++)c[i]=b});return c}
  function alloc(){const c=covered();let run=0,at=-1;for(let i=0;i<N;i++){run=c[i]?0:run+1;if(run===sz){at=i-sz+1;break}}
    const old=ptrs[nm];let lost='';if(old&&!old.blk.freed&&blocks.filter(b=>ptrs[nm]&&ptrs[nm].blk===b).length&&Object.values(ptrs).filter(p=>p&&p.blk===old.blk).length===1)lost='  ⚠ the old block of '+nm+' lost its only pointer → MEMORY LEAK';
    if(at<0){ptrs[nm]=null;msg.textContent='malloc('+sz+') returned NULL: no free run of '+sz+' cells (fragmentation or full)'+lost;draw();return}
    const b={id:++idc,name:nm,start:at,size:sz,freed:false};blocks.push(b);ptrs[nm]={blk:b};msg.textContent=nm+' = malloc('+sz+')  → cells '+at+'…'+(at+sz-1)+lost;draw()}
  function free(){const p=ptrs[nm];if(!p)msg.textContent='free(NULL) is safe: nothing happens';else if(p.blk.freed)msg.textContent='💥 DOUBLE FREE of '+nm+': undefined behaviour (heap corruption / abort)';else{p.blk.freed=true;msg.textContent='free('+nm+'): block returned. '+nm+' is now a DANGLING pointer: set '+nm+' = NULL!'}draw()}
  function nul(){const p=ptrs[nm];ptrs[nm]=null;msg.textContent=!p?nm+' was already NULL':p.blk.freed?nm+' = NULL after free ✔ (best practice)':'⚠ '+nm+' = NULL without free → the block is now unreachable: LEAK';draw()}
  function write(){const p=ptrs[nm];msg.textContent=!p?'💥 *'+nm+' = 1 with NULL → segmentation fault':p.blk.freed?'💥 USE AFTER FREE: *'+nm+' = 1 writes to memory you no longer own (may "work" today, corrupt data tomorrow)':'*'+nm+' = 1  ✔ fine (block is live)';draw()}
  function quit(){const l=blocks.filter(live);msg.textContent=l.length?'exit: '+l.reduce((a,b)=>a+b.size,0)+' cells were never freed ('+l.map(b=>b.name).join(', ')+') → leak report!':'exit: all memory freed ✔ no leaks'}
  function draw(){const c=covered();grid.replaceChildren(...c.map((b,i)=>h('div',{class:'cell'+(b?(ref(b)?' g':' p'):''),style:'min-width:30px;padding:3px 2px'},h('small',null,i),b?(i===b.start?b.name:'▪'):'·')));
    pt.textContent=Object.keys(ptrs).map(k=>{const p=ptrs[k];return k+' = '+(!p?'NULL':p.blk.freed?'0x'+(p.blk.start*4).toString(16)+'  (DANGLING)':'0x'+(p.blk.start*4).toString(16)+'  → live, '+p.blk.size+' cells')}).join('\n')+'\n(green = reachable block · red = leaked: live but no pointer)'}
  const b=(t,f)=>h('button',{class:'btn',onclick:f},t);
  el.append(h('div',{class:'ctl'},field('pointer ',sel(['A','B','C','D'],'A',v=>nm=v)),field('size ',num(4,1,12,e=>sz=Math.max(1,Math.min(12,e.valueAsNumber|0)),60))),
   h('div',{class:'ctl'},b('p = malloc(size)',alloc),b('free(p)',free),b('p = NULL',nul),b('*p = 1',write),b('exit program',quit),b('reset',()=>{blocks=[];ptrs={A:null,B:null,C:null,D:null};msg.textContent='';draw()})),grid,pt,msg);draw()};

W.padding=el=>{widgetTitle(el,'Struct padding explorer','member order changes sizeof');
  const T=[['char',1],['short',2],['int',4],['long long',8],['double',8],['char *',8]];let f=[0,2,0];const cells=h('div',{class:'cells'}),info=h('div',{class:'stat'});
  function draw(){let off=0,max=1;const L=[];f.forEach(i=>{const[n,s]=T[i];max=Math.max(max,s);const a=Math.ceil(off/s)*s;L.push({n,s,a,pad:a-off});off=a+s});const tot=Math.ceil(off/max)*max;
    const cs=[];const cl=['y','g','b','o','p'];L.forEach((x,k)=>{for(let q=0;q<x.pad;q++)cs.push(h('div',{class:'cell',style:'min-width:26px;padding:3px 0;opacity:.6;background:repeating-linear-gradient(45deg,var(--paper),var(--paper) 3px,var(--line) 3px,var(--line) 6px)'},'pad'));
      for(let q=0;q<x.s;q++)cs.push(h('div',{class:'cell '+cl[k%5],style:'min-width:26px;padding:3px 0'},q===0?x.n.replace('long long','ll').replace('char *','ptr'):'·'))});
    for(let q=off;q<tot;q++)cs.push(h('div',{class:'cell',style:'min-width:26px;padding:3px 0;opacity:.6;background:repeating-linear-gradient(45deg,var(--paper),var(--paper) 3px,var(--line) 3px,var(--line) 6px)'},'pad'));
    cells.replaceChildren(...cs);const sum=f.reduce((a,i)=>a+T[i][1],0);
    info.textContent=L.map(x=>'offset '+String(x.a).padStart(2)+'  '+x.n+(x.pad?'   (after '+x.pad+' padding byte'+(x.pad>1?'s':'')+')':'')).join('\n')+'\n\nsum of members = '+sum+'   sizeof(struct) = '+tot+'   wasted = '+(tot-sum)+' bytes'}
  const ctl=h('div',{class:'ctl'},T.map((t,i)=>h('button',{class:'btn',onclick:()=>{if(f.length<9){f.push(i);draw()}}},'+ '+t[0])),h('button',{class:'btn bad',onclick:()=>{f.pop();draw()}},'remove last'),h('button',{class:'btn on',onclick:()=>{f.sort((a,b)=>T[b][1]-T[a][1]);draw()}},'sort big → small'));
  el.append(ctl,cells,info);draw()};

W.fmode=el=>{widgetTitle(el,'fopen mode chooser','file starts as "ABC", we then write "XY"');
  const M={r:['r',1,0,0,0,'start','error: writing is not allowed (fails)','file must exist, else fopen returns NULL'],w:['w',0,1,1,1,'start','XY','old content ERASED even if you write nothing'],a:['a',0,1,1,0,'end (always)','ABCXY','safe for logs: never overwrites'],
   'r+':['r+',1,1,0,0,'start','XYC','overwrites from the start; file must exist'],'w+':['w+',1,1,1,1,'start','XY','erases first; can read back after rewind()'],'a+':['a+',1,1,1,0,'reads from start, writes at end','ABCXY','reading starts at the beginning; every write appends']};
  const out=h('div');let m='w';
  function draw(){const x=M[m],yn=v=>v?'✓ yes':'✗ no';out.replaceChildren(h('div',{class:'codebox-lite stat'},'FILE *fp = fopen("data.txt", "'+m+'");  // add b for binary: "'+m.replace('+','')+'b'+(m.includes('+')?'+':'')+'"'),
   h('table',{class:'ht'},[['can read',yn(x[1])],['can write',yn(x[2])],['creates if missing',yn(x[3])],['erases old content',yn(x[4])],['position',x[5]],['after writing "XY"',h('b',null,x[6])]].map(r=>h('tr',null,h('td',null,r[0]),h('td',null,r[1])))),h('p',{class:'cap'},x[7]))}
  el.append(h('div',{class:'ctl'},Object.keys(M).map(k=>h('button',{class:'btn',onclick:e=>{m=k;$$('.btn',el).forEach(b=>b.classList.remove('on'));e.target.classList.add('on');draw()}},k))),out);draw();$$('.btn',el)[1].classList.add('on')};

W.macro=el=>{widgetTitle(el,'Macro expansion','text replacement, no maths!');
  let e='2+3';const out=h('div',{class:'stat'});
  function ev(s){try{if(!/^[0-9+\-*()% .]+$/.test(s))return'?';const r=Function('"use strict";return ('+s+')')();return Number.isFinite(r)?r:'?'}catch(x){return'?'}}
  function draw(){const bad=e+' * '+e,good='(('+e+') * ('+e+'))';out.textContent='#define SQ_BAD(x) x * x\n#define SQ(x) ((x) * (x))\n\nSQ_BAD('+e+')  →  '+bad+'   =  '+ev(bad)+'\nSQ('+e+')      →  '+good+'   =  '+ev(good)+'\n\n'+(ev(bad)!==ev(good)?'⚠ different! precedence changed the meaning (the preprocessor only pasted text).':'same this time, but try 2+3.')}
  el.append(h('div',{class:'ctl'},field('argument x = ',h('input',{type:'text',value:e,style:'width:130px',oninput:ev2=>{e=ev2.target.value||'0';draw()}}))),out);draw()};

W.bits=el=>{widgetTitle(el,'8-bit playground','click a bit to flip it');
  let A=0b00101101,B=0b01100110;const rows=h('div'),tbl=h('div',{class:'scroll'});
  const bin=x=>(x&255).toString(2).padStart(8,'0'),sg=x=>(x&255)>127?(x&255)-256:(x&255);
  function bitrow(name,get,set){return h('div',{class:'ctl'},h('b',{style:'width:24px'},name),h('div',{class:'cells'},[7,6,5,4,3,2,1,0].map(k=>h('button',{class:'cell'+(get()>>k&1?' hl':''),style:'cursor:pointer;min-width:38px;font-size:16px','aria-label':'bit '+k,onclick:()=>{set(get()^(1<<k));draw()}},h('small',null,'2^'+k),get()>>k&1))))}
  function draw(){rows.replaceChildren(bitrow('A',()=>A,v=>A=v),bitrow('B',()=>B,v=>B=v));
    const R=[['A',A],['B',B],['A & B',A&B],['A | B',A|B],['A ^ B',A^B],['~A',~A],['A << 1 (top bit lost)',A<<1],['A >> 1',A>>1],['−A  (= ~A + 1)',-A]];
    tbl.replaceChildren(h('table',{class:'ht'},h('tr',null,['expression','8-bit binary','unsigned','signed (two\'s compl.)','hex'].map(x=>h('th',null,x))),R.map(r=>h('tr',null,h('td',null,r[0]),h('td',{style:'font-family:var(--mono)'},bin(r[1])),h('td',null,r[1]&255),h('td',null,sg(r[1])),h('td',{style:'font-family:var(--mono)'},'0x'+(r[1]&255).toString(16).toUpperCase().padStart(2,'0'))))))}
  el.append(rows,h('div',{class:'ctl'},h('button',{class:'btn',onclick:()=>{A=rnd(0,255);B=rnd(0,255);draw()}},'random A,B'),h('button',{class:'btn',onclick:()=>{A=0b11111111;draw()}},'A = 255 (−1 signed)'),h('button',{class:'btn',onclick:()=>{A=0b10000000;draw()}},'A = 128 (−128 signed)')),tbl);draw()};

W.bigo=el=>{widgetTitle(el,'Growth of functions','why constants do not matter, but shape does');
  const C=[['O(1)',()=>1,'var(--ink2)'],['O(log n)',n=>Math.log2(n),'var(--green)'],['O(n)',n=>n,'var(--blue)'],['O(n log n)',n=>n*Math.log2(n),'var(--orange)'],['O(n²)',n=>n*n,'var(--red)'],['O(2ⁿ)',n=>Math.pow(2,n),'#b04fd6']];
  const wd=560,ht=280,L=44,B=30,xmax=30,ymax=200;const svg=sv('svg',{viewBox:'0 0 '+wd+' '+ht,class:'dg',style:'width:100%;height:auto'});const tb=h('div',{class:'scroll'});let N=1000;
  svg.append(sv('line',{x1:L,y1:ht-B,x2:wd-10,y2:ht-B,class:'ln'}),sv('line',{x1:L,y1:10,x2:L,y2:ht-B,class:'ln'}));
  [0,50,100,150,200].forEach(y=>{const py=ht-B-y/ymax*(ht-B-10);svg.append(sv('line',{x1:L,y1:py,x2:wd-10,y2:py,stroke:'var(--line)','stroke-width':1}),sv('text',{x:L-6,y:py+4,'text-anchor':'end','font-size':12,style:'fill:var(--muted);font-family:var(--mono)'},y))});
  [5,10,15,20,25,30].forEach(x=>svg.append(sv('text',{x:L+(x-1)/(xmax-1)*(wd-L-14),y:ht-B+16,'text-anchor':'middle','font-size':12,style:'fill:var(--muted);font-family:var(--mono)'},x)));
  svg.append(sv('text',{x:wd/2,y:ht-4,'text-anchor':'middle','font-size':14,style:'fill:var(--muted)'},'input size n →  (operations ↑, clipped at 200)'));
  C.forEach(c=>{const pts=[];for(let n=1;n<=xmax;n+=.5){const y=Math.min(ymax,c[1](n));pts.push((L+(n-1)/(xmax-1)*(wd-L-14)).toFixed(1)+','+(ht-B-y/ymax*(ht-B-10)).toFixed(1))}svg.append(sv('polyline',{points:pts.join(' '),fill:'none',stroke:c[2],'stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'}))});
  const leg=h('div',{class:'chips',style:'margin:6px 0'},C.map(c=>h('span',{class:'chip',style:'border-color:'+c[2]+';color:var(--ink)'},c[0])));
  function draw(){const f=x=>x>1e15?'astronomical':x>=1e9?x.toExponential(1):Math.round(x).toLocaleString('en-US');const t=x=>{const s=x/1e8;return s<1e-3?'instant':s<1?(s*1e3).toFixed(0)+' ms':s<3600?s.toFixed(1)+' s':s<86400*365?(s/3600).toFixed(0)+' h':s<1e12?(s/86400/365).toExponential(1)+' years':'longer than the universe'};
    tb.replaceChildren(h('table',{class:'ht'},h('tr',null,['complexity','operations for n = '+N.toLocaleString('en-US'),'time @ 10⁸ ops/s'].map(x=>h('th',null,x))),C.map(c=>{const v=c[0]==='O(2ⁿ)'?(N>1000?Infinity:Math.pow(2,N)):c[1](N);return h('tr',null,h('td',null,c[0]),h('td',null,v===Infinity?'astronomical':f(v)),h('td',null,v===Infinity?'longer than the universe':t(v)))})))}
  el.append(svg,leg,h('div',{class:'ctl'},field('table for n = ',sel([[10,'10'],[100,'100'],[1000,'1,000'],[100000,'100,000'],[1000000,'1,000,000']],1000,v=>{N=+v;draw()}))),tb);draw()};

W.llist=el=>{widgetTitle(el,'Linked list lab','insert · delete · reverse · find middle');
  let L=[10,20,30,40,50],hlSet=new Set(),anim=null;const view=h('div',{class:'scroll'}),msg=h('div',{class:'msg big'}),vin=num(60,-99,999,()=>{},80);
  const node=(v,c)=>h('span',{style:'display:inline-flex;align-items:center'},h('span',{class:'cell '+(c||''),style:'min-width:44px'},v),h('span',{class:'cell b',style:'min-width:20px'},'•'),h('span',{style:'margin:0 4px;font-size:20px'},'→'));
  function chain(a,lbl,c){return h('div',{style:'white-space:nowrap;margin:4px 0'},h('b',{class:'r',style:'margin-right:6px'},lbl),a.map((v,i)=>node(v,hlSet.has(i)?'hl':c)),h('b',{class:'r'},'NULL'))}
  function draw(){if(anim){const k=anim.k,rev=L.slice(0,k).reverse(),rest=L.slice(k);view.replaceChildren(chain(rev,'prev','g'),chain(rest,'cur'),h('p',{class:'cap'},k<L.length?'next = cur→next;  cur→next = prev;  prev = cur;  cur = next':'cur is NULL → prev is the new head'))}
    else view.replaceChildren(chain(L,'head'))}
  const v=()=>vin.valueAsNumber|0;const go=(f,m)=>()=>{if(anim)return;hlSet=new Set();f();msg.textContent=m();draw()};
  let mm='';
  el.append(h('div',{class:'ctl'},field('value ',vin),h('button',{class:'btn',onclick:go(()=>{L.unshift(v());mm='push_front: new node → next = old head, head = new  (O(1))'},()=>mm)},'insert at head'),
    h('button',{class:'btn',onclick:go(()=>{L.push(v());mm='push_back: walk to the last node (O(n)), link it'},()=>mm)},'insert at tail'),
    h('button',{class:'btn',onclick:go(()=>{const i=L.indexOf(v());if(i<0)mm=v()+' not found: list unchanged';else{L.splice(i,1);mm='removed '+v()+': previous node\'s next skips it, then free()'}},()=>mm)},'delete value'),
    h('button',{class:'btn',onclick:go(()=>{let s=0,f=0;const tr=[];while(f<L.length&&f+1<L.length+0&&true){tr.push('slow@'+s+' fast@'+f);s++;f+=2;if(f>=L.length-0&&f!==L.length)break;if(f>=L.length)break}hlSet=new Set([Math.floor(L.length/2)]);mm='middle = '+L[Math.floor(L.length/2)]+' (slow moves 1, fast moves 2; when fast hits the end, slow is in the middle)'},()=>mm)},'find middle')),
    h('div',{class:'ctl'},h('button',{class:'btn on',onclick:()=>{if(!anim){anim={k:0};msg.textContent='reverse: flip one pointer per click';}else if(anim.k<L.length){anim.k++}else{L.reverse();anim=null;msg.textContent='reversed ✔ O(n) time, O(1) space';}draw()}},'reverse (click repeatedly)'),h('button',{class:'btn bad',onclick:()=>{L=[];anim=null;msg.textContent='empty list: head = NULL';draw()}},'clear')),view,msg);draw()};

W.stack=el=>{widgetTitle(el,'Stack (LIFO)','array of size 6');
  let S=[],c=1;const MAX=6;const view=h('div',{class:'stack',style:'min-height:230px'}),msg=h('div',{class:'msg big'}),info=h('div',{class:'stat'});
  function draw(){view.replaceChildren(...S.map((x,i)=>h('div',{class:i===S.length-1?'top':''},x+(i===S.length-1?'   ← top':''))));info.textContent='top = '+(S.length-1)+'   size = '+S.length+'/'+MAX+'   isEmpty = '+(S.length===0?1:0)}
  const b=(t,f,cl)=>h('button',{class:'btn '+(cl||''),onclick:()=>{f();draw()}},t);
  el.append(h('div',{class:'ctl'},b('push',()=>{if(S.length===MAX)msg.textContent='💥 STACK OVERFLOW: array full';else{S.push(c++*7%100);msg.textContent='push → top++ then a[top] = value'}}),b('pop',()=>{if(!S.length)msg.textContent='💥 UNDERFLOW: nothing to pop';else msg.textContent='pop → returned '+S.pop()+', top--'}),b('peek',()=>{msg.textContent=S.length?'peek = '+S[S.length-1]+' (not removed)':'empty'}),b('clear',()=>{S=[];msg.textContent=''},'bad')),h('div',{class:'cols'},view,h('div',null,info,msg)));draw()};

W.stackapp=el=>{widgetTitle(el,'Stack at work','brackets · postfix · infix→postfix');
  let mode='br',txt={br:'{[()]}(',pf:'5 1 2 + 4 * + 3 -',ip:'A+B*C-(D/E)'},steps=[];const view=h('div'),msg=h('div',{class:'msg big'}),inp=h('input',{type:'text',style:'width:min(100%,300px)',value:txt.br,oninput:e=>{txt[mode]=e.target.value;gen();st.go(0)}});
  function gen(){steps=[{s:[],o:'',m:'press next ▶'}];const t=txt[mode];
    if(mode==='br'){const s=[],pr={')':'(',']':'[','}':'{'};let bad=false;for(const ch of t){if('([{'.includes(ch)){s.push(ch);steps.push({s:s.slice(),m:'"'+ch+'" opener → push'})}else if(pr[ch]){if(s.length&&s[s.length-1]===pr[ch]){s.pop();steps.push({s:s.slice(),m:'"'+ch+'" closer matches top → pop'})}else{steps.push({s:s.slice(),m:'"'+ch+'" closer but top is '+(s.length?'"'+s[s.length-1]+'"':'EMPTY')+' → NOT balanced ✘'});bad=true;break}}}
      if(!bad)steps.push({s:s.slice(),m:s.length?'end: '+s.length+' opener(s) left on stack → NOT balanced ✘':'end: stack empty → BALANCED ✔'})}
    else if(mode==='pf'){const s=[];for(const tk of t.split(/\s+/).filter(Boolean)){if(/^-?\d+(\.\d+)?$/.test(tk)){s.push(+tk);steps.push({s:s.slice(),m:'number '+tk+' → push'})}else if(s.length>=2&&'+-*/'.includes(tk)){const b=s.pop(),a=s.pop();const r=tk==='+'?a+b:tk==='-'?a-b:tk==='*'?a*b:a/b;s.push(r);steps.push({s:s.slice(),m:'"'+tk+'" → pop b='+b+', pop a='+a+', push a'+tk+'b = '+r})}else{steps.push({s:s.slice(),m:'bad token "'+tk+'" / not enough operands'});break}}
      steps.push({s:s.slice(),m:'result = top of stack = '+(s.length===1?s[0]:'(invalid expression)')})}
    else{const P={'+':1,'-':1,'*':2,'/':2,'^':3},s=[];let out='';for(const ch of t.replace(/\s/g,'')){
      if(/[A-Za-z0-9]/.test(ch)){out+=ch;steps.push({s:s.slice(),o:out,m:'operand "'+ch+'" → straight to output'})}
      else if(ch==='('){s.push(ch);steps.push({s:s.slice(),o:out,m:'"(" → push'})}
      else if(ch===')'){while(s.length&&s[s.length-1]!=='(')out+=s.pop();s.pop();steps.push({s:s.slice(),o:out,m:'")" → pop to output until "("'})}
      else if(P[ch]){while(s.length&&s[s.length-1]!=='('&&(P[s[s.length-1]]>P[ch]||(P[s[s.length-1]]===P[ch]&&ch!=='^')))out+=s.pop();s.push(ch);steps.push({s:s.slice(),o:out,m:'operator "'+ch+'" → pop higher/equal precedence to output, then push'})}}
      while(s.length)out+=s.pop();steps.push({s:[],o:out,m:'end: pop everything → postfix = '+out})}}
  function draw(i){const x=steps[Math.min(i,steps.length-1)];view.replaceChildren(h('div',{class:'cols'},h('div',{class:'stack'},x.s.map((q,j)=>h('div',{class:j===x.s.length-1?'top':''},String(q)))),mode==='ip'?h('div',{class:'stat'},'output: '+(x.o||'')):null));msg.textContent=x.m}
  el.append(h('div',{class:'ctl'},sel([['br','Bracket matching'],['pf','Evaluate postfix'],['ip','Infix → postfix']],'br',v=>{mode=v;inp.value=txt[v];gen();st.go(0)}),inp));
  const st=stepper(el,draw,()=>steps.length-1,700);el.append(view,msg);gen();st.go(0)};

W.cqueue=el=>{widgetTitle(el,'Queue: simple vs circular','capacity 6');
  const N=6;let circ=true,a,f,cnt,r,c;const view=h('div',{class:'cells'}),msg=h('div',{class:'msg big'}),info=h('div',{class:'stat'});
  function reset(){a=Array(N).fill(null);f=0;cnt=0;r=-1;c=1;msg.textContent='';draw()}
  function enq(){const v=c++*3%50;if(circ){if(cnt===N)msg.textContent='FULL (count == N)';else{a[(f+cnt)%N]=v;cnt++;msg.textContent='enqueue '+v+' at index (front+count)%N = '+((f+cnt-1)%N)}}else{if(r===N-1)msg.textContent='FULL! rear reached the end — even though '+(a.filter(x=>x===null).length)+' slot(s) are free (wasted space)';else{a[++r]=v;msg.textContent='enqueue '+v+' at rear='+r}}draw()}
  function deq(){if(circ){if(!cnt)msg.textContent='EMPTY';else{msg.textContent='dequeue '+a[f];a[f]=null;f=(f+1)%N;cnt--}}else{if(f>r)msg.textContent='EMPTY (but rear is still '+r+')';else{msg.textContent='dequeue '+a[f];a[f]=null;f++}}draw()}
  function draw(){const rear=circ?(cnt?(f+cnt-1)%N:-1):r,fr=circ?(cnt?f:-1):(f<=r?f:-1);view.replaceChildren(...a.map((v,i)=>h('div',{class:'cell'+(v!==null?' y':''),style:'min-width:56px;padding:6px 4px'},h('small',null,'['+i+']'),v===null?'·':v,h('small',{class:'r'},(i===fr?'FRONT ':'')+(i===rear?'REAR':'')))));
    info.textContent=circ?'circular: index = (index + 1) % N   count = '+cnt+'   front = '+f:'simple: front = '+f+'   rear = '+r+'   (both only move forward)'}
  el.append(h('div',{class:'ctl'},sel([['c','Circular queue'],['s','Simple queue']],'c',v=>{circ=v==='c';reset()}),h('button',{class:'btn',onclick:enq},'enqueue'),h('button',{class:'btn',onclick:deq},'dequeue'),h('button',{class:'btn bad',onclick:reset},'reset')),view,info,msg);reset()};

W.bst=el=>{widgetTitle(el,'Binary search tree','insert · delete · traversals');
  let root=null,timer=null;const holder=h('div',{class:'scroll'}),msg=h('div',{class:'stat'}),vin=num(40,0,99,()=>{},70);
  const ins=(n,v)=>!n?{v,l:null,r:null}:(v<n.v?n.l=ins(n.l,v):v>n.v?n.r=ins(n.r,v):0,n);
  const mn=n=>{while(n.l)n=n.l;return n};
  const del=(n,v)=>{if(!n)return null;if(v<n.v)n.l=del(n.l,v);else if(v>n.v)n.r=del(n.r,v);else{if(!n.l)return n.r;if(!n.r)return n.l;const s=mn(n.r);n.v=s.v;n.r=del(n.r,s.v)}return n};
  const ht=n=>n?1+Math.max(ht(n.l),ht(n.r)):0,cn=n=>n?1+cn(n.l)+cn(n.r):0;
  const trav={in:n=>n?[...trav.in(n.l),n.v,...trav.in(n.r)]:[],pre:n=>n?[n.v,...trav.pre(n.l),...trav.pre(n.r)]:[],post:n=>n?[...trav.post(n.l),...trav.post(n.r),n.v]:[],lvl:n=>{const o=[],q=n?[n]:[];while(q.length){const x=q.shift();o.push(x.v);x.l&&q.push(x.l);x.r&&q.push(x.r)}return o}};
  function draw(act=[],text){const pos=new Map();let k=0;(function lay(n,d){if(!n)return;lay(n.l,d+1);pos.set(n,[k++,d]);lay(n.r,d+1)})(root,0);
    const Wd=Math.max(300,k*44+20),Ht=Math.max(100,ht(root)*58+30),A=Fig(Wd,Ht);
    (function ed(n){if(!n)return;[n.l,n.r].forEach(c=>{if(c){const p=pos.get(n),q=pos.get(c);A.ln(p[0]*44+30,p[1]*58+24,q[0]*44+30,q[1]*58+24)}ed(c)})})(root);
    pos.forEach((p,n)=>A.circ(p[0]*44+30,p[1]*58+24,18,n.v,{c:act.includes(n.v)?'g':'y',sz:16}));
    holder.replaceChildren(root?A.el:h('p',{class:'mu'},'empty tree: insert something'));const H=ht(root),C=cn(root);
    msg.textContent=text||('nodes = '+C+'   height = '+H+(C>3&&H===C?'\n⚠ this tree is a stick (like a linked list): searching is O(n). Balanced trees (AVL) avoid this.':'\nBST rule: left < node < right. inorder prints the values SORTED.'))}
  const run=t=>{clearInterval(timer);const o=trav[t](root);let i=0;draw([],t+'order: …');timer=setInterval(()=>{i++;draw(o.slice(0,i),t+'order: '+o.slice(0,i).join(', '));if(i>=o.length)clearInterval(timer)},450)};
  const b=(t,f,c)=>h('button',{class:'btn '+(c||''),onclick:f},t);
  el.append(h('div',{class:'ctl'},field('value ',vin),b('insert',()=>{root=ins(root,vin.valueAsNumber|0);draw()}),b('delete',()=>{root=del(root,vin.valueAsNumber|0);draw()}),b('random tree',()=>{root=null;for(let i=0;i<7;i++)root=ins(root,rnd(5,95));draw()}),b('sorted inserts (bad)',()=>{root=null;[10,20,30,40,50].forEach(x=>root=ins(root,x));draw()}),b('clear',()=>{root=null;draw()},'bad')),
   h('div',{class:'ctl'},b('inorder (L Root R)',()=>run('in'),'on'),b('preorder (Root L R)',()=>run('pre'),'on'),b('postorder (L R Root)',()=>run('post'),'on'),b('level order (queue)',()=>run('lvl'),'on')),holder,msg);
  [50,30,70,20,40,60,80].forEach(x=>root=ins(root,x));draw()};

/* ===== syllabus edition: extra diagrams & widgets ===== */
D.cpu=()=>{const A=Fig(780,420);
  A.t(390,22,'Von Neumann model of a digital computer',{a:'middle',sz:20,c:'red'});
  A.box(10,150,140,80,'INPUT\nkeyboard · mouse\nscanner',{c:'b',sz:15});
  A.box(250,50,290,230,'',{c:'y',dash:1});A.t(395,76,'CPU (processor)',{a:'middle',sz:18});
  A.box(268,90,120,56,'Control Unit\nfetch · decode',{c:'g',sz:15});
  A.box(408,90,114,56,'ALU\n+ − × ÷ < > =',{c:'p',sz:15});
  A.box(268,170,254,44,'Registers: PC · IR · ACC',{c:'o',sz:15});
  A.t(395,250,'cache inside / next to the CPU',{a:'middle',sz:14,c:'mu'});
  A.box(630,150,140,80,'OUTPUT\nmonitor · printer\nspeaker',{c:'b',sz:15});
  A.ar(150,190,250,190);A.ar(540,190,630,190);
  A.box(250,330,290,56,'MAIN MEMORY  (RAM · ROM)',{c:'g',sz:16});
  A.ar(360,280,360,330);A.ar(440,330,440,280);
  A.box(590,330,180,56,'SECONDARY STORAGE\nHDD · SSD · pen drive',{c:'b',sz:14});
  A.ar(540,358,590,358);A.ar(590,370,540,370);
  A.t(10,330,'Buses carry:\n• data  • address  • control',{sz:14,c:'mu'});
  A.t(10,110,'1. fetch  2. decode\n3. execute  4. store',{sz:14,c:'red'});
  return A};
D.fcsym=()=>{const A=Fig(780,250);
  const lab=(x,s,sub)=>{A.t(x,176,s,{a:'middle',sz:16});A.t(x,198,sub,{a:'middle',sz:13,c:'mu'})};
  A.oval(15,30,110,44,'Start/Stop',{c:'g',sz:14});lab(70,'Terminator','begin / end');
  A.para(215,30,120,44,'Read / Print',{c:'b',sz:14});lab(215,'Input/Output','read, print');
  A.box(300,30,110,44,'x = x + 1',{c:'y',sz:14});lab(355,'Process','calculation');
  A.dia(500,52,60,34,'x > 0 ?',{sz:14});lab(500,'Decision','yes / no');
  A.circ(620,52,22,'A',{c:'p'});lab(620,'Connector','jump on page');
  A.box(690,30,80,44,'',{c:'o'});A.ln(702,30,702,74);A.ln(758,30,758,74);A.t(730,52,'f()',{a:'middle',mid:true,sz:14});lab(730,'Sub-routine','function call');
  A.ar(60,120,160,120);A.t(200,125,'Flow line (direction of control)',{sz:15});
  A.t(10,235,'Rules: one Start, at least one Stop · flow top→bottom, left→right · every decision has two labelled exits',{sz:14,c:'red'});
  return A};
D.fcsum=()=>{const A=Fig(450,380),cx=140;
  A.oval(cx-50,4,100,30,'Start',{c:'g',sz:15});A.ar(cx,34,cx,52);
  A.para(cx,52,150,32,'READ n',{c:'b',sz:15});A.ar(cx,84,cx,102);
  A.box(cx-70,102,140,34,'sum ← 0 ; i ← 1',{c:'y',sz:15});A.ar(cx,136,cx,160);
  A.dia(cx,196,76,36,'i ≤ n ?',{sz:16});
  A.ar(cx+76,196,250,196);A.t(cx+82,188,'yes',{c:'green',sz:14});
  A.box(250,176,150,34,'sum ← sum + i',{c:'y',sz:15});A.ar(325,210,325,232);
  A.box(250,232,150,34,'i ← i + 1',{c:'y',sz:15});
  A.path('M400 249 L428 249 L428 148 L142 148',{arrow:true});
  A.ar(cx,232,cx,266);A.t(cx+6,254,'no',{c:'red',sz:14});
  A.para(cx,266,150,32,'PRINT sum',{c:'b',sz:15});A.ar(cx,298,cx,322);
  A.oval(cx-50,322,100,30,'Stop',{c:'g',sz:15});
  A.t(250,300,'Loop = decision + a path\nthat returns upward',{sz:14,c:'red'});
  return A};
D.memhier=()=>{const A=Fig(640,320);
  const L=[['Registers','~1 ns · bytes','r'],['Cache (L1/L2/L3)','~2–20 ns · KB–MB','o'],['Main memory (RAM)','~100 ns · GB','y'],['SSD / HDD','~0.1–10 ms · TB','g'],['Cloud / tape backup','seconds+ · unlimited','b']];
  L.forEach((r,i)=>{const w=120+i*70,x=(640-w)/2-80;A.box(x+80,10+i*58,w,50,r[0],{c:r[2],sz:15});A.t(x+80+w+12,40+i*58,r[1],{sz:14,c:'mu'})});
  A.t(10,300,'↑ faster, smaller, costlier per byte          ↓ slower, bigger, cheaper per byte',{sz:14,c:'red'});
  return A};
D.gfx=()=>{const A=Fig(640,330);
  A.box(30,30,330,250,'',{c:'b'});A.t(34,24,'(0,0)',{sz:14,c:'red'});A.t(300,296,'getmaxx() →',{sz:14,c:'mu'});A.t(366,60,'getmaxy()\n↓',{sz:14,c:'mu'});
  A.ar(30,30,130,30,{c:'red'});A.t(134,50,'x grows →',{sz:14,c:'red'});A.ar(30,30,30,110,{c:'red'});A.t(40,124,'y grows ↓',{sz:14,c:'red'});
  A.ln(150,70,320,110);A.t(150,62,'line(150,70, 320,110)',{sz:13,mono:1});
  A.box(70,160,110,70,'',{c:'g'});A.t(70,152,'rectangle(70,160,180,230)',{sz:13,mono:1});
  A.circ(270,210,40,'',{c:'y'});A.t(210,268,'circle(270,210,40)',{sz:13,mono:1});
  A.t(385,100,'Origin = TOP-LEFT corner.\nY increases DOWNWARD\n(opposite to school maths).',{sz:15});
  A.t(385,190,'Coordinates are pixels.\nrectangle(left, top,\n  right, bottom)\ncircle(x, y, radius)',{sz:14,mono:1});
  return A};
W.numconv=el=>{widgetTitle(el,'Number-system converter','type in any base, see all, flip bits');
  let val=156;const out=h('div',{class:'stat'}),bits=h('div',{class:'ctl'}),msg=h('div',{class:'msg'}),inp=h('input',{type:'text',value:'156',style:'width:150px'}),bs=sel([['10','Decimal (10)'],['2','Binary (2)'],['8','Octal (8)'],['16','Hex (16)']],'10',()=>{});
  const OKC={2:/^[01]+$/,8:/^[0-7]+$/,10:/^[0-9]+$/,16:/^[0-9a-fA-F]+$/};
  function draw(){const n=val&255,s=n&128?n-256:n;
    out.textContent='decimal : '+val+'\nbinary  : '+val.toString(2)+'\noctal   : '+val.toString(8)+'\nhex     : '+val.toString(16).toUpperCase()+'\n\n8-bit view (low 8 bits)\nunsigned = '+n+'   signed (2\'s complement) = '+s+'\n1\'s complement = '+((~n)&255).toString(2).padStart(8,'0')+'   2\'s complement = '+(((~n)+1)&255).toString(2).padStart(8,'0')+'  (= −'+n+' mod 256)';
    bits.replaceChildren(...[7,6,5,4,3,2,1,0].map(i=>h('button',{class:'btn',style:'min-width:44px;font-family:var(--mono)',title:'weight '+(1<<i),onclick:()=>{val=(val^(1<<i))>>>0;inp.value=val.toString(+bs.value);draw()}},((n>>i)&1)+'')));
    msg.textContent='Click a bit to flip it. Weights from the left: 128 64 32 16 8 4 2 1. The leftmost bit has weight −128 in signed 2\'s complement.'}
  inp.addEventListener('input',()=>{const b=+bs.value,t=inp.value.trim();if(OKC[b].test(t)){val=parseInt(t,b);draw()}else msg.textContent='"'+t+'" is not a valid base-'+b+' number'});
  bs.addEventListener('change',()=>{inp.value=val.toString(+bs.value)});
  el.append(h('div',{class:'ctl'},field('number ',inp),field('given in ',bs)),out,bits,msg);draw()};

/* ===== widgets part 3 ===== */
W.graph=el=>{widgetTitle(el,'Graph traversal lab','BFS · DFS · Dijkstra');
  const P={A:[50,150],B:[150,50],C:[150,250],D:[270,50],E:[270,250],F:[390,90],G:[460,210]};
  const E=[['A','B',4],['A','C',2],['B','C',1],['B','D',5],['C','E',8],['D','E',3],['D','F',6],['E','G',7],['F','G',2]];
  const adj={};Object.keys(P).forEach(k=>adj[k]=[]);E.forEach(e=>{adj[e[0]].push([e[1],e[2]]);adj[e[1]].push([e[0],e[2]])});Object.values(adj).forEach(l=>l.sort((a,b)=>a[0]<b[0]?-1:1));
  let mode='bfs',start='A',steps=[],rep=false;const view=h('div'),panel=h('div',{class:'stat'}),msg=h('div',{class:'msg big'}),repBox=h('div',{class:'stat',style:'font-size:12.5px'});
  function gen(){steps=[];
    if(mode==='bfs'){const vis=new Set([start]),q=[start],order=[];steps.push({cur:null,vis:new Set(vis),fr:q.slice(),order:[],m:'enqueue '+start+' and mark it visited'});
      while(q.length){const u=q.shift();order.push(u);const nw=[];adj[u].forEach(([v])=>{if(!vis.has(v)){vis.add(v);q.push(v);nw.push(v)}});steps.push({cur:u,vis:new Set(vis),fr:q.slice(),order:order.slice(),m:'dequeue '+u+' · enqueue unvisited neighbours: '+(nw.join(', ')||'none')})}}
    else if(mode==='dfs'){const vis=new Set(),stk=[],order=[];(function dfs(u){vis.add(u);stk.push(u);order.push(u);steps.push({cur:u,vis:new Set(vis),fr:stk.slice(),order:order.slice(),m:'visit '+u+' (push on recursion stack)'});
      for(const[v]of adj[u])if(!vis.has(v))dfs(v);stk.pop();steps.push({cur:stk[stk.length-1]||null,vis:new Set(vis),fr:stk.slice(),order:order.slice(),m:'all neighbours of '+u+' done → backtrack'})})(start)}
    else{const dist={},set=new Set();Object.keys(P).forEach(k=>dist[k]=Infinity);dist[start]=0;steps.push({cur:null,vis:new Set(),fr:[],order:[],dist:{...dist},m:'dist['+start+'] = 0, all others = ∞'});
      for(;;){let u=null;for(const k in dist)if(!set.has(k)&&dist[k]<Infinity&&(u===null||dist[k]<dist[u]))u=k;if(!u)break;set.add(u);const up=[];adj[u].forEach(([v,w])=>{if(!set.has(v)&&dist[u]+w<dist[v]){dist[v]=dist[u]+w;up.push(v+'='+dist[v])}});
        steps.push({cur:u,vis:new Set(set),fr:[],order:[...set],dist:{...dist},m:'settle '+u+' (smallest unsettled distance '+dist[u]+') · relax edges: '+(up.join(', ')||'no improvement')})}}}
  function draw(i){const s=steps[Math.min(i,steps.length-1)],A=Fig(520,300);
    E.forEach(e=>{const p=P[e[0]],q=P[e[1]];A.ln(p[0],p[1],q[0],q[1]);A.t((p[0]+q[0])/2+8,(p[1]+q[1])/2-5,e[2],{sz:14,c:'red'})});
    Object.keys(P).forEach(k=>A.circ(P[k][0],P[k][1],20,k,{c:s.cur===k?'y':s.vis.has(k)?'g':s.fr.includes(k)?'b':'',sz:19}));
    view.replaceChildren(A.el);
    panel.textContent=(mode==='bfs'?'queue (front → back): ':mode==='dfs'?'recursion stack (bottom → top): ':'')+(mode==='dijkstra'?'':s.fr.join('  ')||'(empty)')+(mode==='dijkstra'?'':'\nvisit order: '+s.order.join(' → '))+
      (s.dist?'distance from '+start+':\n'+Object.keys(s.dist).map(k=>k+' = '+(s.dist[k]===Infinity?'∞':s.dist[k])+(s.vis.has(k)?' ✓':'')).join('   '):'')+'\n(yellow = current · green = done · blue = waiting)';msg.textContent=s.m}
  function drawRep(){repBox.textContent=rep?'     '+Object.keys(P).join('   ')+'\n'+Object.keys(P).map(a=>a+'    '+Object.keys(P).map(b=>{const f=adj[a].find(x=>x[0]===b);return String(f?f[1]:0).padEnd(4)}).join('')).join('\n')+'\n(adjacency MATRIX: V² cells)':Object.keys(adj).map(k=>k+' → '+adj[k].map(x=>x[0]+'('+x[1]+')').join(' → ')+' → NULL').join('\n')+'\n(adjacency LIST: V + E entries)'}
  el.append(h('div',{class:'ctl'},sel([['bfs','BFS (queue)'],['dfs','DFS (stack)'],['dijkstra','Dijkstra (shortest path)']],'bfs',v=>{mode=v;gen();st.go(0)}),field('start ',sel(Object.keys(P),'A',v=>{start=v;gen();st.go(0)})),h('button',{class:'btn',onclick:()=>{rep=!rep;drawRep()}},'toggle list / matrix')));
  const st=stepper(el,draw,()=>steps.length-1,900);el.append(view,msg,panel,repBox);gen();st.go(0);drawRep()};

W.nqueens=el=>{widgetTitle(el,'N-Queens backtracking','place · conflict · undo');
  let n=6,steps=[];const board=h('div'),msg=h('div',{class:'msg big'});
  function gen(){const cols=[];steps=[{b:[],m:'empty board: place one queen per row'}];
    const safe=(r,c)=>{for(let i=0;i<r;i++)if(cols[i]===c||Math.abs(cols[i]-c)===r-i)return false;return true};
    (function rec(r){for(let c=0;c<n;c++){if(safe(r,c)){cols[r]=c;steps.push({b:cols.slice(0,r+1),m:'row '+r+': column '+c+' is safe → place queen'});
      if(r===n-1){steps.push({b:cols.slice(),m:'✔ SOLUTION: columns '+cols.join(', '),sol:1});return true}
      if(rec(r+1))return true;cols.length=r;steps.push({b:cols.slice(0,r),m:'row '+(r+1)+' has no safe column → BACKTRACK: remove queen at row '+r+', col '+c})}
      else steps.push({b:cols.slice(0,r),m:'row '+r+': column '+c+' attacked → skip',cf:[r,c]})}return false})(0)}
  function draw(i){const s=steps[Math.min(i,steps.length-1)];const g=h('div',{style:'display:grid;gap:0;width:fit-content;grid-template-columns:repeat('+n+',minmax(0,'+Math.min(48,Math.floor(300/n))+'px));border:2px solid var(--ink)'});
    for(let r=0;r<n;r++)for(let c=0;c<n;c++){const q=s.b[r]===c,cf=s.cf&&s.cf[0]===r&&s.cf[1]===c;g.append(h('div',{style:'aspect-ratio:1;display:flex;align-items:center;justify-content:center;font-size:24px;background:'+(cf?'var(--p)':(r+c)%2?'var(--b)':'var(--paper)')+(q&&s.sol?';background:var(--g)':'')},q?'♛':cf?'✗':''))}
    board.replaceChildren(g);msg.textContent=s.m}
  el.append(h('div',{class:'ctl'},field('board size ',sel([4,5,6,7,8],6,v=>{n=+v;gen();st.go(0)})),h('button',{class:'btn on',onclick:()=>{st.stop();st.go(steps.length-1)}},'jump to first solution')));
  const st=stepper(el,draw,()=>steps.length-1,350);el.append(board,msg);gen();st.go(0)};

W.lcs=el=>{widgetTitle(el,'LCS table (dynamic programming)','fill cell by cell');
  let s='ABCBDAB',t='BDCABA',cells=[],dp,path=new Set(),res='';const tbl=h('div',{class:'scroll'}),msg=h('div',{class:'msg big'});
  function gen(){const m=s.length,n=t.length;dp=Array.from({length:m+1},()=>Array(n+1).fill(0));cells=[];for(let i=1;i<=m;i++)for(let j=1;j<=n;j++){if(s[i-1]===t[j-1]){dp[i][j]=dp[i-1][j-1]+1;cells.push([i,j,'match '+s[i-1]+' → 1 + diagonal = '+dp[i][j]])}else{dp[i][j]=Math.max(dp[i-1][j],dp[i][j-1]);cells.push([i,j,s[i-1]+' ≠ '+t[j-1]+' → max(up '+dp[i-1][j]+', left '+dp[i][j-1]+') = '+dp[i][j]])}}
    path=new Set();let i=m,j=n,r='';while(i>0&&j>0){if(s[i-1]===t[j-1]){path.add(i+','+j);r=s[i-1]+r;i--;j--}else if(dp[i-1][j]>=dp[i][j-1])i--;else j--}res=r}
  function draw(k){const m=s.length,n=t.length,fin=k>=cells.length;const done=new Set(cells.slice(0,k).map(c=>c[0]+','+c[1]));const cur=k>0?cells[k-1]:null;
    const rows=[h('tr',null,h('th'),h('th'),[...t].map(c=>h('th',null,c)))];
    for(let i=0;i<=m;i++){rows.push(h('tr',null,h('th',null,i?s[i-1]:''),[...Array(n+1)].map((_,j)=>{const key=i+','+j,show=i===0||j===0||done.has(key);return h('td',{style:fin&&path.has(key)?'background:var(--g);font-weight:700':cur&&cur[0]===i&&cur[1]===j?'background:var(--y)':''},show?dp[i][j]:'')})))}
    tbl.replaceChildren(h('table',{class:'tr'},rows));msg.textContent=fin?'✔ LCS length = '+dp[m][n]+', one LCS = "'+res+'"  (green cells = matches on the traceback path)':cur?cur[2]:'row 0 and column 0 are 0 (empty prefix). Press next ▶'}
  const mk=(lab,get,set)=>field(lab,h('input',{type:'text',value:get(),maxlength:8,style:'width:110px;text-transform:uppercase',oninput:e=>{const v=e.target.value.toUpperCase().replace(/[^A-Z]/g,'');if(v){set(v);gen();st.go(0)}}}));
  el.append(h('div',{class:'ctl'},mk('string 1 ',()=>s,v=>s=v),mk('string 2 ',()=>t,v=>t=v)));const st=stepper(el,draw,()=>cells.length,250);el.append(tbl,msg);gen();st.go(0)};

W.mathlab=el=>{widgetTitle(el,'Math lab','sieve · Euclid · fast power');
  const body=h('div');let tool='sieve';
  const tools={
   sieve(){const N=60;const steps=[{mk:new Set(),cur:new Set(),m:'write 2..'+N+'. Every number is a prime candidate.'}];const mk=new Set();
     for(let p=2;p*p<=N;p++){if(mk.has(p))continue;const cur=new Set();for(let k=p*p;k<=N;k+=p){if(!mk.has(k))cur.add(k);mk.add(k)}steps.push({mk:new Set(mk),cur,m:'p = '+p+' is still unmarked → prime. Cross out its multiples starting at p² = '+p*p+' (smaller ones were crossed by smaller primes)'})}
     steps.push({mk:new Set(mk),cur:new Set(),m:'done: every number not crossed out is prime. Only primes up to √'+N+' ≈ 7 were needed.',fin:1});
     const box=h('div'),msg=h('div',{class:'msg big'});const st=stepper(body,i=>{const s=steps[i];box.replaceChildren(h('div',{class:'cells'},[...Array(N-1)].map((_,q)=>{const x=q+2;return h('div',{class:'cell'+(s.cur.has(x)?' hl':s.mk.has(x)?' p':s.fin?' g':''),style:'min-width:38px;padding:3px 0;'+(s.mk.has(x)&&!s.cur.has(x)?'opacity:.5':'')},x)})));msg.textContent=s.m},()=>steps.length-1,900);body.append(box,msg);st.go(0)},
   euclid(){let a=48,b=18;const out=h('div');const draw=()=>{const r=[];let x=a,y=b;while(y){r.push([x,y,x%y]);const t=x%y;x=y;y=t}out.replaceChildren(h('table',{class:'tr'},h('tr',null,['a','b','a % b'].map(c=>h('th',null,c))),r.map(q=>h('tr',null,q.map(z=>h('td',null,z))))),h('div',{class:'big gn'},'gcd('+a+', '+b+') = '+x+'   ·   lcm = '+(a&&b?a/x*b:0)),h('p',{class:'cap'},'each step replaces (a, b) with (b, a % b); the last non-zero value is the gcd'))};
     body.append(h('div',{class:'ctl'},field('a ',num(a,0,99999,e=>{a=Math.max(0,e.valueAsNumber|0);draw()},90)),field('b ',num(b,0,99999,e=>{b=Math.max(0,e.valueAsNumber|0);draw()},90))),out);draw()},
   power(){let x=3,n=13,m=1000;const out=h('div');const draw=()=>{let r=1n,b=BigInt(x)%BigInt(m||1),e=BigInt(n),M=BigInt(m||1);const rows=[];while(e>0n){const odd=e&1n;rows.push([e.toString(2),odd?'yes':'no',b.toString(),(odd?(r*b%M):r).toString()]);if(odd)r=r*b%M;b=b*b%M;e>>=1n}
     out.replaceChildren(h('table',{class:'tr'},h('tr',null,['n (binary)','bit = 1 ?','x (current square)','result after'].map(c=>h('th',null,c))),rows.map(q=>h('tr',null,q.map(z=>h('td',null,z))))),h('div',{class:'big gn'},x+'^'+n+' mod '+m+' = '+r),h('p',{class:'cap'},rows.length+' loop turns instead of '+n+' multiplications: O(log n)'))};
     body.append(h('div',{class:'ctl'},field('x ',num(x,0,999,e=>{x=Math.max(0,e.valueAsNumber|0);draw()},70)),field('n ',num(n,0,1000000,e=>{n=Math.max(0,e.valueAsNumber|0);draw()},90)),field('mod ',num(m,1,1000000007,e=>{m=Math.max(1,e.valueAsNumber|0);draw()},120))),out);draw()}};
  const run=()=>{body.replaceChildren();tools[tool]()};
  el.append(h('div',{class:'ctl'},sel([['sieve','Sieve of Eratosthenes'],['euclid','Euclid GCD'],['power','Fast exponentiation (mod)']],'sieve',v=>{tool=v;run()})),body);run()};

W.bugs=el=>{widgetTitle(el,'Symptom → likely cause','type to filter');
  const D1=[['Segfault right after scanf','Passed the value instead of its address','scanf("%d", &x);  (strings need no &)'],['Segfault in recursion / program dies with "stack overflow"','No base case, or the base case is never reached','add/verify the stopping condition; check it shrinks'],['Prints garbage / random numbers','Uninitialised variable, or wrong format specifier','initialise; %d int, %f float, %lf double (scanf)'],['scanf / fgets seems skipped','A leftover \'\\n\' from the previous input','scanf(" %c"), or flush with while(getchar()!=\'\\n\');'],
   ['Loop never ends','Update missing, wrong condition, unsigned i>=0, float counter','print i each pass; use int; check the direction'],['Last element missing / one extra garbage value','Off-by-one: < vs <= n','indexes are 0..n-1; test n=1 and n=2'],['Average is a whole number','Integer division','(double)sum / n'],['Two equal strings compare as different','Compared with == (addresses)','strcmp(a,b) == 0'],
   ['String prints extra junk characters','Missing \'\\0\' terminator / buffer too small','size = length + 1; set s[k] = 0'],['Crash on free()','Double free, free of non-heap pointer, or pointer was moved (p++)','keep the original pointer; p = NULL after free'],['Works on my PC, fails on the exam PC','Undefined behaviour: uninitialised / out-of-bounds','compile with -Wall -fsanitize=address,undefined'],
   ['warning: implicit declaration of function','Missing #include or prototype','include the right header; declare before use'],['undefined reference to \'f\'','Function declared but never defined / file not compiled','compile every .c file together; check spelling'],['Memory keeps growing / valgrind "definitely lost"','Leak: malloc without free, or pointer overwritten','free on every path; do not reassign before freeing'],
   ['Big multiplication gives negative / wrong','int overflow','use long long; cast before multiplying: (long long)a*b'],['Pointer returned from a function holds garbage','Returned the address of a local variable','return a value, use malloc, or pass a buffer in'],['if() always runs','= instead of ==, or a ; right after the if','== for comparison; delete the stray semicolon'],['Several cases print in a switch','Missing break','end each case with break;'],['0.1+0.2 == 0.3 is false','Floating-point rounding','fabs(a-b) < 1e-9'],['Output order looks wrong when program crashes','stdout is buffered','print debug to stderr or add fflush(stdout)']];
  const list=h('div'),q=h('input',{type:'text',placeholder:'e.g. segfault, loop, string…',style:'width:min(100%,320px)',oninput:draw});
  function draw(){const k=q.value.toLowerCase();const m=D1.filter(r=>r.join(' ').toLowerCase().includes(k));list.replaceChildren(...(m.length?m:[[ 'no match','try another word','']]).map(r=>h('div',{class:'note '+'ygbpo'[Math.abs(r[0].length)%5],style:'margin:8px 0;padding:6px 12px;box-shadow:none'},h('b',null,'🐞 '+r[0]),h('div',null,h('span',{class:'r'},'cause: '),r[1]),h('div',null,h('span',{class:'gn'},'fix: '),r[2]))))}
  el.append(h('div',{class:'ctl'},q),list);draw()};

W.tracker=el=>{widgetTitle(el,'Practice tracker','numbers come from your roadmap');
  const L=[['A','Basic logic',100],['B','Number problems',50],['C','Patterns',40],['D','Functions',40],['E','Arrays',80],['F','Strings',50],['G','Pointers',30],['H','DSA',200]];
  let T=store.get('tracker',{});const box=h('div'),sum=h('div',{class:'msg big'});
  function draw(){let tot=0,pre=0;box.replaceChildren(...L.map(l=>{const v=T[l[0]]||0;tot+=v;if(l[0]!=='H')pre+=v;const pc=Math.min(100,v/l[2]*100);
    return h('div',{style:'margin:6px 0'},h('div',{class:'ctl',style:'margin:0'},h('b',{style:'min-width:220px'},'Level '+l[0]+' · '+l[1]),h('button',{class:'btn',onclick:()=>{T[l[0]]=Math.max(0,v-1);store.set('tracker',T);draw()},'aria-label':'minus one'},'−'),h('span',{style:'min-width:70px;text-align:center;font-family:var(--mono)'},v+' / '+l[2]),h('button',{class:'btn',onclick:()=>{T[l[0]]=v+1;store.set('tracker',T);draw()},'aria-label':'plus one'},'+'),h('button',{class:'btn',onclick:()=>{T[l[0]]=v+5;store.set('tracker',T);draw()}},'+5')),
      h('div',{style:'height:12px;border:2px solid var(--ink);border-radius:6px;background:var(--paper)'},h('div',{style:'height:100%;width:'+pc+'%;background:'+(pc>=100?'var(--g)':'var(--y)')+';border-radius:4px'})))}));
    sum.textContent='Total solved: '+tot+'   ·   Milestone before DSA: '+Math.min(pre,150)+' / 150 '+(pre>=100?'(you are ready to start DSA ✔)':'(keep going: 100–150 without copying)')}
  el.append(box,sum,h('p',{class:'cap'},'Saved only in this browser. Count a problem only when you solved it without looking at a solution.'));draw()};

/* ===== page wiring ===== */
const chapters=$$('section.chapter'),doneMap=store.get('done',{});
chapters.forEach(s=>{
  const btn=h('button',{class:'done-btn','aria-pressed':!!doneMap[s.id],onclick:()=>{doneMap[s.id]=!doneMap[s.id];store.set('done',doneMap);btn.setAttribute('aria-pressed',!!doneMap[s.id]);btn.textContent=doneMap[s.id]?'✔ chapter done':'Mark chapter done';refresh()}},doneMap[s.id]?'✔ chapter done':'Mark chapter done');
  s.prepend(h('p',{class:'goal'},h('b',null,'Goal: '),s.dataset.goal));
  s.prepend(h('div',{class:'ch-head'},h('span',{class:'lvl'},s.dataset.lvl),h('h2',null,s.dataset.title),h('span',{class:'stars',title:'importance (more stars = more important)'},s.dataset.stars),btn))});
const toc=$('#toc');let partLetter='';
$$('.part,section.chapter',$('#paper')).forEach(x=>{
  if(x.classList.contains('part')){toc.append(h('h4',null,x.textContent.split('·')[0].trim()))}
  else{const n=x.dataset.lvl.replace('LEVEL ','L').replace('UNIT ','U');toc.append(h('a',{href:'#'+x.id,'data-id':x.id,onclick:()=>toc.classList.remove('open')},h('i',null,n),x.dataset.title))}});
function refresh(){const ids=chapters.map(c=>c.id),d=ids.filter(i=>doneMap[i]).length,p=Math.round(d/ids.length*100);
  $('#pct').textContent=p+'% done';$('#prog').style.width=p+'%';$$('#toc a').forEach(a=>a.classList.toggle('done',!!doneMap[a.dataset.id]));listeners.forEach(f=>f())}
$$('figure.fig[data-d]').forEach(f=>{try{f.prepend(D[f.dataset.d]().el)}catch(e){console.error(f.dataset.d,e)}});
$$('.widget[data-w]').forEach(el=>{try{W[el.dataset.w](el)}catch(e){el.append(h('p',{class:'r'},'widget error: '+e.message));console.error(el.dataset.w,e)}});
$$('.flip').forEach(f=>{const front=f.firstChild.innerHTML;let on=false;f.tabIndex=0;f.setAttribute('role','button');const tg=()=>{on=!on;f.classList.toggle('on',on);f.firstChild.innerHTML=on?'<b class="big">Think:</b><br>'+f.dataset.back:front};f.addEventListener('click',tg);f.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tg()}})});
const CH=[['Sorted array, find a value or a pair','Binary search, or two pointers (l and r move inward).'],['Contiguous subarray / substring of size k, or "longest/shortest that…"','Sliding window (fixed or variable).'],['Many "sum from l to r" questions','Prefix sums: answer each query in O(1).'],['Count things, find duplicates, anagrams, "have I seen this?"','Frequency array (small range) or hash table.'],['Maximum / minimum choices where picking the best-looking now seems safe','Greedy: sort first, then prove with a counter-example check.'],['"Generate all" combinations, permutations, puzzles with rules','Backtracking: choose → explore → undo.'],['Same sub-question repeats; "number of ways", "min cost", "longest"','Dynamic programming: define state, transition, base.'],['Shortest path with equal edge cost, "minimum steps", level by level','BFS with a queue.'],['Explore everything, connected components, detect cycle, maze path','DFS (recursion or explicit stack).'],['Matching brackets, undo, "next greater element"','Stack (monotonic stack for the last one).'],['The answer is a number and "is X enough?" is yes/no and monotonic','Binary search on the answer.'],['Primes, divisors, huge powers, remainders','Number theory: sieve, gcd, fast power with mod.'],['Subsets of ≤ 20 items, one unique number among pairs','Bitmask loops / XOR.'],['Problem halves itself or splits into independent parts','Divide and conquer (merge sort style).']];
const chs=$('#chooser');if(chs)CH.forEach(c=>chs.append(h('div',{class:'flip','data-back':c[1]},h('div',null,h('b',{class:'big'},'You see:'),h('br'),c[0]))));
$$('.flip',chs||document).forEach(f=>{if(f.dataset.wired)return});
if(chs){$$('.flip',chs).forEach(f=>{const front=f.firstChild.innerHTML;let on=false;f.tabIndex=0;f.setAttribute('role','button');const tg=()=>{on=!on;f.classList.toggle('on',on);f.firstChild.innerHTML=on?'<b class="big">Think:</b><br>'+f.dataset.back:front};f.addEventListener('click',tg);f.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tg()}})})}
const PJ={pl1:['Calculator','Number guessing game','Quiz game','ATM simulation','Student marks calculator'],pl2:['Student management','Library management','Contact management','Expense tracker','Bank management','Inventory management'],pl3:['Mini text editor','File-based database','Command-line shell','Tic-Tac-Toe with AI','Snake game','Mini compiler / interpreter','Data-structure visualiser']};
const pj=store.get('proj',{});Object.keys(PJ).forEach(k=>{const b=$('#'+k);if(!b)return;PJ[k].forEach(n=>{const id=k+n;b.append(h('label',{style:'display:flex;gap:8px;align-items:center;cursor:pointer'},h('input',{type:'checkbox',checked:!!pj[id],onchange:e=>{pj[id]=e.target.checked;store.set('proj',pj)}}),n))})});
$('#menuBtn').addEventListener('click',()=>toc.classList.toggle('open'));
const root=document.documentElement,sv0=store.get('theme',null);if(sv0)root.setAttribute('data-theme',sv0);
$('#themeBtn').addEventListener('click',()=>{const cur=root.getAttribute('data-theme');const dark=cur?cur==='dark':matchMedia('(prefers-color-scheme: dark)').matches;const nt=dark?'light':'dark';root.setAttribute('data-theme',nt);store.set('theme',nt)});
try{const io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){$$('#toc a').forEach(a=>a.classList.toggle('on',a.dataset.id===e.target.id))}})},{rootMargin:'-15% 0px -75% 0px'});chapters.forEach(c=>io.observe(c))}catch(e){}
refresh();

})();
