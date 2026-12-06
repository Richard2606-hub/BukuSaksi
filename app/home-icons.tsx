const paths = {
  book: "M3 4c3-1.5 6-1.2 9 1 3-2.2 6-2.5 9-1v15c-3-1.4-6-1-9 1-3-2-6-2.4-9-1z M12 5v15 M5.5 8l4 .7 M15 8.7l3.5-.7",
  camera: "M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
  pen: "m4 16-1 5 5-1L21 7l-4-4z M14 6l4 4",
  bell: "M4 17h16l-2-3V9a6 6 0 0 0-12 0v5z M10 20q2 3 4 0",
  people: "M14 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M3 20v-2a7 7 0 0 1 14 0v2z M17 5q5 1 2 6 M19 14q3 1 3 6",
  import: "M12 3v12m-5-5 5 5 5-5 M4 15v6h16v-6",
  chart: "M3 3v18h18 M7 16v-4m5 4V6m5 10V9",
  person: "M15.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z M4 21v-2a8 7 0 0 1 16 0v2z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  more: "M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0 M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0 M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z",
  x: "M6 6l12 12M18 6 6 18",
  shop: "M4 4h16l1.5 5h-19z M4.5 9v11h15V9 M10 20v-5.5h4V20",
} as const;

export function HomeIcon({ name }: { name: keyof typeof paths }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

