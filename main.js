import {DEFAULT,GROUPS,CHILD_ICONS,uid,createChild,fresh,normalize,sanitize,project,last} from './model.js';
import {createCloud} from './cloud.js';
const $=id=>document.getElementById(id),KEY='fwb.family.v1';
const uxStyles=document.createElement('link');uxStyles.rel='stylesheet';uxStyles.href='./ux.css';document.head.append(uxStyles);
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number.isFinite(n)?n:0);
const short=n=>Math.abs(n)>=1e9?'$'+(n/1e9).toFixed(1)+'B':Math.abs(n)>=1e6?'$'+(n/1e6).toFixed(1)+'M':Math.abs(n)>=1e3?'$'+(n/1e3).toFixed(0)+'K':money(n);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state;try{state=normalize(JSON.parse(localStorage.getItem(KEY)));}catch{state=fresh();}let dirty=0,savedRevision=0,mode='growth',modalFn=null;
const child=()=>state.children.find(c=>c.id===state.activeChild)||state.children[0];const scenario=()=>child().scenarios.find(s=>s.id===child().activeScenario)||child().scenarios[0];const rows=()=>project(scenario().values);
function persist(){dirty++;window.dispatchEvent(new Event('fwb:changed'));}
function saveLocal(){try{localStorage.setItem(KEY,JSON.stringify(state));savedRevision=dirty;return true;}catch{$('backupStatus').textContent='Local device storage failed! Export your existing data immediately.';return false;}}
function replace(raw){state=normalize(raw);dirty++;if(!saveLocal())throw Error('Cloud data was loaded, but could not be saved on this device.');render();}
function renderProfiles(){
  const box=$('profiles');box.replaceChildren();
  state.children.forEach((c,i)=>{
    const b=document.createElement('button');
    b.className='profile'+(c.id===state.activeChild?' active':'');
    b.type='button';
    b.setAttribute('aria-pressed',String(c.id===state.activeChild));
    const face=document.createElement('span');
    face.className='face face-edit';
    face.textContent=c.icon||CHILD_ICONS[i%CHILD_ICONS.length];
    face.title=`Change ${c.name}'s icon`;
    face.setAttribute('role','button');
    face.setAttribute('aria-label',`Change ${c.name}'s icon`);
    face.tabIndex=0;
    const openPicker=e=>{e.stopPropagation();showIconPicker(c.id);};
    face.addEventListener('click',openPicker);
    face.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openPicker(e);}});
    const name=document.createElement('strong');name.textContent=c.name;
    const plans=document.createElement('small');plans.textContent=`${c.scenarios.length} plan(s)`;
    b.append(face,name,plans);
    b.onclick=()=>{state.activeChild=c.id;state.comparisonId='';persist();render();};
    box.append(b);
  });
  $('profileCount').textContent=`${state.children.length} profiles`;
  $('deleteChild').disabled=state.children.length===1;
}
function showIconPicker(childId){
  const target=state.children.find(c=>c.id===childId);if(!target)return;
  const backdrop=document.createElement('div');
  Object.assign(backdrop.style,{position:'fixed',inset:'0',zIndex:'9999',background:'rgba(12,25,42,.58)',display:'grid',placeItems:'center',padding:'18px'});
  const panel=document.createElement('section');
  Object.assign(panel.style,{width:'min(440px,100%)',maxHeight:'85vh',overflowY:'auto',background:'#fff',color:'#172b43',borderRadius:'20px',padding:'22px',boxShadow:'0 20px 70px rgba(0,0,0,.25)'});
  const heading=document.createElement('h2');heading.textContent=`Choose ${target.name}'s icon`;heading.style.margin='0 0 6px';
  const hint=document.createElement('p');hint.textContent="Choose an emoji for this child's profile. Your choice is saved with the profile.";hint.style.cssText='margin:0 0 16px;color:#65758a;font-size:14px';
  const grid=document.createElement('div');
  Object.assign(grid.style,{display:'grid',gridTemplateColumns:'repeat(6,minmax(0,1fr))',gap:'9px'});
  const close=()=>backdrop.remove();
  CHILD_ICONS.forEach(icon=>{
    const choice=document.createElement('button');choice.type='button';choice.textContent=icon;
    choice.setAttribute('aria-label',`Choose ${icon}`);
    Object.assign(choice.style,{fontSize:'27px',padding:'9px 2px',border:'1px solid #dbe4ed',borderRadius:'12px',background:target.icon===icon?'#e7f1fb':'#fff',cursor:'pointer'});
    choice.onclick=()=>{target.icon=icon;persist();renderProfiles();close();};
    grid.append(choice);
  });
  const actions=document.createElement('div');actions.style.cssText='display:flex;justify-content:flex-end;gap:10px;margin-top:18px';
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';cancel.className='secondary';cancel.onclick=close;
  actions.append(cancel);panel.append(heading,hint,grid,actions);backdrop.append(panel);
  backdrop.addEventListener('click',e=>{if(e.target===backdrop)close();});
  document.addEventListener('keydown',function onKey(e){if(e.key==='Escape'){close();document.removeEventListener('keydown',onKey);}});
  document.body.append(backdrop);
}
function renderFields(){const host=$('assumptions');host.replaceChildren();GROUPS.forEach(([title,fields])=>{const group=document.createElement('div');group.className='group';const h=document.createElement('h3');h.textContent=title;const grid=document.createElement('div');grid.className='field-grid';fields.forEach(([key,label,unit,min,max,step])=>{const wrap=document.createElement('label');wrap.textContent=label;const input=document.createElement('input');Object.assign(input,{type:'number',min:String(min),max:String(max),step:String(step),value:String(scenario().values[key]),inputMode:'decimal'});input.dataset.key=key;const small=document.createElement('small');small.className='unit';small.textContent=unit;wrap.append(input,small);grid.append(wrap);input.addEventListener('input',()=>{const n=input.valueAsNumber;if(input.value===''||!Number.isFinite(n)||!input.validity.valid)return;const next={...scenario().values,[key]:step===1?Math.round(n):n};scenario().values=sanitize(next);persist();renderNumbers();renderChart();renderMilestones();renderComparison();if(key==='currentAge')host.querySelector('[data-key=retirementAge]').value=scenario().values.retirementAge;});input.addEventListener('change',()=>renderFields());});group.append(h,grid);host.append(group);});}
function renderNumbers(){const c=child(),p=scenario(),a=p.values,r=last(rows());$('childTitle').textContent=c.name+'’s future';$('scenarioName').textContent=p.name;$('total').textContent=money(r.balance);$('years').textContent=`At age ${a.retirementAge} · ${a.retirementAge-a.currentAge} years into the future`;$('contrib').textContent=money(r.contrib);$('earnings').textContent=money(r.earnings);$('real').textContent=money(r.real);$('insight').textContent=`✨ ${r.balance?Math.round(r.earnings/r.balance*100):0}% of the projected balance comes from investment growth. Today's purchasing power accounts for inflation.`;}
function renderScenarios(){const a=$('scenarioSelect'),b=$('compareSelect');a.replaceChildren();b.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='Choose another scenario';b.append(blank);child().scenarios.forEach(s=>{const o=document.createElement('option');o.value=s.id;o.textContent=s.name;a.append(o);if(s.id!==child().activeScenario){const o2=o.cloneNode(true);b.append(o2);}});a.value=child().activeScenario;if(!child().scenarios.some(s=>s.id===state.comparisonId&&s.id!==child().activeScenario))state.comparisonId='';b.value=state.comparisonId;$('deleteScenario').disabled=child().scenarios.length===1;renderComparison();}
function renderComparison(){const area=$('comparison'),other=child().scenarios.find(s=>s.id===state.comparisonId);if(!other){area.innerHTML='<p class="muted">Create a second plan, then select it to compare.</p>';return;}const cards=[[scenario().name,last(rows())],[other.name,last(project(other.values))]];area.innerHTML=cards.map(([name,r])=>`<div class="compare-card"><small>${esc(name)}</small><strong>${money(r.balance)}</strong><p>Contributed ${money(r.contrib)} · buying power ${money(r.real)}</p></div>`).join('');}
const svgNS='http://www.w3.org/2000/svg';function svgNode(name,attrs={},text){const e=document.createElementNS(svgNS,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
function renderChart(){const base=rows(),a=scenario().values,colors=['#29b985','#6678d7','#eaa04a'];let series=[{label:'Total balance',color:colors[0],data:base.map(r=>r.balance)}];let caption='Growth in future (nominal) dollars.';
if(mode==='split'){series=[{label:'Contributions',color:colors[0],data:base.map(r=>r.contrib)},{label:'Total balance',color:colors[1],data:base.map(r=>r.balance)}];caption='The gap between total balance and contributions is investment earnings.';}
if(mode==='early'){series=[{label:'Start now',color:colors[0],data:base.map(r=>r.balance)},{label:'Wait 5 years',color:colors[1],data:project(a,{deferUntil:a.currentAge+6}).map(r=>r.balance)},{label:'Wait 10 years',color:colors[2],data:project(a,{deferUntil:a.currentAge+11}).map(r=>r.balance)}];caption='Compares investing now with delaying deposits by 5 or 10 years.';}
if(mode==='returns'){series=[{label:`${Math.max(-99,a.annualReturn-2)}% return`,color:colors[2],data:project(a,{returnRate:Math.max(-99,a.annualReturn-2)}).map(r=>r.balance)},{label:`${a.annualReturn}% return`,color:colors[0],data:base.map(r=>r.balance)},{label:`${Math.min(50,a.annualReturn+2)}% return`,color:colors[1],data:project(a,{returnRate:Math.min(50,a.annualReturn+2)}).map(r=>r.balance)}];caption='Constant hypothetical nominal returns, not market predictions.';}
if(mode==='inflation'){series=[{label:'Nominal future value',color:colors[1],data:base.map(r=>r.balance)},{label:"Today's buying power",color:colors[0],data:base.map(r=>r.real)}];caption='Inflation changes how much a future balance could buy.';}
$('chartCaption').textContent=caption+' Tap or drag on the chart to inspect an age.';const svg=$('chart');svg.replaceChildren();$('pointLabel').hidden=true;const L=68,T=13,W=660,H=315,R=18,B=36,pW=W-L-R,pH=H-T-B;const peak=Math.max(1,...series.flatMap(s=>s.data))*1.12,x=i=>L+(base.length===1?pW/2:i*pW/(base.length-1)),y=v=>T+pH-Math.max(0,v)/peak*pH;
for(let i=0;i<=4;i++){const v=peak*i/4,j=Math.round((base.length-1)*i/4);svg.append(svgNode('line',{x1:L,x2:W-R,y1:y(v),y2:y(v),stroke:'#e0e9f0','stroke-dasharray':'4 5'}),svgNode('text',{x:L-8,y:y(v)+4,'text-anchor':'end',fill:'#8290a3','font-size':12},short(v)),svgNode('text',{x:x(j),y:H-10,'text-anchor':'middle',fill:'#8290a3','font-size':12},base[j].age));}
for(const s of series){const path=s.data.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ');if(series.length===1)svg.append(svgNode('path',{d:path+` L${x(base.length-1)},${T+pH} L${x(0)},${T+pH} Z`,fill:s.color,opacity:'.10'}));svg.append(svgNode('path',{d:path,fill:'none',stroke:s.color,'stroke-width':3,'stroke-linejoin':'round'}));}
const cursor=svg.appendChild(svgNode('line',{y1:T,y2:T+pH,stroke:'#92a5b5','stroke-dasharray':'3 4',visibility:'hidden'}));const circles=series.map(s=>svg.appendChild(svgNode('circle',{r:5,fill:s.color,stroke:'white','stroke-width':2,visibility:'hidden'})));const hit=svg.appendChild(svgNode('rect',{x:L,y:T,width:pW,height:pH,fill:'transparent'}));const show=e=>{const p=svg.createSVGPoint(),m=svg.getScreenCTM();if(!m)return;p.x=e.clientX;p.y=e.clientY;const pos=p.matrixTransform(m.inverse());const idx=base.length===1?0:Math.max(0,Math.min(base.length-1,Math.round((pos.x-L)/pW*(base.length-1))));const xx=x(idx);cursor.setAttribute('x1',xx);cursor.setAttribute('x2',xx);cursor.setAttribute('visibility','visible');const tip=$('pointLabel');tip.replaceChildren();const title=document.createElement('strong');title.textContent=`Age ${base[idx].age}`;tip.append(title);series.forEach((s,i)=>{circles[i].setAttribute('cx',xx);circles[i].setAttribute('cy',y(s.data[idx]));circles[i].setAttribute('visibility','visible');const line=document.createElement('div');line.textContent=s.label+': '+money(s.data[idx]);tip.append(line);});tip.hidden=false;tip.style.left=`${Math.min(80,Math.max(20,xx/W*100))}%`;};hit.addEventListener('pointerdown',show);hit.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons)show(e);});svg.setAttribute('aria-label',series.map(s=>s.label+': '+money(last(s.data))+' at retirement').join('; '));$('legend').innerHTML=series.map(s=>`<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('');}
const ages=[18,21,25,30,40,50,60];const milestoneData=()=>[...new Set([...ages,scenario().values.retirementAge])].sort((a,b)=>a-b).map(age=>[age,rows().find(r=>r.age===age)]);
function renderMilestones(){$('milestones').innerHTML=milestoneData().map(([age,r])=>`<tr><td>${age===scenario().values.retirementAge?age+' ★':age}</td>${(r?[r.contrib,r.earnings,r.balance,r.real].map(money):['—','—','—','—']).map(v=>'<td>'+esc(v)+'</td>').join('')}</tr>`).join('');}
function render(){renderProfiles();renderScenarios();renderFields();renderNumbers();renderChart();renderMilestones();}
function dialog(title,help,initial,fn){modalFn=fn;$('dialogTitle').textContent=title;$('dialogHelp').textContent=help;$('dialogInput').value=initial;$('dialogBackdrop').hidden=false;$('dialogInput').focus();}
const close=()=>{$('dialogBackdrop').hidden=true;modalFn=null;};$('dialogCancel').onclick=close;$('dialogForm').onsubmit=e=>{e.preventDefault();const val=$('dialogInput').value.trim();if(val&&modalFn)modalFn(val);close();};
$('addChild').onclick=()=>dialog('Add a child','Everyone gets separate investment plans.','',name=>{const c=createChild(name);state.children.push(c);state.activeChild=c.id;state.comparisonId='';persist();render();});$('renameChild').onclick=()=>dialog('Rename child','All scenarios will be preserved.',child().name,name=>{child().name=name;persist();render();});$('deleteChild').onclick=()=>{if(state.children.length>1&&confirm('Delete child and all their investment plans?')){state.children=state.children.filter(c=>c.id!==state.activeChild);state.activeChild=state.children[0].id;state.comparisonId='';persist();render();}};
$('scenarioSelect').onchange=e=>{child().activeScenario=e.target.value;state.comparisonId='';persist();render();};$('compareSelect').onchange=e=>{state.comparisonId=e.target.value;persist();renderComparison();};$('saveScenario').onclick=()=>dialog('Save new scenario','Duplicates the current assumptions.',scenario().name+' copy',name=>{const s={id:uid(),name,values:{...scenario().values}};child().scenarios.push(s);child().activeScenario=s.id;persist();render();});$('renameScenario').onclick=()=>dialog('Rename scenario','The assumptions will stay the same.',scenario().name,name=>{scenario().name=name;persist();render();});$('deleteScenario').onclick=()=>{if(child().scenarios.length>1&&confirm('Delete this scenario?')){child().scenarios=child().scenarios.filter(s=>s.id!==child().activeScenario);child().activeScenario=child().scenarios[0].id;state.comparisonId='';persist();render();}};
$('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{mode=b.dataset.tab;for(const el of $('tabs').querySelectorAll('button'))el.classList.toggle('active',el===b);renderChart();});
function download(name,text,type){const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
$('backupExport').onclick=()=>{download('family-wealth-builder-backup.json',JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2),'application/json');$('backupStatus').textContent='Backup downloaded. Save it privately.';};$('backupImport').onclick=()=>$('backupFile').click();$('backupFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>3e6)throw Error('File is too large');const next=normalize(JSON.parse(await file.text()));if(!confirm('Replace ALL profiles and scenarios on this device with this backup?'))return;state=next;persist();render();$('backupStatus').textContent='Backup imported into this session. Click Save changes to keep it on this device or in the cloud.';}catch(err){$('backupStatus').textContent='Import error: '+err.message;}};
$('exportCSV').onclick=()=>{const csv='Age,Contributions,Earnings,Nominal,Today\r\n'+milestoneData().map(([age,r])=>[age,...(r?[r.contrib,r.earnings,r.balance,r.real].map(n=>n.toFixed(2)):['','','',''])].join(',')).join('\r\n');download('family-wealth-milestones.csv',csv,'text/csv');};
function setNetwork(){$('network').textContent=navigator.onLine?'● Ready':'● Offline';}window.addEventListener('online',setNetwork);window.addEventListener('offline',setNetwork);setNetwork();
if('serviceWorker'in navigator){
  const wasControlled=Boolean(navigator.serviceWorker.controller);let reloadedForUpdate=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(wasControlled&&!reloadedForUpdate){reloadedForUpdate=true;window.location.reload();}
  });
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js',{scope:'./'})
      .then(registration=>registration.update())
      .catch(error=>console.error('App update check failed:',error));
  });
}
render();const cloud=createCloud({get:()=>JSON.parse(JSON.stringify(state)),replace,saveLocal,isDirty:()=>dirty!==savedRevision,isDefault:()=>state.children.length===1&&state.children[0].name==='My child'&&state.children[0].scenarios.length===1&&JSON.stringify(state.children[0].scenarios[0].values)===JSON.stringify(DEFAULT),getRevision:()=>dirty});cloud.init();$('saveChanges').onclick=cloud.save;
$('accountToggle').onclick=()=>{const panel=$('accountPanel'),open=panel.hidden;panel.hidden=!open;$('accountToggle').setAttribute('aria-expanded',String(open));$('accountToggle').querySelector('span').textContent=open?'⌃':'⌄';};
