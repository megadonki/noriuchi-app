'use strict';
const KEY='noriuchi-v2', $=id=>document.getElementById(id);
const loans=[46,47,50], exchanges=[46,47,50,51,52,53,55,56,60];
const fresh=()=>({seq:4,precision:3,active:2,members:[{id:0,name:'自分'},{id:1,name:'友人'}],stores:[{id:2,name:'',loan:46,exchange:52,active:3,plays:[{id:3,entries:{}}]}]});
const numberOK=v=>typeof v==='string'&&(v===''||(/^\d+$/.test(v)&&Number(v)<=1000000000));
const idOK=v=>Number.isSafeInteger(v)&&v>=0;
function normalize(raw){
 if(!raw||!Array.isArray(raw.members)||!Array.isArray(raw.stores)||!raw.members.length||raw.members.length>30||!raw.stores.length||raw.stores.length>100||![2,3].includes(raw.precision))throw Error('invalid');
 const ids=new Set(), members=raw.members.map(m=>{if(!idOK(m.id)||ids.has(m.id)||typeof m.name!=='string')throw Error('member');ids.add(m.id);return {id:m.id,name:m.name.slice(0,40)}});
 const storeIds=new Set();let max=Math.max(...ids);
 const stores=raw.stores.map(s=>{if(!idOK(s.id)||storeIds.has(s.id)||!loans.includes(s.loan)||!exchanges.includes(s.exchange)||!Array.isArray(s.plays)||!s.plays.length||s.plays.length>100)throw Error('store');storeIds.add(s.id);max=Math.max(max,s.id);const playIds=new Set();
 const plays=s.plays.map(p=>{if(!idOK(p.id)||playIds.has(p.id)||!p.entries||typeof p.entries!=='object')throw Error('play');playIds.add(p.id);max=Math.max(max,p.id);const entries={};for(const m of members)for(const k of ['in','out']){const key=m.id+'-'+k,e=p.entries[key];if(e===undefined)continue;if(!e||!['cash','medal'].includes(e.mode)||typeof e.value!=='string'||e.value.length>32)throw Error('entry');entries[key]={mode:e.mode,value:e.value};}return {id:p.id,entries};});
 return {id:s.id,name:typeof s.name==='string'?s.name.slice(0,60):'',loan:s.loan,exchange:s.exchange,active:playIds.has(s.active)?s.active:plays[0].id,plays};});
 return {seq:Math.max(max+1,idOK(raw.seq)?raw.seq:0),precision:raw.precision,active:storeIds.has(raw.active)?raw.active:stores[0].id,members,stores};
}
let state=fresh(), storageError=false;
try{const raw=localStorage.getItem(KEY);if(raw)state=normalize(JSON.parse(raw));}catch{storageError=true;$('status').textContent='保存データを読めませんでした。上書きせずバックアップ復元を試してください。'}
function save(){if(storageError){$('status').textContent='自動保存停止中：元データの保護のため上書きしていません。';return;}try{localStorage.setItem(KEY,JSON.stringify(state));$('status').textContent='この端末に保存済み';}catch{$('status').textContent='保存できませんでした。バックアップを保存してください。';}}
function elem(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n}
function append(p,tag,txt,cls){const n=elem(tag,txt,cls);p.append(n);return n}
function button(p,txt,action,cls='secondary',label){const b=append(p,'button',txt,cls);b.type='button';b.onclick=action;if(label)b.setAttribute('aria-label',label);return b}
function modify(fn){fn();save();render()}
function currentStore(){return state.stores.find(s=>s.id===state.active)||state.stores[0]}
function currentPlay(s){return s.plays.find(p=>p.id===s.active)||s.plays[0]}
function entry(p,m,k){return p.entries[m.id+'-'+k]??={mode:'cash',value:''}}
function amount(s,p,m,k){const e=entry(p,m,k);if(!numberOK(e.value))return 0;const n=Number(e.value);if(e.mode==='cash')return n;const unit=state.precision===2?10:1;return Math.round(n*1000/((k==='in'?s.loan:s.exchange)*unit))*unit;}
const yen=n=>'¥'+Math.abs(n).toLocaleString('ja-JP');
const signed=n=>(n>0?'+':n<0?'−':'')+yen(n);
function value(el,n,sign=true){el.textContent=sign?signed(n):yen(n);el.classList.toggle('pos',sign&&n>0);el.classList.toggle('neg',sign&&n<0);}
function calculate(){
 const members=state.members.map(m=>({m,invest:0,returned:0}));
 let invest=0,returned=0,storeNet=0,invalid=false;
 for(const s of state.stores)for(const p of s.plays)for(const item of members){const m=item.m;for(const k of ['in','out'])if(!numberOK(entry(p,m,k).value))invalid=true;
 const a=amount(s,p,m,'in'),b=amount(s,p,m,'out');item.invest+=a;item.returned+=b;invest+=a;returned+=b;if(s===currentStore())storeNet+=b-a;}
 const total=returned-invest,base=Math.floor(total/members.length),remainder=total-base*members.length;
 const payers=[],receivers=[];members.forEach((item,i)=>{item.net=item.returned-item.invest;item.target=base+(i<remainder?1:0);item.delta=item.target-item.net;if(item.delta<0)payers.push({m:item.m,left:-item.delta});if(item.delta>0)receivers.push({m:item.m,left:item.delta});});
 const transfers=[];let i=0,j=0;while(i<payers.length&&j<receivers.length){const p=payers[i],r=receivers[j],n=Math.min(p.left,r.left);transfers.push({from:p.m,to:r.m,n});p.left-=n;r.left-=n;if(!p.left)i++;if(!r.left)j++;}
 return {invest,returned,total,storeNet,members,remainder,transfers,invalid};
}
const name=m=>m.name.trim()||'名前未入力';
let live=[];
function update(){const c=calculate();value($('total'),c.total);value($('share'),Math.round(c.total/state.members.length));value($('invest'),c.invest,false);value($('returned'),c.returned,false);value($('storeTotal'),c.storeNet);live.forEach(f=>f());const ts=$('transfers');ts.replaceChildren();
 if(c.invalid)append(ts,'p','入力エラーがあります。該当する台の入力を直してください。','neg');
 else if(!c.transfers.length)append(ts,'div','精算金額なし','empty');
 else for(const t of c.transfers){const r=append(ts,'div',undefined,'transfer');const path=append(r,'div',undefined,'transfer-path');append(path,'span',name(t.from),'transfer-name color'+state.members.indexOf(t.from)%5);append(path,'span','→','transfer-arrow');append(path,'span',name(t.to),'transfer-name color'+state.members.indexOf(t.to)%5);append(r,'strong',yen(t.n));}
 const mt=$('memberTotals');mt.replaceChildren();for(const item of c.members){const r=append(mt,'div',undefined,'total-row');const left=append(r,'span',name(item.m)+'　投資 '+yen(item.invest)+' / 回収 '+yen(item.returned));const n=append(r,'strong');value(n,item.net);}
 $('roundNote').textContent=c.remainder?'1円単位の端数は先頭の'+c.remainder+'人に各1円を配分します。':'全員の損益が均等になるように精算します。';
}
function selectField(parent,label,values,selected,fn){const box=append(parent,'div');const l=append(box,'label',label);const sel=append(box,'select');sel.setAttribute('aria-label',label);for(const v of values){const o=append(sel,'option',v+'枚'+(label==='貸出率'?'貸し':'交換'));o.value=v;}sel.value=selected;sel.onchange=()=>modify(()=>fn(Number(sel.value)));}
function tab(p,txt,selected,fn){const b=button(p,txt,fn,'tab'+(selected?' selected':''));b.setAttribute('aria-pressed',String(selected));return b}
function render(){live=[];const s=currentStore(),p=currentPlay(s);$('count').textContent='（'+state.members.length+'人）';$('precision2').checked=state.precision===2;$('precision3').checked=state.precision===3;$('removeMember').disabled=state.members.length<=1;
 const tabs=$('storeTabs');tabs.replaceChildren();state.stores.forEach((st,i)=>tab(tabs,'店舗'+(i+1)+' ('+st.loan+'/'+st.exchange+')',st===s,()=>modify(()=>state.active=st.id)));
 const editor=$('storeEditor');editor.replaceChildren();const rates=append(editor,'div',undefined,'rate-grid');selectField(rates,'貸出率',loans,s.loan,v=>s.loan=v);selectField(rates,'交換率',exchanges,s.exchange,v=>s.exchange=v);const line=append(editor,'div',undefined,'store-row');const sn=append(line,'input');sn.placeholder='店舗名（任意）';sn.setAttribute('aria-label','店舗名');sn.maxLength=60;sn.value=s.name;sn.oninput=()=>{s.name=sn.value;save();};if(state.stores.length>1)button(line,'削除',()=>{if(confirm('この店舗の記録をすべて削除しますか？'))modify(()=>{state.stores=state.stores.filter(x=>x!==s);state.active=state.stores[0].id;});},'remove','この店舗を削除');
 const playRow=append(editor,'div',undefined,'play-row'),pt=append(playRow,'div',undefined,'tabs');pt.setAttribute('aria-label','台切り替え');s.plays.forEach((x,i)=>tab(pt,'台'+(i+1),x===p,()=>modify(()=>s.active=x.id)));button(playRow,'＋ 台を追加',()=>{if(s.plays.length>=100)return alert('台は100件までです');modify(()=>{const id=state.seq++;s.plays.push({id,entries:{}});s.active=id;});});if(s.plays.length>1)button(playRow,'削除',()=>{if(confirm('この台の入力を削除しますか？'))modify(()=>{s.plays=s.plays.filter(x=>x!==p);s.active=s.plays[0].id;});},'remove','この台を削除');
 const people=$('people');people.replaceChildren();state.members.forEach((m,i)=>{const card=append(people,'article',undefined,'member color'+i%5);const head=append(card,'div',undefined,'member-header');append(head,'span',undefined,'dot');const nm=append(head,'input');nm.value=m.name;nm.maxLength=40;nm.placeholder='名前';nm.setAttribute('aria-label','メンバー '+(i+1)+' の名前');nm.oninput=()=>{m.name=nm.value;save();update();};append(head,'span','✎','name-pencil');if(i>0)button(head,'削除',()=>{if(confirm(name(m)+' の全店舗・全台の記録を削除しますか？'))modify(()=>{state.members=state.members.filter(x=>x!==m);for(const st of state.stores)for(const pl of st.plays)for(const k of ['in','out'])delete pl.entries[m.id+'-'+k];});},'remove',name(m)+' を削除');
 const grid=append(card,'div',undefined,'money-grid');for(const k of ['in','out']){const e=entry(p,m,k),box=append(grid,'div',undefined,'money-field'),top=append(box,'div',undefined,'field-top');const fieldLabel=k==='in'?'投資':'回収';append(top,'label',fieldLabel);button(top,(e.mode==='cash'?'現金':'メダル')+' ▾',()=>{if(e.value!==''&&!confirm('入力値を消して入力方式を変更しますか？'))return;modify(()=>{e.mode=e.mode==='cash'?'medal':'cash';e.value='';});},'mode',name(m)+' '+fieldLabel+' の入力方式を変更');const row=append(box,'div',undefined,'number-row'),inp=append(row,'input');inp.type='text';inp.inputMode='numeric';inp.pattern='[0-9]*';inp.maxLength=11;inp.placeholder='0';inp.value=e.value;inp.setAttribute('aria-label',name(m)+' '+fieldLabel+'（'+(e.mode==='cash'?'円':'枚')+'）');append(row,'span',e.mode==='cash'?'円':'枚','unit');const note=append(box,'small',undefined,'converted');inp.oninput=()=>{e.value=inp.value;save();update();};live.push(()=>{const valid=numberOK(e.value);inp.classList.toggle('invalid',!valid);inp.setAttribute('aria-invalid',String(!valid));note.textContent=!valid?'0〜10億の整数を入力':e.mode==='medal'?'換算 '+yen(amount(s,p,m,k)):e.value===''?' ':yen(amount(s,p,m,k));});}
 const netRow=append(card,'div',undefined,'member-net');append(netRow,'span','収支');const n=append(netRow,'strong');live.push(()=>value(n,amount(s,p,m,'out')-amount(s,p,m,'in')));});
 update();
}
$('addStore').onclick=()=>{if(state.stores.length>=100)return alert('店舗は100件までです');modify(()=>{const id=state.seq++,pid=state.seq++;state.stores.push({id,name:'',loan:50,exchange:50,active:pid,plays:[{id:pid,entries:{}}]});state.active=id;});};
$('addMember').onclick=()=>{if(state.members.length>=30)return alert('メンバーは30人までです');modify(()=>state.members.push({id:state.seq++,name:'友人'+state.members.length}));};
$('precision2').onchange=()=>modify(()=>state.precision=2);$('precision3').onchange=()=>modify(()=>state.precision=3);
$('removeMember').onclick=()=>{if(state.members.length<=1)return;const m=state.members[state.members.length-1];if(confirm(name(m)+' の全店舗・全台の記録を削除しますか？'))modify(()=>{state.members.pop();for(const st of state.stores)for(const pl of st.plays)for(const k of ['in','out'])delete pl.entries[m.id+'-'+k];});};
$('reset').onclick=()=>{if(confirm('全店舗・全台の入力を初期化しますか？必要なら先にバックアップを保存してください。')){storageError=false;modify(()=>state=fresh());}};
$('copy').onclick=async()=>{const c=calculate();if(c.invalid)return alert('入力エラーを修正してください。');const txt=['ノリ打ち精算','総収支：'+signed(c.total),...c.transfers.map(t=>name(t.from)+' → '+name(t.to)+' '+yen(t.n)),...(c.transfers.length?[]:['精算不要'])].join('\n');try{await navigator.clipboard.writeText(txt);$('status').textContent='精算結果をコピーしました';}catch{const t=$('copyFallback');t.hidden=false;t.value=txt;t.focus();t.select();$('status').textContent='精算結果を選択しました。手動でコピーできます。';}};
$('backup').onclick=()=>{const blob=new Blob([JSON.stringify({version:4,state},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=elem('a');a.href=url;a.download='noriuchi-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);};
$('restore').onclick=()=>$('file').click();$('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;try{if(f.size>10000000)throw Error();const raw=JSON.parse(await f.text()),next=normalize(raw.state??raw);if(confirm('現在の入力をバックアップで置き換えますか？')){storageError=false;state=next;save();render();}}catch{alert('対応するバックアップファイルを読み込めませんでした。');}finally{$('file').value='';}};
render();
