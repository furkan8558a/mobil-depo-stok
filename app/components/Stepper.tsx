import { dtShort } from "@/lib/format";

export type StepEvent = { status: string; at: string; user_name: string | null };
// Yatay ilerleme göstergesi: tamamlanan aşamalar dolu ve işaretli, mevcut aşama vurgulu, başlanmamışlar pasif.
// Her aşamanın altında tarih ve işlemi yapan kullanıcı görünür.
export default function Stepper({ steps, labels, current, events, cancelled }: {
  steps: readonly string[]; labels: Record<string, string>; current: string; events: StepEvent[]; cancelled?: boolean }) {
  const idx = steps.indexOf(current);
  const evOf = (k: string) => [...events].reverse().find((e) => e.status === k);
  const cancelEv = events.find((e) => e.status === "iptal");
  const lastDone = cancelled ? Math.max(-1, ...events.map((e) => steps.indexOf(e.status))) : idx;
  return (
    <div className="stepper" role="list" aria-label="İlerleme">
      {steps.map((k, i) => {
        const e = evOf(k);
        const state = cancelled ? (i <= lastDone ? "done" : "off") : i < idx ? "done" : i === idx ? (k === steps[steps.length - 1] ? "done" : "now") : "off";
        return (
          <div key={k} className={"st " + state} role="listitem" aria-current={state === "now" ? "step" : undefined}>
            <div className="dotline"><span className="bullet">{state === "done" ? "✓" : i + 1}</span><span className="bar" /></div>
            <div className="lab">{labels[k]}</div>
            <div className="meta">{e ? <>{dtShort(e.at)}<br />{e.user_name ?? ""}</> : state === "off" ? "—" : ""}</div>
          </div>
        );
      })}
      {cancelled && (
        <div className="st cancel" role="listitem">
          <div className="dotline"><span className="bullet">✕</span></div>
          <div className="lab">{labels["iptal"]}</div>
          <div className="meta">{cancelEv ? <>{dtShort(cancelEv.at)}<br />{cancelEv.user_name ?? ""}</> : ""}</div>
        </div>
      )}
    </div>
  );
}
