import { useState } from "react";
import { WEEKDAY_LABELS, type Habit } from "@/lib/scheduler";
import { Icon } from "./icons";

const everyDay = [0, 1, 2, 3, 4, 5, 6];
const weekdays = [1, 2, 3, 4, 5];
const colors = [
  ["포도", "#a078db"], ["딸기", "#f183a8"], ["복숭아", "#fc9d73"],
  ["레몬", "#f6c551"], ["민트", "#65c59e"], ["하늘", "#77afee"],
];
const suggestions = [
  ["drop", "물 마시기"], ["book", "책 읽기"], ["walk", "산책하기"],
] as const;

export function scheduleLabel(days: number[]) {
  if (days.length === 7) return "매일";
  if (days.join() === weekdays.join()) return "평일";
  return days.map((day) => WEEKDAY_LABELS[day]).join(" · ");
}

export function HabitForm({ habit, today, first, onSave, onDelete }: {
  habit?: Habit;
  today: string;
  first?: boolean;
  onSave: (habit: Habit) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(habit?.name ?? "");
  const [color, setColor] = useState(habit?.color ?? colors[0][1]);
  const [days, setDays] = useState(habit?.weekdays ?? everyDay);
  const [custom, setCustom] = useState(!["매일", "평일"].includes(scheduleLabel(days)));
  const [chosenStart, setStart] = useState(habit?.start);
  const start = chosenStart ?? today;
  const [end, setEnd] = useState(habit?.end ?? "");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const fills = habit?.fills ?? {};
  const selected = custom ? "직접 선택" : scheduleLabel(days);

  return (
    <form className="habit-form" onSubmit={(event) => {
      event.preventDefault();
      if (deleting) return;
      if (!name.trim()) return setError("습관 이름을 적어 주세요.");
      if (!days.length) return setError("일주일 중 하루 이상을 골라 주세요.");
      if (!start || start.length !== 10 || (end && (end.length !== 10 || end < start))) return setError("시작일과 종료일을 확인해 주세요.");
      if (Object.keys(fills).some(key => key < start || (end && key > end))) {
        return setError("이미 기록한 날짜를 모두 포함하도록 기간을 정해 주세요.");
      }
      const id = habit?.id ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
      onSave({ id, name: name.trim(), color, weekdays: days, start, ...(end && { end }), fills });
    }}>
      {first && <h2>첫 습관 만들기</h2>}
      <section>
        <label htmlFor="habit-name">습관 이름</label>
        <input id="habit-name" type="text" placeholder="예) 아침에 물 한 잔 마시기" value={name}
          maxLength={40} required onChange={e => setName(e.target.value)} />
        {!habit && <div className="suggestions">
          {suggestions.map(([icon, text]) => (
            <button type="button" key={text} onClick={() => setName(text)} aria-pressed={name === text}>
              <Icon name={icon} size={16}/>{text}
            </button>
          ))}
        </div>}
      </section>
      <fieldset>
        <legend>반복 주기</legend>
        <div className="schedule">
          {["매일", "평일", "직접 선택"].map(label => (
            <button key={label} type="button" aria-pressed={selected === label} onClick={() => {
              setCustom(label === "직접 선택");
              if (label === "직접 선택") {
                if (!custom && !habit) setDays([]);
              } else setDays(label === "매일" ? everyDay : weekdays);
            }}>{selected === label && <Icon name="check" size={17}/>}{label}</button>
          ))}
        </div>
        {custom && <div className="weekdays">
          {WEEKDAY_LABELS.map((label, i) => (
            <button type="button" key={label} aria-label={label + "요일"} aria-pressed={days.includes(i)}
              onClick={() => setDays(days.includes(i) ? days.filter(d => d !== i) : [...days, i].sort())}>{label}</button>
          ))}
        </div>}
      </fieldset>
      <fieldset>
        <legend>포도알 색상</legend>
        <div className="swatches">
          {colors.map(([label, value]) => (
            <button type="button" aria-label={label + "색"} key={value}
              aria-pressed={color === value} style={{ backgroundColor: value }}
              onClick={() => setColor(value)}>{color === value && <Icon name="check" size={21}/>}</button>
          ))}
          <label className="custom-color" style={colors.some(([, value]) => color === value) ? {} : { background: color, outline: "2px solid var(--purple)" }}>
            <Icon name="palette" size={19}/>
            <input type="color" aria-label="직접 색 고르기" value={color} onChange={e => setColor(e.target.value)}/>
          </label>
        </div>
      </fieldset>
      <details className="period" open={habit ? true : undefined}>
        <summary><Icon name="calendar" size={17}/>시작일 {start === today ? "오늘" : start}{end && " ~ " + end}<Icon name="down" size={15}/></summary>
        <div>
          <label>시작일<input type="date" min="0001-01-01" max="9999-12-31" required value={start} onChange={e => setStart(e.target.value)}/></label>
          <label>종료일 (선택)<input type="date" min={start || "0001-01-01"} max="9999-12-31" value={end} onChange={e => setEnd(e.target.value)}/></label>
        </div>
        {end && <button type="button" className="text-action" onClick={() => setEnd("")}>종료일 지우기</button>}
        {habit && <p>반복 요일을 바꿔도 채운 포도알은 그대로 남아요.</p>}
      </details>
      {error && <p role="alert">{error}</p>}
      {deleting ? <div className="confirm">
        <p>이 습관과 실천 기록 {Object.keys(fills).length}개를 삭제할까요?</p>
        <div className="actions">
          <button className="secondary" type="button" onClick={() => setDeleting(false)}>취소</button>
          <button className="danger" type="button" onClick={onDelete}>기록까지 삭제</button>
        </div>
      </div> : <>
        <button className="primary" type="submit"><Icon name={habit ? "check" : "add"} />
          {habit ? "변경 사항 저장" : first ? "첫 포도송이 만들기" : "새 포도송이 만들기"}
        </button>
        {habit && <button type="button" className="remove" onClick={() => setDeleting(true)}>습관 삭제</button>}
      </>}
    </form>
  );
}
