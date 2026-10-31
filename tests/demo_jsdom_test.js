const {JSDOM}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync(require('path').join(__dirname,'..','docs','Depo_Stok_Demo.html'),'utf8');
const errs=[];const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.addEventListener('error',e=>errs.push(e.message));if(!w.crypto.randomUUID)w.crypto.randomUUID=()=>Math.random().toString(36).slice(2)+Date.now()}});
const w=dom.window,d=w.document;w.eval('window.S=S;window.DB=DB;window.USERS=USERS;window.P=P;window.L=L');const txt=()=>d.querySelector('#app').textContent.replace(/\s+/g,' ');
let pass=0,fail=0;const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);c?pass++:fail++};
const sel=(i,v)=>{const s=d.querySelectorAll('select')[i];s.value=v;s.dispatchEvent(new w.Event('change'))};
ok('giris ekrani',txt().includes('Personel olarak gir'));
w.login('personel');ok('personel ana ekran',txt().includes('Hızlı işlem')&&!txt().includes('Sayım / düzeltme'));
// cikis: stoktan fazla
w.go('op','out');sel(0,'a2');sel(1,'RLM');d.querySelector('input[inputmode=decimal]').value='9999';d.querySelector('input[inputmode=decimal]').dispatchEvent(new w.Event('input'));
[...d.querySelectorAll('button')].find(b=>b.textContent.includes('Gözden geçir')).click();ok('onay ekrani',txt().includes('Kaydetmeden önce'));
[...d.querySelectorAll('button')].find(b=>b.textContent.includes('Çıkışı kaydet')).click();ok('yetersiz stok',txt().includes('Yetersiz stok')&&txt().includes('Mevcut: 60'));
// gecerli cikis 5 adet + cift gonderim ayni anahtar
const key=w.S.key;w.S.f.q=5;w.S.step='confirm';w.render();[...d.querySelectorAll('button')].find(b=>b.textContent.includes('Çıkışı kaydet')).click();
ok('cikis kaydedildi',txt().includes('yeni stoku: 55'));
const r2=w.call('out',{l:'a2',p:'RLM',q:5,unit:'adet',key});ok('ayni anahtar tekrar = duplicate, stok 55',r2.dup===1&&w.DB.stock['RLM|a2']===55);
// birim
ok('tanimsiz birim',w.call('in',{l:'a2',p:'RLM',q:1,unit:'varil',key:'abcdefgh1'}).code==='E_BAD_UNIT');
ok('1.5 adet kesir',w.call('in',{l:'a2',p:'RLM',q:1.5,unit:'adet',key:'abcdefgh2'}).code==='E_BAD_QTY');
ok('2 koli = 40 adet',(w.call('in',{l:'a2',p:'RLM',q:2,unit:'koli',key:'abcdefgh3'}),w.DB.stock['RLM|a2']===95));
ok('yetkisiz depo (personel MAM)',w.call('in',{l:'m1',p:'CIV',q:1,unit:'adet',key:'abcdefgh4'}).code==='E_FORBIDDEN_WAREHOUSE');
ok('personel sayim reddedilir',w.call('count',{l:'a2',p:'RLM',q:10,reason:'x',key:'abcdefgh5'}).code==='E_FORBIDDEN_ROLE');
// transfer
const tr=w.call('tstart',{l:'a1',to:'m1',p:'CIV',q:2,unit:'koli',note:'',key:'abcdefgh6'});
const tot=()=>w.DB.stock['CIV|a1']+w.DB.stock['CIV|m1'];ok('transfer yolda: 200 eksik',1500-tot()===200&&w.DB.tr[0].st==='yolda');
ok('personel hedefi teslim alamaz',w.call('trecv',{id:1}).code==='E_FORBIDDEN_WAREHOUSE');
w.S.u=w.USERS.sorumlu;ok('teslim al',w.call('trecv',{id:1}).ok&&tot()===1500);ok('ikinci teslim = duplicate',w.call('trecv',{id:1}).dup===1&&tot()===1500);
// sorumlu: sayim + iptal + kritik
ok('sayim gerekcesiz reddedilir',w.call('count',{l:'a3',p:'YAG',q:237.5,reason:'',key:'abcdefgh7'}).code==='E_REASON_REQUIRED');
ok('sayim -12.5',w.call('count',{l:'a3',p:'YAG',q:237.5,reason:'Fire',key:'abcdefgh8'}).diff===-12.5&&w.DB.stock['YAG|a3']===237.5);
w.S.u=w.USERS.personel;w.call('tstart',{l:'a1',to:'m1',p:'CIV',q:1,unit:'koli',key:'abcdefgh9'});w.S.u=w.USERS.sorumlu;
ok('iptal gerekcesiz reddedilir',w.call('tcancel',{id:2,reason:''}).code==='E_REASON_REQUIRED');
const b=w.DB.stock['CIV|a1'];ok('iptal -> kaynaga iade',w.call('tcancel',{id:2,reason:'Teslim yok'}).ok&&w.DB.stock['CIV|a1']===b+100);
// ekranlar hatasiz render
for(const t of ['home','stock','transfers','history','count']){w.go(t);ok('render '+t,d.querySelector('.pg')!==null)}
w.DB.stock['RLM|a2']=10;w.go('home');ok('kritik stok uyarisi (sorumlu)',txt().includes('Kritik stok'));
w.S.u=w.USERS.personel;w.go('count');ok('personel sayim ekrani engelli',txt().includes('yalnızca depo sorumlusu'));
ok('JS hatasi yok',errs.length===0);if(errs.length)console.log(errs);
console.log(`\nOZET ${pass}/${pass+fail}`);
