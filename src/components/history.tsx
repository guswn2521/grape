import { useRef, useState } from "react";
import { daysInMonth, isDue, monthStats, shiftMonth, weekday, WEEKDAY_LABELS, type Habit } from "@/lib/scheduler";
import { saveYearImage } from "@/lib/year-image";
import { Grapes } from "./grapes";
import { Icon } from "./icons";

function label(month: string) {
  return month.slice(0, 4) + "년 " + Number(month.slice(5)) + "월";
}

export function summary(habit: Habit, month: string, today: string) {
  const colors = daysInMonth(month).filter(day => day <= today && habit.fills[day]).map(day => habit.fills[day]);
  return { ...monthStats(habit, month, today), colors };
}

function Picker({ habits, value, onSelect, all }: {
  habits: Habit[];
  value: string;
  onSelect: (id: string) => void;
  all?: boolean;
}) {
  return (
    <label className="picker">
      <span className="dot" style={{ backgroundColor: habits.find(h => h.id === value)?.color || "#a078db" }}/>
      <select aria-label="습관 선택" value={value} onChange={e => onSelect(e.target.value)}>
        {all && <option value="">모든 습관</option>}
        {habits.map(h => <option key={h.id} value={h.id}>{h.name}{h.end ? " (" + h.start + " ~ " + h.end + ")" : ""}</option>)}
      </select>
      <Icon name="down" size={18}/>
    </label>
  );
}

function Pager({ value, previous, next, unit }: {
  value: string;
  previous?: () => void;
  next?: () => void;
  unit: string;
}) {
  return (
    <div className="pager">
      <button className="round" aria-label={"이전 " + unit} disabled={!previous} onClick={previous}><Icon name="back"/></button>
      <h2>{value}</h2>
      <button className="round" aria-label={"다음 " + unit} disabled={!next} onClick={next}><Icon name="next"/></button>
    </div>
  );
}

export function Calendar({ habits, habit, today, month, onChange, onToggle, onEdit }: {
  habits: Habit[];
  habit: Habit;
  today: string;
  month: string;
  onChange: (id: string, month: string) => void;
  onToggle: (habit: Habit, day: string) => void;
  onEdit: () => void;
}) {
  const { done, goal, colors, due } = summary(habit, month, today);
  const days = daysInMonth(month);
  const now = today.slice(0, 7);
  const periodStart = habit.start.slice(0, 7);
  const periodEnd = habit.end?.slice(0, 7);
  const outside = month < periodStart ? periodStart : (periodEnd && month > periodEnd) ? periodEnd : null;
  function move(offset: number) {
    onChange(habit.id, shiftMonth(month, offset));
  }

  return (
    <section className="surface calendar">
      <div className="month-summary">
        <Picker habits={habits} value={habit.id} onSelect={id => {
          const next = habits.find(h => h.id === id)!;
          onChange(id, month < next.start.slice(0, 7) ? next.start.slice(0, 7)
            : next.end && month > next.end.slice(0, 7) ? next.end.slice(0, 7) : month);
        }}/>
        <Grapes goal={goal} colors={colors} animate/>
        <div>
          <h2>{done === goal && goal ? "한 송이 완성!" : done + "알을 채웠어요"}</h2>
          <p>{goal ? (now === month ? "오늘까지 " + due + "번 예정 · " : "") + "이달 목표 " + goal + "번" : "이달은 예정된 날이 없어요."}</p>
        </div>
        <button className="text-action" onClick={onEdit}><Icon name="edit" size={16}/>습관 수정</button>
      </div>
      <div className="month-detail">
        <Pager value={label(month)} previous={month > "0001-01" ? () => move(-1) : undefined}
          next={month < "9999-12" ? () => move(1) : undefined} unit="달"/>
        <div className="calendar-grid">
          {WEEKDAY_LABELS.map(day => <span key={day}>{day}</span>)}
          {days.map((day, i) => {
            const fill = habit.fills[day];
            const eligible = isDue(habit, day);
            const state = fill ? "완료" : !eligible ? "쉬는 날" : day > today ? "예정" : "미기록";
            return (
              <button key={day} onClick={() => onToggle(habit, day)}
                aria-label={label(month) + " " + (i + 1) + "일 " + WEEKDAY_LABELS[weekday(day)] + "요일 " + state}
                aria-current={day === today ? "date" : undefined} aria-pressed={!!fill}
                disabled={day > today || (!eligible && !fill)}
                className={eligible || fill ? "scheduled" : ""}
                style={{ gridColumnStart: i === 0 ? weekday(day) + 1 : undefined }}>
                <span style={{ backgroundColor: fill, color: fill && bright(fill) < 146 ? "white" : undefined }}>
                  {i + 1}{fill && <Icon name="check" size={12}/>}
                </span>
              </button>
            );
          })}
        </div>
        <div className="calendar-footer">
          <p>날짜를 눌러 기록하고, 다시 눌러 지워요.</p>
          {outside ? <button className="text-action" onClick={() => onChange(habit.id, outside)}>기록 기간으로</button>
            : now !== month && <button className="text-action" onClick={() => onChange(habit.id, now)}>이번 달</button>}
        </div>
      </div>
    </section>
  );
}

function bright(color: string) {
  return [0.299, 0.587, 0.114].reduce((sum, weight, i) => sum + weight * parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16), 0);
}

export function Vineyard({ habits, today, openMonth }: {
  habits: Habit[];
  today: string;
  openMonth: (id: string, month: string) => void;
}) {
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const selected = habits.find(h => h.id === filter);
  const included = selected ? [selected] : habits;
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = String(year).padStart(4, "0") + "-" + String(i + 1).padStart(2, "0");
    const rows = included.map(h => ({ ...summary(h, month, today), id: h.id }));
    const colors = rows.flatMap(r => r.colors);
    const goal = rows.reduce((total, row) => total + row.goal, 0);
    const target = rows.find(row => row.done) || rows.find(row => row.goal) || rows[0];
    return { month, label: (i + 1) + "월", colors, done: colors.length, goal, target: target?.id };
  });
  const total = months.reduce((sum, item) => sum + item.done, 0);

  async function download() {
    if (!field.current) return;
    setSaving(true);
    setError("");
    try {
      const images = field.current.querySelectorAll<SVGSVGElement>("svg.bunch");
      await saveYearImage(year, selected?.name || "모든 습관", months.map((item, i) => ({ ...item, svg: images[i] })));
    } catch {
      setError("그림을 저장하지 못했어요. 브라우저의 다운로드 설정을 확인해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="vineyard">
      <div className="vine-head">
        <Picker habits={habits} value={selected?.id ?? ""} onSelect={setFilter} all/>
        <Pager value={year + "년"} unit="해" previous={year > 1 ? () => setYear(year - 1) : undefined}
          next={year < 9999 ? () => setYear(year + 1) : undefined}/>
        <button className="secondary" onClick={download} disabled={saving}><Icon name="download" size={18}/>{saving ? "저장 중" : "이미지 저장"}</button>
      </div>
      <h1>나의 포도밭</h1>
      <p>{year}년에 <strong>{total}번</strong> 실천했어요.</p>
      {error && <p role="alert">{error}</p>}
      <div className="field" ref={field}>
        {months.map(({ month, label, goal, colors, done, target }) => (
          <button key={month} disabled={!target} onClick={() => openMonth(target, month)}
            className={goal && goal === done ? "complete" : ""}>
            <strong>{label}</strong>
            <Grapes goal={goal} colors={colors}/>
            <span>{goal ? (goal === done ? "완성 · " : "") + done + " / " + goal + "회" : "—"}</span>
          </button>
        ))}
      </div>
      <p className="caption">월을 누르면 습관별 달력을 볼 수 있어요.</p>
    </section>
  );
}
