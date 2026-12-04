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
  users: "M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 20v-1a3 3 0 0 0-2-2.8M16 5.2a3 3 0 0 1 0 5.6",
  bell: "M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0",
  menu: "M4 6h16M4 12h16M4 18h16",
  back: "M15 5l-7 7 7 7",
  report: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4",
  logout: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  alert: "M12 3l10 18H2zM12 10v5M12 18h.01",
  cart: "M3 4h2l2.4 11h10.2L20 7H6.2M9 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01",
  truck: "M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01",
  plus: "M12 5v14M5 12h14",
};
export default function Icon({ name }: { name: keyof typeof P | string }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={P[name] ?? P.box} /></svg>;
}
