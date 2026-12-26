const shapes = {
  today: <><circle cx="12" cy="12" r="4.4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18M8 14h.25m3.75 0h.25m3.75 0h.25M8 17.5h.25m3.75 0h.25"/></>,
  garden: <><path d="M12 21v-6C11 9 15 4 21 4c0 6-1.8 10-9 10M12 17c-6 1-9-3-9-9 5 0 8 2 9 7M7 21h10"/></>,
  settings: <><circle cx="12" cy="12" r="3.5"/><path d="M10 2h4l.65 2.6 2.1 1.2 2.55-.75 2 3.5-1.95 1.9v3.1l1.95 1.9-2 3.5-2.55-.75-2.1 1.2L14 22h-4l-.65-2.6-2.1-1.2-2.55.75-2-3.5 1.95-1.9v-3.1L2.7 8.55l2-3.5 2.55.75 2.1-1.2Z"/></>,
  check: <path d="m4.8 12.4 4.6 4.5 10-10"/>,
  add: <path d="M5 12h14M12 5v14"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  back: <path d="m14.5 5-7 7 7 7"/>,
  next: <path d="m9.5 5 7 7-7 7"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  edit: <path d="m4 16 12-12a2.9 2.9 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>,
  upload: <path d="M12 15V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>,
  drop: <path d="M5 14a7 7 0 0 0 14 0c0-3-3-6-7-12-4 6-7 9-7 12zm3 0c0 2 1 3 3 3"/>,
  book: <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>,
  walk: <><circle cx="14" cy="4" r="1.7"/><path d="m5 12 3-4 4-1 4 5 4 1M12 7l-2 7 4 3 1 5M10 14l-2 4-4 3"/></>,
  palette: <><path d="M12 2a10 10 0 1 0 0 20c2 0 2.9-1 2-3-1-2 0-3 2-3h2a4 4 0 0 0 4-4A10 10 0 0 0 12 2Z"/><path strokeWidth="3" d="M6.7 12h0m2-4.6h0m5-.9h0m3.9 3.6h0"/></>,
  heart: <path d="M12 21C9 18 2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-7 10-10 13Z"/>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/></>,
  spark: <path d="M10 4C9 11 8 12 2 13c6 1 7 2 8 9 1-7 2-8 8-9-6-1-7-2-8-9M19 2v6m-3-3h6"/>,
};

export function Icon({ name, size = 21 }: { name: keyof typeof shapes; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      {shapes[name]}
    </svg>
  );
}

export function Logo() {
  return (
    <svg width="38" height="41" viewBox="0 0 40 43" fill="none" aria-hidden="true">
      <path d="M19.5 13Q20 6 14 3" stroke="#537c4d" strokeWidth="2.7" strokeLinecap="round"/>
      <path d="M19 10Q21-1 34 2Q32 12 19 10Z" fill="#89b563"/>
      <g fill="#9263cb">
        <circle cx="9" cy="17" r="6.6"/><circle cx="31" cy="17" r="6.6"/>
        <circle cx="14" cy="27" r="6.7" fill="#8156b6"/><circle cx="26" cy="27" r="6.7" fill="#af80d8"/>
        <circle cx="20" cy="35" r="6.6" fill="#9563cb"/><circle cx="20" cy="17" r="8" fill="#bc8de2"/>
      </g>
      <path d="M16.7 16v.6m6.6-.6v.6m-5 2.7q1.7 2 3.4 0" stroke="#472c58" strokeWidth="1.6" strokeLinecap="round"/>
      <path d="m6.6 15 1-.8m19 10 1-.8m-10 11 1-.8" stroke="white" strokeWidth="2" opacity=".64" strokeLinecap="round"/>
    </svg>
  );
}
