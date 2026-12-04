import subprocess, os
OUTP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'diagrams', 'sekil_7_1_mimari.png')
F='fontname="DejaVu Sans"'
dot = f'''digraph A {{ rankdir=TB; bgcolor=white; nodesep=0.6; ranksep=0.55; {F}; label="Şekil 7.1 – Çalışma mimarisi ve güvenlik katmanları (Yol A)"; labelloc=t; fontsize=18;
node [shape=box, style="rounded,filled", {F}, fontsize=13, margin="0.2,0.12"]; edge [{F}, fontsize=11, color="#2c3a4b"];
U [label="Telefon / tarayıcı\\nNext.js arayüzü (Vercel)\\nYalnız publishable anahtar", fillcolor="#e6eefc"];
SJ [label="supabase-js\\n(oturum JWT'si)", fillcolor="#ffffff"];
subgraph cluster_sb {{ label="Supabase projesi"; fontsize=14; style="rounded,dashed"; color="#8a95a3";
  AU [label="Supabase Auth\\n(giriş, JWT üretimi)", fillcolor="#fff3d6"];
  PR [label="PostgREST (Data API)\\nJWT doğrular, rolü seçer\\n(anon / authenticated)", fillcolor="#fff3d6"];
  subgraph cluster_db {{ label="PostgreSQL"; fontsize=13; style=rounded; color="#17794f";
    G [label="GRANT / REVOKE\\n(tablo ve fonksiyon yetkisi)", fillcolor="#e3f4ec"];
    RLS [label="Row Level Security\\n(satır bazlı okuma;\\nstok/hareket YAZMA politikası yok)", fillcolor="#e3f4ec"];
    RPC [label="rpc_* fonksiyonları\\n(yetki, doğrulama, kilit,\\nidempotency, tek işlem)", fillcolor="#e3f4ec"];
    T [label="Tablolar + CHECK + UNIQUE\\n+ append-only tetikleyici", fillcolor="#e3f4ec"];
  }}
}}
U -> SJ [label="HTTPS"]; SJ -> AU [label="e-posta / şifre"]; AU -> SJ [label="JWT"]; SJ -> PR [label="REST + Bearer JWT"];
PR -> G -> RLS -> T; G -> RPC -> T [label="SECURITY DEFINER"];
K [label="Gizli (secret / service_role) anahtar\\nBU PROJEDE HİÇ KULLANILMAZ", shape=note, fillcolor="#fbe9e7", color="#b3261e", fontcolor="#b3261e"]; 
}}'''
open('/tmp/arch.dot','w').write(dot)
subprocess.run(['dot','-Tpng','-Gdpi=150','/tmp/arch.dot','-o',OUTP],check=True)
from PIL import Image; print(Image.open(OUTP).size)
