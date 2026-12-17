/** 案头器物与页边符号。使用同一 24 格图版，细线随墨色变化。 */
const paths = {
  bell:'M10 5V4a2 2 0 0 1 4 0v1M4 17q2-2 2-6a6 6 0 0 1 12 0q0 4 2 6l1 1H3ZM6 14h12m-8 6a2.2 2.2 0 0 0 4 0M9 10q.2-1.5 1.5-2',
  retry:'M20 10a8.3 8.3 0 1 0-.6 6M20 4v6h-6',
  undo:'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v4',
  bag:'M3 8h18v12H3zM3 8l2-4h14l2 4M2 12h8m4 0h8M10 11h4v4h-4zM7 8v12m10-12v12M5 20v2m14-2v2',
  palace:'M12 1v2M4 7q5-1 8-4 3 3 8 4M2 6q1 3 6 3h8q5 0 6-3M6 9q-1 3-4 4h20q-3-1-4-4M5 13v7m14-7v7M3 20h18M1 22h22M9 20v-5h6v5M12 15v5M7 11h10',
  world:'M2 4l7-2 6 3 7-2v17l-7 2-6-3-7 2ZM9 2v5m0 8v4m6-14v3m0 8v6M4 14l5-5 3 4 4-3 4 4M5 16q3-2 7 0t7 0M5 7h1M18 7h1',
  settings:'M2 5h5m6 0h9M2 12h10m6 0h4M2 19h3m6 0h11M7 5l3-3 3 3-3 3ZM12 12l3-3 3 3-3 3ZM5 19l3-3 3 3-3 3Z',
  expand:'M2 9V2h7M2 6h4V2m9 0h7v7m0-3h-4V2M2 15v7h7m-7-4h4v4m9 0h7v-7m0 3h-4v4',
  people:'M7 10a4 4 0 0 0 8 0V8c0-5-8-5-8 0zM8 8q4 0 5-3l2 3m-6-4q0-4 4-2l1 2M2 22q0-5 5-6l5 6m-4-1 7-5q4 1 5 6m-2-16q5 3 0 7m1 2 3 2',
  book:'M5 2h15v18H5q-4 0-2-3V4q0-2 2-2Zm-2 16q0-1 2-1h15m-17 2q0 3 3 3h15M7 2v15M5 5h4M5 9h4M5 13h4M14 5h3v8h-3z',
  fan:'M3 7Q12-1 21 7l2 3-11 10L1 10ZM3 11q9-9 18 0M6 5l6 15L18 5M12 4v16m-2-1 4 0m-2 1v3m-3-8q2-2 6 0',
  brush:'M9 14 18 2q1-2 3 0t-1 4L11 16ZM11 11l3 3M9 14c-6 0-3 5-7 7 6 2 10-1 9-5M5 21l3-3m7 3h7M16 18h4',
  pin:'M20 10Q20 15 12 22 4 15 4 10a8 8 0 1 1 16 0ZM8 10l4-4 4 4-4 4zM4 21H2m18 0h2',
  forward:'m8 4 8 8-8 8m-3-8h5',
  scroll:'M4 4h16v15H4zM2 2h20v2H2zM2 19h20v2H2ZM8 9h8M8 12h8M8 15h5M12 21v2',
  memory:'M3 8h18v13H3zM3 8l2-4h14l2 4M1 11h22m-14 0v4l3 2 3-2v-4M7 4h10M9 4V2h6v2m-9 14h1m10 0h1',
  theatre:'M2 3h20v3H2zM4 6v14h16V6M2 22h20M9 6q0 5-5 8m11-8q0 5 5 8M9 13l3-3 3 3-3 3Z',
  down:'M12 3v16M5 12l7 7 7-7m-14 10h14',
}
export default function PlayIcon({name}:{name:keyof typeof paths}){
  return <svg className="play-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.42" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
