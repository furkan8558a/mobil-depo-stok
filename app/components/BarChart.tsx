// Bağımlılıksız SVG sütun grafiği (gruplu). values: her etiket için seri değerleri
export type Series = { name: string; color: string };
export default function BarChart({ labels, series, values, height = 180, empty = "Gösterilecek veri yok." }: { labels: string[]; series: Series[]; values: number[][]; height?: number; empty?: string }) {
  const max = Math.max(1, ...values.flat());
  if (!labels.length || values.flat().every((v) => v === 0)) return <p className="muted">{empty}</p>;
  const W = 520, H = height, pad = 26, bw = (W - pad * 2) / labels.length, gw = Math.min(bw * 0.7, 56 * series.length), sw = gw / series.length;
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H + 24}`} role="img" aria-label="Sütun grafik">
        <line x1={pad} y1={H} x2={W - pad} y2={H} stroke="#dbe3ef" />
        {labels.map((l, i) => {
          const x0 = pad + i * bw + (bw - gw) / 2;
          return (
            <g key={l + i}>
              {series.map((s, k) => {
                const v = values[i]?.[k] ?? 0, h = (v / max) * (H - 18);
                return <g key={s.name}><rect x={x0 + k * sw} y={H - h} width={sw - 3} height={h} rx={4} fill={s.color} /><text x={x0 + k * sw + (sw - 3) / 2} y={H - h - 4} fontSize="11" textAnchor="middle" fill="#0f1f3d">{v ? new Intl.NumberFormat("tr-TR").format(v) : ""}</text></g>;
              })}
              <text x={pad + i * bw + bw / 2} y={H + 16} fontSize="11" textAnchor="middle" fill="#475569">{l}</text>
            </g>
          );
        })}
      </svg>
      <div className="legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
    </div>
  );
}
