// Basit satır içi SVG ikonlar (harici ikon paketi gerektirmez)
const P: Record<string, string> = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  box: "M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  swap: "M4 8h14m0 0l-4-4m4 4l-4 4M20 16H6m0 0l4-4m-4 4l4 4",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  in: "M12 3v12m0 0l-4-4m4 4l4-4M5 21h14",
  out: "M12 15V3m0 0L8 7m4-4l4 4M5 21h14",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5",
  count: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 14l2 2 4-4",
  plus: "M12 5v14M5 12h14",
  users: "M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 20v-1a3 3 0 0 0-2-2.8M16 5.2a3 3 0 0 1 0 5.6",
};
export default function Icon({ name }: { name: keyof typeof P | string }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={P[name] ?? P.box} /></svg>;
}
