import { useId } from "react";

// A bunch tapers towards the bottom. Keep one berry per scheduled day, even in short months.
const bunches = [
  [], [1], [2], [2,1], [1,2,1], [2,2,1], [3,2,1], [2,3,2], [2,3,2,1],
  [3,3,2,1], [4,3,2,1], [3,3,3,2], [3,4,3,2], [3,4,3,2,1], [4,4,3,2,1],
  [4,5,3,2,1], [4,5,4,2,1], [4,5,4,3,1], [4,5,4,3,2], [4,5,4,3,2,1],
  [4,5,5,3,2,1], [4,5,5,4,2,1], [4,5,5,4,3,1], [4,5,5,4,3,2],
  [4,5,5,4,3,2,1], [5,5,5,4,3,2,1], [5,6,5,4,3,2,1], [5,6,5,5,3,2,1],
  [5,6,6,5,3,2,1], [5,6,6,5,4,2,1], [5,6,6,5,4,3,1], [5,6,6,5,4,3,2],
];

export function Grapes({ goal, colors, animate = false }: { goal: number; colors: string[]; animate?: boolean }) {
  const id = useId().replaceAll(":", "");
  // The combined year view may contain more than one habit on a given day.
  const total = Math.min(goal, 31);
  const filled = goal > 31
    ? Math.min(colors.length === goal ? 31 : 30, Math.ceil(colors.length / goal * 31))
    : colors.length;
  const rows = bunches[total] || [];
  const step = Math.min(80, 242 / Math.max(...rows), 232 / (rows.length * .87 + .15));
  const top = Math.max(56, 138 - (rows.length - 1) * step * .41);
  const radius = step * .495;
  const complete = goal > 0 && goal === colors.length;
  const scale = animate || !goal ? 1 : .75 + .25 * colors.length / goal;
  let index = 0;

  return (
    <svg className="bunch" viewBox="0 0 310 334" xmlns="http://www.w3.org/2000/svg"
      role="img" aria-label={goal ? "포도송이 " + goal + "알 중 " + colors.length + "알 채움" : "예정된 습관 없음"}>
      <defs>
        <radialGradient id={id + "light"} cx=".33" cy=".22" r=".8">
          <stop stopColor="white" stopOpacity=".38"/><stop offset=".5" stopColor="#fff" stopOpacity="0"/>
          <stop offset="1" stopColor="#521257" stopOpacity=".20"/>
        </radialGradient>
        <linearGradient id={id + "leaf"} x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#bbd67d"/><stop offset="1" stopColor="#76ae58"/>
        </linearGradient>
      </defs>
      <g transform={"translate(155 167) scale(" + scale + ") translate(-155 -167)"}>
        <g fill="#ffbe4f" opacity={complete ? 1 : .75} className={complete ? "twinkle" : ""}>
          <path d="M32 46q1 13 11 14-10 1-11 14-1-13-11-14 10-1 11-14M266 211q1 17 14 18-13 1-14 18-1-17-14-18 13-1 14-18M55 244q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11"/>
          <circle cx="285" cy="95" r="3.5"/><circle cx="80" cy="288" r="3.5"/>
        </g>
        <g transform={'translate(155 ' + (top + (goal ? 0 : 20)) + ')'}>
          <path d="M0 15Q-12-30 29-42C60-52 64-20 47-24S61-61 79-41" stroke="#7d9d50" fill="none" strokeWidth="4" strokeLinecap="round"/>
          <path d="M-2 12Q-3-30-21-43" stroke="#7ba150" fill="none" strokeWidth="8" strokeLinecap="round"/>
        </g>
        {rows.map((count, row) => Array.from({ length: count }, (_, column) => {
          const i = index++;
          const color = i < filled ? colors[Math.floor(i * colors.length / filled)] : null;
          const x = 155 + (column - (count - 1) / 2) * step + (row % 2 ? 2 : -2);
          const y = top + step * .56 + row * step * .86 - Math.abs(column - (count - 1)/2) * 2.3;
          return (
            <g key={i} transform={'translate(' + x + ' ' + y + ') scale(' + radius / 20 + ')'}>
              <g key={color || "empty"} className={animate && i === filled - 1 ? "pop" : ""}>
                <circle r="19.6" fill={color || "#fcf6ff"} stroke={color ? "#9b69ad" : "#d5bcdf"} strokeWidth="1.4" strokeOpacity={color ? ".55" : "1"}/>
                <circle r="19.4" fill={"url(#" + id + "light)"} opacity={color ? 1 : .36}/>
                <path d="M-13-5Q-10-12-5-13" stroke="#fff" strokeWidth="4" opacity=".78" strokeLinecap="round" fill="none"/>
                {color && <path d="m-6 1 4 4 8-9" stroke="#fff" strokeWidth="2.7" fill="none" strokeLinecap="round" strokeLinejoin="round"/>}
              </g>
            </g>
          );
        }))}
        <g transform={'translate(155 ' + (top + (goal ? 0 : 20)) + ')'}>
          <path fill={"url(#" + id + "leaf)"} d="M0 0C-18-37-65-41-91-12l14 3-14 13q34 11 47 4l-7 12Q-16 17 0 0M0 1q38-31 77-3l-15 3 16 15-20-1 6 12Q21 30 0 1"/>
          <path d="M-67-10Q-24-15 0 0Q22 1 57 15" fill="none" stroke="#6e9f48" strokeLinecap="round" strokeWidth="3"/>
        </g>
      </g>
    </svg>
  );
}
