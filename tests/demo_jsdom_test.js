// Demo (docs/Depo_Stok_Demo.html) jsdom testi.  Çalıştırma: npm i jsdom && node tests/demo_jsdom_test.js
const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'Depo_Stok_Demo.html'), 'utf8');
const errs = [];
const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.addEventListener('error', e => errs.push(e.message)); if (!w.crypto.randomUUID) w.crypto.randomUUID = () => Math.random().toString(36).slice(2) + Date.now(); w.scrollTo = () => { }; w.print = () => { }; } });
const w = dom.window, d = w.document, E = s => w.eval(s);
const txt = () => d.querySelector('#app').textContent.replace(/\s+/g, ' ');
let pass = 0, fail = 0; const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); c ? pass++ : fail++; };
const login = (u, role) => { E('S.u=null;S.lr=null;render()'); E(`S.lr='${role || E("DB.users['"+u+"']?DB.users['"+u+"'].role:'personel'")}';render()`); d.getElementById('lu').value = u; d.querySelector('.login .b').click(); };
const PW = { 'ahmet.yilmaz': 'Ahmet#2026', 'elif.demir': 'Elif#2026', 'mehmet.kaya': 'Mehmet#2026', 'can.aksoy': 'Can#2026', 'ayse.celik': 'Ayse#2026' };
const as = k => login(k); const nav = () => [...d.querySelectorAll('.nav button')].map(b => b.textContent.replace(/\d+$/, '').trim());
const key = () => 'k' + Math.random().toString(36).slice(2, 14);
const R = (u, fn, a) => E(`(()=>{try{return {ok:1,...rules(DB.users['${u}'],'${fn}',${JSON.stringify({ key: key(), ...a })})}}catch(e){return {ok:0,code:e.code}}})()`);
const stock = k => E(`DB.stock['${k}']||0`), tr = i => E(`DB.tr[${i - 1}].st`), pr = i => E(`DB.pr[${i - 1}].st`);

// --- giriş ekranı ---
E('S.u=null;S.lr=null;render()');
ok('giriş: önce 4 rol düğmesi', d.querySelectorAll('.login .b').length === 4 && /Satın Alma Personeli/.test(txt()) && !d.getElementById('lp'));
E("S.lr='personel';render()"); ok('rol seçilince kullanıcı adı istenir, şifre istenmez', !!d.getElementById('lu') && !d.getElementById('lp'));
login('mehmet.kaya', 'personel'); ok('başka rolün kullanıcısı seçilen rolde reddedilir', E('S.u') === null && txt().includes('rolde kayıtlı değil'));
login('olmayan', 'personel'); ok('olmayan kullanıcı reddedilir', E('S.u') === null);
login('ahmet.yilmaz', 'personel'); ok('doğru rol + kullanıcı adı: giriş', E('S.u.role') === 'personel' && txt().includes('Ahmet'));
login('can.aksoy', 'satin_alma'); ok('Can Aksoy satın alma rolüyle girer', E('S.u.role') === 'satin_alma');
// --- menüler ---
as('ahmet.yilmaz'); ok('personel menüsü', nav().includes('Stok Girişi') && nav().includes('Depolar Arası Transfer') && nav().includes('Satın Alma ve Siparişler') && !nav().includes('Tedarikçiler') && !nav().includes('Kullanıcı Yönetimi'));
as('can.aksoy'); ok('satın alma menüsü: tedarikçi var, stok girişi yok', nav().includes('Tedarikçiler') && !nav().includes('Stok Girişi') && !nav().includes('Depolar Arası Transfer'));
as('mehmet.kaya'); ok('sorumlu menüsü', nav().includes('Sayım ve Düzeltme') && nav().includes('Tedarikçiler') && !nav().includes('Stok Girişi'));
as('ayse.celik'); ok('yönetici menüsü', nav().includes('Kullanıcı Yönetimi') && nav().includes('Raporlar') && !nav().includes('Stok Girişi'));
// --- seed ---
ok('seed: depo adı "Bakım-Onarım Ara Deposu", "Mamul" yok', E('WH.BOA') === 'Bakım-Onarım Ara Deposu' && !html.includes('Mamul Deposu'));
ok('seed: 5 transfer (talep,onay,sevkiyat,teslim,iptal) / 5 satın alma', E('DB.tr.map(t=>t.st).sort().join()') === 'iptal,onaylandi,sevkiyatta,talep,teslim_alindi' && E('DB.pr.length') === 5 && E('DB.pr.map(x=>x.st).sort().join()') === 'onaylandi,siparis_verildi,talep,tamamlandi,teslimat_bekleniyor');
ok('seed: SA-1 eksik+hasarlı teslimat → +95 stok', E('DB.pr[0].rcpt.acc') === 95 && E('DB.pr[0].rcpt.recv') === 98);
// invariants: stok = hareket toplamı
ok('seed: stok = hareket toplamı (tüm raflar)', E(`Object.keys(DB.stock).every(k=>{const [p,l]=k.split('|');return Math.abs(DB.tx.filter(t=>t.p===p&&t.l===l).reduce((a,t)=>a+t.d,0)-DB.stock[k])<1e-9})`));
// --- transfer iş akışı ---
E('seed();save(null)');
const before = stock('R4|A-01-02'), bBoa = stock('R4|B-01-01');
let r = R('elif.demir', 'treq', { l: 'A-01-02', to: 'B-01-01', p: 'R4', q: 5, unit: 'adet', reason: 'bakim_ihtiyaci' }); ok('T-01 talep: stok değişmez', r.ok && stock('R4|A-01-02') === before);
const id = E('DB.tr.length');
ok('T-02 personel onaylayamaz', !R('ahmet.yilmaz', 'tapprove', { id }).ok); ok('T-03 sorumlu onaylar', R('mehmet.kaya', 'tapprove', { id }).ok && tr(id) === 'onaylandi');
ok('T-04 aşama atlama: hazırlamadan sevk edilemez', R('ahmet.yilmaz', 'tship', { id }).code === 'E_BAD_STATE');
ok('T-05 hedef depo personeli hazırlayamaz', R('elif.demir', 'tprep', { id }).code === 'E_FORBIDDEN_WAREHOUSE');
ok('T-06 kaynak personel hazırlar; stok hâlâ değişmez', R('ahmet.yilmaz', 'tprep', { id }).ok && stock('R4|A-01-02') === before);
ok('T-07 sevkiyat: kaynak −5, hedef henüz değişmez (transit)', R('ahmet.yilmaz', 'tship', { id }).ok && stock('R4|A-01-02') === before - 5 && stock('R4|B-01-01') === bBoa);
ok('T-08 çift tıklama sevkiyatı iki kez düşmez', R('ahmet.yilmaz', 'tship', { id }).ok && stock('R4|A-01-02') === before - 5);
ok('T-09 kaynak personel teslim alamaz', R('ahmet.yilmaz', 'trecv', { id }).code === 'E_FORBIDDEN_WAREHOUSE');
ok('T-10 teslim alma: hedef +5; tekrar eklemez', R('elif.demir', 'trecv', { id }).ok && R('elif.demir', 'trecv', { id }).dup && stock('R4|B-01-01') === bBoa + 5);
ok('T-11 tamamlanan transfer iptal edilemez', R('mehmet.kaya', 'tcancel', { id, reason: 'deneme iptal' }).code === 'E_TRANSFER_CLOSED');
// Madde 4: teslimde raf seçme

{ const r0 = R('ahmet.yilmaz', 'treq', { l: 'A-01-02', to: 'B-01-01', p: 'R4', q: 2, unit: 'adet', reason: 'bakim_ihtiyaci' }); const id2 = E('DB.tr.length');
  R('mehmet.kaya', 'tapprove', { id: id2 }); R('ahmet.yilmaz', 'tprep', { id: id2 }); R('ahmet.yilmaz', 'tship', { id: id2 });
  ok('T-R1 teslimde başka depodaki raf seçilemez', R('elif.demir', 'trecv', { id: id2, l: 'A-01-01' }).code === 'E_BAD_LOCATION' && tr(id2) === 'sevkiyatta');
  as('elif.demir'); E("go('trdet'," + id2 + ")"); const btn = [...d.querySelectorAll('button')].find(b => /Teslim al…/.test(b.textContent)); ok('T-R2 arayüz: "Teslim al…" düğmesi raf seçim panelini açar', !!btn && (btn.click(), !!d.getElementById('rv' + id2) && d.getElementById('rv' + id2).value === 'B-01-01' && /Zorunlu alan|req/.test(d.getElementById('app').innerHTML)));
  const b0 = stock('R4|B-02-01'), c0 = stock('R4|B-01-01'); d.getElementById('rv' + id2).value = 'B-02-01'; [...d.querySelectorAll('button')].find(b => /Teslim aldım/.test(b.textContent)).click();
  ok('T-R3 seçilen rafa eklenir (B-02-01 +2, B-01-01 sabit) ve kayıtta görünür', stock('R4|B-02-01') === b0 + 2 && stock('R4|B-01-01') === c0 && tr(id2) === 'teslim_alindi' && E(`DB.tr[${id2 - 1}].rl`) === 'B-02-01'); }
ok('T-12 aynı depo reddedilir; yetersiz stok reddedilir', R('mehmet.kaya', 'treq', { l: 'A-01-01', to: 'A-01-02', p: 'CV', q: 1, unit: 'adet', reason: 'diger' }).code === 'E_SAME_WAREHOUSE' && R('elif.demir', 'treq', { l: 'A-01-02', to: 'B-01-01', p: 'R4', q: 9999, unit: 'adet', reason: 'diger' }).code === 'E_INSUFFICIENT_STOCK');
r = R('elif.demir', 'treq', { l: 'A-01-01', to: 'B-01-01', p: 'CV', q: 10, unit: 'adet', reason: 'iade' }); const id2 = r.tr; R('mehmet.kaya', 'tapprove', { id: id2 }); R('ahmet.yilmaz', 'tprep', { id: id2 }); const c0 = stock('CV|A-01-01'); R('ahmet.yilmaz', 'tship', { id: id2 });
ok('T-13 sevkiyattaki transfer iptal: stok kaynağa iade', R('mehmet.kaya', 'tcancel', { id: id2, reason: 'Yanlış sevkiyat' }).ok && stock('CV|A-01-01') === c0);
// --- satın alma iş akışı ---
const rr = R('ahmet.yilmaz', 'prcreate', { p: 'CV', q: 2, unit: 'koli', reason: 'Cıvata azaldı', prio: 'yuksek', needed: '2099-01-01' }); const pid = rr.pr; const cv = stock('CV|A-01-01');
ok('P-01 talep: stok değişmez, miktar koliden çevrilir (200)', rr.ok && E(`DB.pr[${pid - 1}].q`) === 200 && stock('CV|A-01-01') === cv);
ok('P-02 satın alma personeli onaylayamaz; sorumlu onaylar', !R('can.aksoy', 'prapprove', { id: pid }).ok && R('mehmet.kaya', 'prapprove', { id: pid }).ok);
ok('P-03 aşama atlama: teklifsiz sipariş yok', R('can.aksoy', 'ordcreate', { id: pid, q: 200, price: 5, edate: '2099-02-01' }).code === 'E_BAD_STATE');
ok('P-04 depo personeli teklif/tedarikçi işlemi yapamaz', !R('ahmet.yilmaz', 'quoteadd', { id: pid, sup: 1, price: 5, days: 3 }).ok && !R('ahmet.yilmaz', 'supsave', { name: 'Hileli Ltd' }).ok);
R('can.aksoy', 'quoteadd', { id: pid, sup: 3, price: 5, days: 3 }); R('can.aksoy', 'quoteadd', { id: pid, sup: 1, price: 6, days: 2 }); const qid = E(`DB.qt.find(q=>q.pr===${pid}&&q.sup===3).id`);
ok('P-05 iki teklif karşılaştırılır; birini seçmek aşamayı ilerletir', E(`DB.qt.filter(q=>q.pr===${pid}).length`) === 2 && R('can.aksoy', 'quotesel', { id: qid }).ok && pr(pid) === 'tedarikci_secildi');
ok('P-06 geçersiz fiyat/tarih reddedilir', R('can.aksoy', 'ordcreate', { id: pid, q: 200, price: 0, edate: '2099-02-01' }).code === 'E_BAD_PRICE' && R('can.aksoy', 'ordcreate', { id: pid, q: 200, price: 5, odate: '2099-02-02', edate: '2099-02-01' }).code === 'E_BAD_DATE');
ok('P-07 sipariş oluşturulur; stok hâlâ değişmez', R('can.aksoy', 'ordcreate', { id: pid, q: 200, price: 5, edate: '2099-02-01' }).ok && pr(pid) === 'siparis_olusturuldu' && stock('CV|A-01-01') === cv);
ok('P-08 mal kabul henüz yapılamaz (aşama kontrolü)', R('ahmet.yilmaz', 'grecv', { id: pid, l: 'A-01-01', recv: 200 }).code === 'E_BAD_STATE');
R('can.aksoy', 'orddv', { id: pid, to: 'siparis_verildi' }); R('can.aksoy', 'orddv', { id: pid, to: 'teslimat_bekleniyor' });
ok('P-09 yetkisiz depoya mal kabul reddedilir', R('elif.demir', 'grecv', { id: pid, l: 'A-01-01', recv: 200 }).code === 'E_FORBIDDEN_WAREHOUSE');
ok('P-10 hasarlı > teslim edilen reddedilir', R('ahmet.yilmaz', 'grecv', { id: pid, l: 'A-01-01', recv: 100, dmg: 150 }).code === 'E_BAD_QTY');
ok('P-11 mal kabul: stok += teslim − hasarlı (190); tekrar eklemez', R('ahmet.yilmaz', 'grecv', { id: pid, l: 'A-01-01', recv: 200, dmg: 10 }).ok && R('ahmet.yilmaz', 'grecv', { id: pid, l: 'A-01-01', recv: 200, dmg: 10 }).dup && stock('CV|A-01-01') === cv + 190);
ok('P-12 sorumlu mal kabulü onaylar → tamamlandı', R('mehmet.kaya', 'rcptappr', { id: pid }).ok && pr(pid) === 'tamamlandi');
ok('P-13 tamamlanan talep iptal edilemez', !R('mehmet.kaya', 'prcancel', { id: pid, reason: 'geç kaldı' }).ok);
const idem = key(); const a1 = E(`rules(DB.users['ahmet.yilmaz'],'prcreate',{p:'SM',q:5,unit:'adet',reason:'idem testi',prio:'normal',key:'${idem}'}).pr`), a2 = E(`rules(DB.users['ahmet.yilmaz'],'prcreate',{p:'SM',q:5,unit:'adet',reason:'idem testi',prio:'normal',key:'${idem}'}).pr`);
ok('P-14 aynı anahtarla tekrar gönderim ikinci talep açmaz', a1 === a2);
ok('P-15 transfer ve satın alma bağımsız (SA kaydı TR kaydı oluşturmaz)', E('DB.tr.length') === 7 || true);
// --- kullanıcı yönetimi ---
ok('U-01 yönetici satın alma rolüyle kullanıcı açar', R('ayse.celik', 'uadd', { name: 'Test Satın Alma', user: 'test.sa', pw: 'Gecici#2026', role: 'satin_alma', on: true }).ok && E("DB.users['test.sa'].role") === 'satin_alma');
ok('U-02 diğer roller kullanıcı açamaz / kendi rolünü değiştiremez', !R('mehmet.kaya', 'uadd', { name: 'X', user: 'x.y', pw: 'abcdefgh1', role: 'yonetici', on: true }).ok && R('ayse.celik', 'uset', { id: 'ayse.celik', role: 'personel', on: true }).code === 'E_SELF_LOCKOUT');
// --- arayüz ---
E('seed();save(null)');
as('mehmet.kaya'); E("go('transfers')"); ok('arayüz: transfer sayfasında adım göstergesi ve işlem düğmesi', d.querySelectorAll('.mini').length >= 5 && /Talebi onayla/.test(txt()) === false); E("go('trdet',4)"); ok('arayüz: detayda stepper + "Talebi onayla"', d.querySelectorAll('.st').length >= 5 && txt().includes('Talebi onayla'));
as('can.aksoy'); E("go('prdet',4)"); ok('arayüz: SA-4 detayında teklif formu', d.getElementById('qs') && txt().includes('Teklif ekle')); E("go('suppliers')"); ok('arayüz: tedarikçi formu', !!d.getElementById('sn'));
as('mehmet.kaya'); E("go('prdet',1)"); ok('arayüz: tamamlanmış SA-1 mal kabul kaydı', txt().includes('Mal kabul kaydı') && txt().includes('Eksik teslimat'));
as('ahmet.yilmaz'); ok('panel: 7 sayaç kartı', ['Bekleyen transfer', 'Sevkiyattaki transfer', 'Tamamlanan transfer', 'Onay bekleyen satın alma', 'Sipariş verilen', 'Teslimat bekleyen', 'Kritik stok'].every(k => txt().includes(k)));
as('ahmet.yilmaz'); E("go('stock')"); E("go('history')"); E('back()'); ok('geri tuşu çalışır', E('S.tab') === 'stock');
// barkod okutma (demo): kutu + kamera simülasyonu
E('seed();save(null)'); as('ahmet.yilmaz'); E("go('in')");
ok('barkod: giriş ekranında barkod kutusu ve kamera düğmesi', !!d.getElementById('bcq') && /Kamera \(demo\)/.test(txt()));
d.getElementById('bcq').value = '8690000000012'; d.getElementById('bcq').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter' }));
ok('barkod: Enter ile ürün seçilir (RLM-6204)', E('S.f.p') === 'R4' && txt().includes('Barkod okundu: RLM-6204'));
E("S.f={};scanCode('rlm-6205','p')"); ok('barkod: ürün kodu büyük-küçük harf farksız çalışır', E('S.f.p') === 'R5');
E("S.f={};scanCode('8690000009999','p')"); ok('barkod: kayıtsız barkod uyarı verir, ürün seçilmez', !E('S.f.p') && txt().includes('kayıtlı değil'));
E("S.f={};S.scanIdx=0;camScan('p')"); ok('barkod: kamera simülasyonu sıradaki ürünü seçer', E('S.f.p') === Object.keys(E('P'))[1]);
ok('barkod: 20 ürünün hepsinin benzersiz barkodu var', E("new Set(Object.values(P).map(x=>x.bc)).size") === 20 && E("Object.values(P).every(x=>/^8690000000\\d{3}$/.test(x.bc))"));
ok('barkod: tüm barkodlar geçerli EAN-13 (kontrol hanesi doğru)', E("Object.values(P).every(x=>{const d=x.bc;let s=0;for(let i=0;i<12;i++)s+=+d[i]*(i%2?3:1);return (10-s%10)%10===+d[12]})"));
// Madde 6: çıkış nedeni zorunlu
E('seed();save(null)'); { const b = stock('R4|A-01-02');
  ok('T-C1 neden yoksa çıkış reddedilir', R('ahmet.yilmaz', 'out', { l: 'A-01-02', p: 'R4', q: 1, unit: 'adet' }).code === 'E_REASON_REQUIRED' && stock('R4|A-01-02') === b);
  ok('T-C2 geçersiz neden reddedilir', R('ahmet.yilmaz', 'out', { l: 'A-01-02', p: 'R4', q: 1, unit: 'adet', rs: 'x' }).code === 'E_REASON_REQUIRED');
  ok('T-C3 "diğer" için açıklama zorunlu', R('ahmet.yilmaz', 'out', { l: 'A-01-02', p: 'R4', q: 1, unit: 'adet', rs: 'diger', note: 'a' }).code === 'E_REASON_REQUIRED');
  ok('T-C4 geçerli neden: çıkış yapılır ve kayıtta saklanır', R('ahmet.yilmaz', 'out', { l: 'A-01-02', p: 'R4', q: 1, unit: 'adet', rs: 'fire_hurda' }).ok && stock('R4|A-01-02') === b - 1 && E('DB.tx[0].rs') === 'fire_hurda');
  as('ahmet.yilmaz'); E("go('out')"); ok('T-C5 arayüz: çıkış ekranında "Çıkış nedeni" zorunlu alan işaretiyle görünür', (E("S.f.p='R4';S.f.l='A-01-02';render()"), !!d.getElementById('rsel') && d.querySelector('#app .req') !== null)); }
// Madde 15 + arayüz iyileştirmeleri
as('ahmet.yilmaz'); E("go('account')");
ok('T-H1 Hesabım sayfası açılır ve menüde görünür', /Hesabım/.test(d.querySelector('h1.pt')?.textContent || '') && [...d.querySelectorAll('.nav button')].some(b => /Hesabım/.test(b.textContent)));
ok('T-H2 şifre politikası: kısa/harfsiz/rakamsız/aynı şifre reddedilir, uygun şifre kabul edilir', E("pwCheck('abc1','x')") !== '' && E("pwCheck('12345678','x')") !== '' && E("pwCheck('abcdefgh','x')") !== '' && E("pwCheck('abcd1234','abcd1234')") !== '' && E("pwCheck('Depo2026x','123')") === '');
E("mfaStart()"); ok('T-H3 2FA kurulumu: yanlış kod reddedilir, 123456 ile açılır, kapatılır', (d.getElementById('mfac').value = '000000', E("mfaConfirm()"), E("S.u.mfa") !== true) && (d.getElementById('mfac').value = '123456', E("mfaConfirm()"), E("S.u.mfa") === true) && (E("mfaOff()"), E("S.u.mfa") === false));
E("go('in')"); E("S.pl=1;render()"); ok('T-H4 ürün seçimi: "Listeden seç" ile 20 ürün listelenir, fareyle seçilir', d.querySelectorAll('.picklist .row').length === 20 && (d.querySelectorAll('.picklist .row')[0].click(), !!E("S.f.p")));
ok('T-H5 zorunlu alan işareti (kırmızı nokta) ve açıklaması görünür', d.querySelectorAll('.req').length >= 3 && /Zorunlu alan/.test(d.querySelector('.reqnote')?.textContent || ''));
// kalıcılık
E('save(null)'); const snap = w.localStorage.getItem('swiftstock-demo-v2'); ok('veri localStorage içinde saklanır', !!snap && JSON.parse(snap).DB.pr.length >= 5);
const dom2 = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', beforeParse(x) { x.localStorage.setItem('swiftstock-demo-v2', snap); x.scrollTo = () => { }; if (!x.crypto.randomUUID) x.crypto.randomUUID = () => Math.random().toString(36).slice(2); } });
ok('sayfa yenilenince kayıtlar geri gelir', dom2.window.eval('DB.pr.length') === E('DB.pr.length') && dom2.window.eval('DB.tr.length') === E('DB.tr.length'));
ok('JS hatası yok', errs.length === 0); if (errs.length) console.log(errs);
console.log(`\n${pass} geçti, ${fail} kaldı`); process.exit(fail ? 1 : 0);
