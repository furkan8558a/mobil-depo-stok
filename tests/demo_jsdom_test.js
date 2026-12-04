// Tek dosyalik demo (docs/Depo_Stok_Demo.html) icin jsdom testi. Calistirma: npm i jsdom && node tests/demo_jsdom_test.js
const {JSDOM}=require('jsdom');const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','docs','Depo_Stok_Demo.html'),'utf8');
const errs=[];const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.addEventListener('error',e=>errs.push(e.message));if(!w.crypto.randomUUID)w.crypto.randomUUID=()=>Math.random().toString(36).slice(2)+Date.now();w.scrollTo=()=>{};w.print=()=>{}}});
const w=dom.window,d=w.document;w.eval('window.S=S;window.DB=DB;window.U=U;window.P=P');
const txt=()=>d.querySelector('#app').textContent.replace(/\s+/g,' ');let pass=0,fail=0;const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);c?pass++:fail++};
const login=k=>{w.S.u=null;w.render();[...d.querySelectorAll('.login button')].find(b=>b.getAttribute('onclick').includes(`'${k}'`)).click()};
const btn=t=>[...d.querySelectorAll('button')].find(b=>b.textContent.includes(t));
const nav=()=>[...d.querySelectorAll('.nav button')].map(b=>b.textContent.replace(/\d+$/,'').trim());
// giris ekrani
w.S.u=null;w.render();ok('giris: 4 rol dugmesi, yan aciklama yok',d.querySelectorAll('.login button').length===4&&!d.querySelector('.login small'));
// roller ve menuler
login('ahmet');ok('personel menusu: giris/cikis/transfer var; sayim, rapor, kullanici yok',nav().includes('Stok Girişi')&&nav().includes('Transfer Başlat')&&!nav().includes('Sayım ve Düzeltme')&&!nav().includes('Raporlar')&&!nav().includes('Kullanıcı Yönetimi'));
login('mehmet');ok('sorumlu menusu: sayim, uyari var; stok girisi yok',nav().includes('Sayım ve Düzeltme')&&nav().includes('Uyarılar')&&!nav().includes('Stok Girişi'));
login('ayse');ok('yonetici menusu: rapor ve kullanici yonetimi var; islem menusu yok',nav().includes('Raporlar')&&nav().includes('Kullanıcı Yönetimi')&&!nav().includes('Stok Girişi')&&!nav().includes('Sayım ve Düzeltme'));
// seed verisi (istem: Rulman 6204 A-01-02 = 60)
ok('seed: Rulman 6204 A-01-02 = 60; 6 urun, 5 raf',w.DB.stock['R4|A-01-02']===60&&Object.keys(w.P).length===6);
const crit=Object.keys(w.P).filter(p=>Object.entries(w.DB.stock).filter(([k])=>k.startsWith(p+'|')).reduce((a,[,v])=>a+v,0)<=w.P[p].crit).map(p=>w.P[p].sku).sort();
ok('seed: kritik urunler = Hidrolik Yag, Somun, Baglanti Elemani',JSON.stringify(crit)===JSON.stringify(['BAG-ELM','SMN-M10','YAG-HID46']));
ok('seed: 5 transfer; 2 yolda (biri 24 saati asmis); 2 teslim; 1 iptal',w.DB.tr.length===5&&w.DB.tr.filter(t=>t.st==='yolda').length===2&&w.DB.tr.filter(t=>t.st==='teslim').length===2&&w.DB.tr.filter(t=>t.st==='iptal').length===1&&w.DB.tr.filter(t=>t.st==='yolda'&&Date.now()-t.at>24*3600e3).length===1);
// dashboard role-ozel
login('ayse');ok('yonetici paneli: kritik, geciken, grafik, kullanici adli son islemler',txt().includes('Kritik stoktaki ürün')&&txt().includes('Geciken transfer')&&d.querySelectorAll('svg.chart').length===2&&txt().includes('Ahmet Yılmaz'));
login('ahmet');ok('personel paneli: kritik KPI yok; yalniz kendi islemleri (Elif/Mehmet yok)',!txt().includes('Kritik stoktaki ürün')&&txt().includes('Ahmet Yılmaz')&&!txt().includes('Elif Demir')&&!txt().includes('Mehmet Kaya'));
// geri tusu
login('ahmet');ok('ana ekranda geri tusu yok',![...d.querySelectorAll('.top button')].some(b=>b.getAttribute('aria-label')==='Geri'));
w.go('stock');ok('alt sayfada geri tusu var',!![...d.querySelectorAll('.top button')].find(b=>b.getAttribute('aria-label')==='Geri'));
w.go('history');w.back();ok('geri: onceki sayfaya doner (history -> stock)',w.S.tab==='stock');w.back();ok('geri: ana ekrana doner',w.S.tab==='home'&&txt().includes('Hoş geldiniz'));
// istem ornegi: 10 adet cikis -> 50 (arayuz uzerinden)
login('ahmet');w.go('out');const sel=i=>d.querySelectorAll('.card select')[i];
const setSel=(s,v)=>{s.value=v;s.dispatchEvent(new w.Event('change'))};
setSel(sel(0),'ANA');setSel(sel(1),'A-01-02');setSel(d.querySelectorAll('.card select')[2],'R4');
const qi=d.querySelector('input[inputmode=decimal]');qi.value='10';qi.dispatchEvent(new w.Event('input'));btn('Gözden geçir').click();ok('onay ekrani depo/raf ve miktari gosterir',txt().includes('Ana Depo / A-01-02')&&txt().includes('10 adet'));
const key=w.S.key;btn('Çıkışı kaydet').click();ok('istem ornegi: 60 - 10 = 50, yeni stok gosterilir',w.DB.stock['R4|A-01-02']===50&&txt().includes('yeni stok miktarı: 50'));
ok('ayni anahtar tekrar = duplicate, stok 50',(()=>{const r=w.eval(`(()=>{try{return rules(U.ahmet,'out',{l:'A-01-02',p:'R4',q:10,unit:'adet',key:'${key}'})}catch(e){return e}})()`);return r.dup===1&&w.DB.stock['R4|A-01-02']===50})());
// kurallar
const R=(u,f,a)=>w.eval(`(()=>{try{return rules(U[${JSON.stringify(u)}],'${f}',${JSON.stringify(a)})}catch(e){return {code:e.code}}})()`);
ok('yetersiz stok',R('ahmet','out',{l:'A-01-02',p:'R4',q:9999,unit:'adet',key:'k0000001'}).code==='E_INSUFFICIENT_STOCK');
ok('sifir/negatif miktar',R('ahmet','in',{l:'A-01-02',p:'R4',q:0,unit:'adet',key:'k0000002'}).code==='E_BAD_QTY'&&R('ahmet','in',{l:'A-01-02',p:'R4',q:-3,unit:'adet',key:'k0000003'}).code==='E_BAD_QTY');
ok('tanimsiz birim / kesirli adet',R('ahmet','in',{l:'A-01-02',p:'R4',q:1,unit:'varil',key:'k0000004'}).code==='E_BAD_UNIT'&&R('ahmet','in',{l:'A-01-02',p:'R4',q:1.5,unit:'adet',key:'k0000005'}).code==='E_BAD_QTY');
ok('personel yetkisiz depoda islem yapamaz (Ahmet -> Mamul)',R('ahmet','in',{l:'B-01-01',p:'CV',q:1,unit:'adet',key:'k0000006'}).code==='E_FORBIDDEN_WAREHOUSE');
ok('personel sayim duzeltemez; sorumlu/yonetici stok girisi yapamaz; yonetici sayim/iptal yapamaz',R('ahmet','count',{l:'A-01-02',p:'R4',q:5,reason:'xxx',key:'k0000007'}).code==='E_FORBIDDEN_ROLE'&&R('mehmet','in',{l:'A-01-02',p:'R4',q:1,unit:'adet',key:'k0000008'}).code==='E_FORBIDDEN_ROLE'&&R('ayse','in',{l:'A-01-02',p:'R4',q:1,unit:'adet',key:'k0000009'}).code==='E_FORBIDDEN_ROLE'&&R('ayse','count',{l:'A-01-02',p:'R4',q:5,reason:'xxx',key:'k0000010'}).code==='E_FORBIDDEN_ROLE'&&R('ayse','tcancel',{id:2,reason:'deneme'}).code==='E_FORBIDDEN_ROLE');
// transfer akisi: Ahmet baslatir (yolda), Elif (hedef depo) teslim alir; Ahmet alamaz
const b0=w.DB.stock['CV|A-01-01']+w.DB.stock['CV|B-01-01'];R('ahmet','tstart',{l:'A-01-01',p:'CV',to:'B-01-01',q:2,unit:'koli',key:'ktrans001'});const tid=w.DB.tr[w.DB.tr.length-1].id;
ok('transfer: 2 koli = 200 adet kaynaktan duser, yolda',b0-(w.DB.stock['CV|A-01-01']+w.DB.stock['CV|B-01-01'])===200&&w.DB.tr[w.DB.tr.length-1].st==='yolda');
ok('kaynak depo personeli hedefi teslim alamaz',R('ahmet','trecv',{id:tid}).code==='E_FORBIDDEN_WAREHOUSE');
ok('hedef depo personeli teslim alir; ikinci teslim = duplicate',R('elif','trecv',{id:tid}).code===undefined&&R('elif','trecv',{id:tid}).dup===1&&w.DB.stock['CV|A-01-01']+w.DB.stock['CV|B-01-01']===b0);
R('ahmet','tstart',{l:'A-01-01',p:'CV',to:'B-01-01',q:1,unit:'koli',key:'ktrans002'});const t2=w.DB.tr[w.DB.tr.length-1].id,s1=w.DB.stock['CV|A-01-01'];
ok('iptal: gerekcesiz reddedilir; gerekceli iptalde kaynaga iade',R('mehmet','tcancel',{id:t2,reason:''}).code==='E_REASON_REQUIRED'&&(R('mehmet','tcancel',{id:t2,reason:'Yanlış raf'}),w.DB.stock['CV|A-01-01']===s1+100&&w.DB.tr.find(t=>t.id===t2).st==='iptal'));
ok('sayim: gerekcesiz reddedilir; -5 fark gerekceyle islenir',R('mehmet','count',{l:'A-01-01',p:'SM',q:375,reason:'',key:'kcount001'}).code==='E_REASON_REQUIRED'&&R('mehmet','count',{l:'A-01-01',p:'SM',q:375,reason:'Fire tespiti',key:'kcount002'}).diff===-5);
// gecmis gorunurlugu ve filtre
login('elif');w.go('history');ok('personel gecmisi: yalniz kendi kullanici adi',txt().includes('Elif Demir')&&!txt().includes('Ahmet Yılmaz')&&!txt().includes('Mehmet Kaya'));
login('mehmet');w.go('history');ok('sorumlu gecmisi: tum kullanicilar + kullanici filtresi',txt().includes('Ahmet Yılmaz')&&txt().includes('Elif Demir')&&txt().includes('Kullanıcı'));
w.S.h={u:'elif'};w.render();ok('filtre: yalniz Elif secilince Ahmet satirlari gizlenir',!d.querySelector('tbody').textContent.includes('Ahmet Yılmaz')&&d.querySelector('tbody').textContent.includes('Elif Demir'));w.S.h={};
// ekranlar hatasiz
for(const [k,t] of [['mehmet',['home','stock','transfers','history','count','alerts']],['ayse',['reports','users','alerts','transfers']],['ahmet',['in','out','transfer','stock','transfers']]]){login(k);for(const x of t){w.go(x);ok(`render ${k}/${x}`,d.querySelector('.pg')&&d.querySelector('.pg').textContent.length>30)}}
// yetkisiz sayfa
login('ahmet');w.S.tab='count';w.render();ok('personel sayim sayfasina giremez',txt().includes('erişim yetkiniz yok'));
// kullanici yonetimi
login('ayse');w.go('users');const nn=d.querySelector('#nn'),nu=d.querySelector('#nu');nn.value='Yeni Kişi';nu.value='yeni.kisi';d.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));
ok('yonetici yeni hesap olusturur; hesap PASIF dogar',w.U['yeni.kisi']&&w.U['yeni.kisi'].on===0&&txt().includes('pasif'));
ok('yonetici kendi hesabini kilitleyemez',R('ayse','uset',{id:'ayse',role:'personel',on:0,wh:[]}).code==='E_SELF_LOCKOUT');
ok('pasif hesap islem yapamaz; etkinlestirilince yapar',(()=>{w.U['yeni.kisi'].role='personel';w.U['yeni.kisi'].wh=['ANA'];const a=R('yeni.kisi','in',{l:'A-01-02',p:'R4',q:1,unit:'adet',key:'kyeni0001'}).code;w.U['yeni.kisi'].on=1;const b=R('yeni.kisi','in',{l:'A-01-02',p:'R4',q:1,unit:'adet',key:'kyeni0002'});return a==='E_UNAUTHENTICATED'&&b.bal!==undefined})());
// baglanti kopmasi
login('ahmet');w.go('in');w.S.net=true;w.S.f={l:'A-01-01',lw:'ANA',p:'BG',q:5,unit:'adet'};w.S.step='confirm';w.render();const bb=w.DB.stock['BG|A-01-01'];btn('Girişi kaydet').click();
ok('baglanti kopmasi: belirsiz uyari, islem sunucuda yapildi',txt().includes('belirsiz')&&w.DB.stock['BG|A-01-01']===bb+5);
w.S.f={l:'A-01-01',lw:'ANA',p:'BG',q:5,unit:'adet'};w.S.step='confirm';w.S.key=w.S.key;w.render();
ok('JS hatasi yok',errs.length===0);if(errs.length)console.log(errs);
console.log(`\nOZET ${pass}/${pass+fail}`);process.exit(fail?1:0);
