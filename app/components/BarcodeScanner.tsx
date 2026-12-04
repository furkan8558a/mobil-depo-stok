"use client";
import { useEffect, useRef, useState } from "react";

// Kamerayla barkod okur. Tarayıcıda BarcodeDetector varsa onu (Chrome/Android), yoksa zxing kütüphanesini kullanır.
// Kamera yalnız HTTPS'te (veya localhost'ta) açılır; izin verilmezse kullanıcıya açık bir mesaj gösterilir.
export default function BarcodeScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cb = useRef(onCode);
  cb.current = onCode;
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let controls: { stop: () => void } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = (code: string) => { if (stopped) return; stopped = true; cleanup(); cb.current(code); };
    function cleanup() {
      if (timer) clearTimeout(timer);
      try { controls?.stop(); } catch { /* yok say */ }
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    }
    async function start() {
      const video = videoRef.current;
      if (!video) return;
      if (!navigator.mediaDevices?.getUserMedia) { setErr("Bu tarayıcı veya bağlantı kamerayı desteklemiyor. Barkodu kutuya elle yazın."); return; }
      try {
        const constraints = { video: { facingMode: { ideal: "environment" } }, audio: false };
        const BD = (window as any).BarcodeDetector;
        if (BD) {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (stopped) { cleanup(); return; }
          video.srcObject = stream; await video.play(); setReady(true);
          const det = new BD({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"] });
          const loop = async () => {
            if (stopped) return;
            try { const r = await det.detect(video); if (r.length && r[0].rawValue) { done(String(r[0].rawValue)); return; } } catch { /* kare okunamadı */ }
            timer = setTimeout(loop, 250);
          };
          loop();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          controls = await reader.decodeFromConstraints(constraints, video, (result) => { if (result) done(result.getText()); });
          if (stopped) { cleanup(); return; }
          setReady(true);
        }
      } catch (e: any) {
        const n = e?.name || "";
        setErr(n === "NotAllowedError" || n === "SecurityError"
          ? "Kamera izni verilmedi. Tarayıcı adres çubuğundan kamerayı etkinleştirin veya barkodu elle yazın."
          : n === "NotFoundError" ? "Kamera bulunamadı. Barkodu kutuya elle yazın."
          : "Kamera açılamadı. Barkodu kutuya elle yazın.");
      }
    }
    start();
    return () => { stopped = true; cleanup(); };
  }, []);

  return (
    <div className="scanbox" role="dialog" aria-modal="true" aria-label="Barkod tara">
      <div className="scanpanel">
        <div className="scanhead"><b>Barkodu kameraya gösterin</b><button type="button" className="btn small ghost" onClick={onClose}>Kapat</button></div>
        {err ? <div className="notice err">{err}</div> : (
          <div className="scanview">
            <video ref={videoRef} playsInline muted />
            <div className="scanline" aria-hidden="true" />
          </div>
        )}
        {!err && !ready && <p className="muted">Kamera açılıyor… İzin isterse “İzin ver” deyin.</p>}
        {!err && ready && <p className="muted">Barkod okunduğunda ürün otomatik seçilir.</p>}
      </div>
    </div>
  );
}
