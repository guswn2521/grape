"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { isDue, monthStats, shiftDay, toggleDay, weekday, WEEKDAY_LABELS, type Habit } from "@/lib/scheduler";
import { downloads } from "@/lib/downloads";
import { HabitForm, scheduleLabel } from "./habit-form";
import { Calendar, summary, Vineyard } from "./history";
import { Grapes } from "./grapes";
import { Icon, Logo } from "./icons";
import { Settings } from "./settings";
import { useJournal } from "./use-journal";

const tabs = { today: "오늘", calendar: "달력", garden: "포도밭" };
type Tab = keyof typeof tabs;
type Panel = "settings" | "add" | Habit;
const subscribe = () => () => {};
const getClient = () => true;
const getServer = () => false;
const artwork = 'url("' + (process.env.NEXT_PUBLIC_BASE_PATH || "") + '/grapes.webp")';

function DayLabel({ today }: { today: string }) {
  return <div className="date"><Icon name="today" size={18}/>
    {Number(today.slice(5, 7))}월 {Number(today.slice(-2))}일 {WEEKDAY_LABELS[weekday(today)]}요일
  </div>;
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}
      onClick={event => { if (event.target === ref.current) close(); }}>
      <div className="sheet">
        <header><h2>{title}</h2><button className="round" aria-label="닫기" onClick={close}><Icon name="close"/></button></header>
        {children}
      </div>
    </dialog>
  );
}

function TodayCard({ habit, today, toggle, edit, calendar }: {
  habit: Habit; today: string; toggle: () => void; edit: () => void; calendar: () => void;
}) {
  const { goal, done, colors } = summary(habit, (habit.start > today ? habit.start : today).slice(0, 7), today);
  const checked = !!habit.fills[today];
  const complete = done > 0 && goal === done;
  const upcoming = today < habit.start;
  const rest = !checked && !isDue(habit, today);
  return (
    <article className="today-card surface">
      <header>
        <span className="repeat"><span className="dot" style={{ background: habit.color }}/>{scheduleLabel(habit.weekdays)}</span>
        <button className="round" aria-label={habit.name + " 수정"} onClick={edit}><Icon name="edit" size={18}/></button>
      </header>
      <h2>{habit.name}</h2>
      <div className="art" style={{ backgroundImage: "radial-gradient(ellipse, " + habit.color + "25, transparent 69%)" }}>
        <Grapes goal={goal} colors={colors} animate/>
      </div>
      <div className="card-foot">
        <button className="open-calendar" onClick={calendar}>
          <Icon name="calendar" size={17}/>
          {upcoming ? habit.start + " 시작" : complete ? "한 송이 완성 · " + done + "알" : "이번 달 " + done + "알을 채웠어요"}
          <Icon name="next" size={15}/>
        </button>
        <button className={checked ? "filled" : "primary"} aria-pressed={checked} disabled={rest} onClick={toggle}>
          <Icon name={rest ? "heart" : "check"}/>{checked ? "오늘 실천 완료" : upcoming ? "시작 전이에요" : rest ? "오늘은 쉬는 날" : "오늘 포도알 채우기"}
        </button>
      </div>
    </article>
  );
}

function Journal() {
  const { journal, lan, today, toast, setToast, commit, undo } = useJournal();
  const { store, previous, error, damaged } = journal;
  const { habits } = store;
  const [tab, setTab] = useState<Tab>("today");
  const [panel, setPanel] = useState<Panel | undefined>(lan.code && !lan.token ? "settings" : undefined);
  const [chosen, setChosen] = useState("");
  const [month, setMonth] = useState<string>();
  const [editError, setEditError] = useState("");
  const active = habits.filter(h => !h.end || h.end >= today);
  const archived = habits.filter(h => h.end && h.end < today);
  const selected = habits.find(h => h.id === chosen) || active.find(h => h.start <= today) || active[0] || archived.at(-1);
  const thisMonth = today.slice(0, 7);
  const currentMonth = month ?? (selected?.end && selected.end < today ? selected.end.slice(0, 7)
    : selected && selected.start > today ? selected.start.slice(0, 7) : thisMonth);
  const dueToday = active.filter(h => isDue(h, today) || h.fills[today]);
  const count = dueToday.filter(h => h.fills[today]).length;
  const lastWeek = shiftDay(today, -7);
  const returning = habits.some(h => Object.keys(h.fills).some(day => day < lastWeek))
    && !habits.some(h => Object.keys(h.fills).some(day => day >= lastWeek && day <= today));

  function close() {
    setPanel(undefined);
    setEditError("");
  }

  function navigate(next: Tab) {
    setTab(next);
    setMonth(undefined);
    window.scrollTo(0, 0);
  }

  function openMonth(id: string, date: string) {
    if (tab !== "calendar") navigate("calendar");
    setMonth(date);
    setChosen(id);
  }

  function save(next: Habit) {
    const editing = typeof panel === "object";
    if (editing && !habits.includes(panel)) {
      setEditError("다른 창에서 습관이 바뀌었어요. 다시 열어 주세요.");
      return;
    }
    const items = editing ? habits.map(h => h === panel ? next : h) : [next, ...habits];
    commit({ ...store, habits: items }, editing ? "습관을 수정했어요." : "새 포도송이가 생겼어요!");
    setChosen(next.id);
    close();
    if (!editing) navigate("today");
  }

  function remove(habit: Habit) {
    if (!habits.includes(habit)) {
      setEditError("다른 창에서 습관이 바뀌었어요. 다시 열어 주세요.");
      return;
    }
    if (commit({ ...store, habits: habits.filter(h => h !== habit) }, "습관을 삭제했어요.", true)) {
      navigate("today");
      close();
    } else setEditError("저장하지 못해 삭제를 취소했어요. 저장 공간을 확인해 주세요.");
  }

  function toggle(habit: Habit, key: string) {
    const next = toggleDay(habit, key, today);
    if (next === habit) return;
    const stats = monthStats(next, key.slice(0, 7), today);
    const message = !next.fills[key] ? "포도알을 비웠어요."
      : stats.goal === stats.done ? "나만의 포도송이가 완성됐어요!"
      : stats.done === 7 ? "벌써 일곱 알이나 모았어요!"
      : stats.done === 1 ? "첫 번째 포도알이 열렸어요!" : "한 알 더 채웠어요!";
    commit({ ...store, habits: habits.map(h => h === habit ? next : h) }, message);
    setChosen(next.id);
  }

  const onboarding = !habits.length && tab === "today";
  return (
    <>
      <header className="site-head">
        <div className="bar">
          <button className="brand" onClick={() => navigate("today")}><Logo/>오늘도 한 알</button>
          <nav aria-label="주 메뉴">
            {(Object.keys(tabs) as Tab[]).map(key =>
              <button key={key} aria-current={tab === key ? "page" : undefined}
                onClick={() => navigate(key)}><Icon name={key}/>{tabs[key]}</button>
            )}
          </nav>
          <div className="site-tools">
            {lan.role === "standalone" && <a className="install-link" href={downloads.guide}>
              <Icon name="download" size={18}/>다운로드
            </a>}
            <button className="round settings-button" aria-label="설정" onClick={() => setPanel("settings")}><Icon name="settings" size={23}/></button>
          </div>
        </div>
      </header>
      <main>
        {lan.role !== "standalone" && <button className="lan-chip" onClick={() => setPanel("settings")}>
          <Icon name="lock" size={15}/>{lan.role === "pc" ? "아이폰 연결" : "내 PC"} · {lan.label}<Icon name="next" size={14}/>
        </button>}
        {error && <div className="warning" role="alert">{error}
          <button className="text-action" onClick={() => setPanel("settings")}>백업과 복원</button>
        </div>}
        {damaged !== undefined ? <div className="blank"><h1>기록을 확인해 주세요</h1>
          <button className="primary" onClick={() => setPanel("settings")}>복원 설정 열기</button></div>
        : onboarding ? <>
          <section className="surface welcome">
            <div className="cover" style={{ backgroundImage: artwork }}>
              <DayLabel today={today}/>
              <h1>오늘부터 한 알씩<br/>채워볼까요?</h1>
              <p>작은 습관이 모여 나만의 포도밭이 돼요.</p>
            </div>
            <div className="form-wrap">
              <HabitForm first today={today} onSave={save}/>
            </div>
          </section>
          <button className="privacy" onClick={() => setPanel("settings")}><Icon name="lock" size={15}/>{lan.token ? "우리 집 PC와 동기화 · 백업과 복원" : "이 브라우저에만 저장돼요 · 백업과 복원"}</button>
        </> : tab === "today" ? <>
          <div className="today-head">
            <div>
              <DayLabel today={today}/>
              <h1>{returning ? "다시 만나서 반가워요!" : count && count === dueToday.length ? "오늘의 포도알을 다 채웠어요!" : dueToday.length ? "오늘도 한 알 채워볼까요?" : "오늘도 반가워요!"}</h1>
            </div>
            <button className="secondary" onClick={() => setPanel("add")}><Icon name="add" size={18}/>새 습관</button>
          </div>
          {active.length > 0 && <div className="daily-count"><span>오늘의 습관</span> {dueToday.length ? count + " / " + dueToday.length : "오늘은 쉬어 가요"}</div>}
          <div className="cards">
            {active.map(h => <TodayCard key={h.id} habit={h} today={today} edit={() => setPanel(h)}
              calendar={() => openMonth(h.id, h.start > today ? h.start.slice(0, 7) : thisMonth)} toggle={() => toggle(h, today)}/>)}
          </div>
          {!active.length && <div className="surface blank">
            <h2>새로운 포도송이를 키워 보세요.</h2>
            <button className="primary" onClick={() => setPanel("add")}><Icon name="add"/>새 습관 만들기</button>
          </div>}
          {!!archived.length && <details className="archive">
            <summary>지난 습관 {archived.length}개</summary>
            {archived.map(h => <div key={h.id}>
              <button onClick={() => openMonth(h.id, h.end!.slice(0, 7))}><span className="dot" style={{ background: h.color }}/>{h.name} · {h.end}까지</button>
              <button className="round" aria-label={h.name + " 수정"} onClick={() => setPanel(h)}><Icon name="edit" size={17}/></button>
            </div>)}
          </details>}
        </> : tab === "garden" ? <Vineyard habits={habits} today={today} openMonth={openMonth}/>
        : selected ? <Calendar habits={habits} habit={selected} month={currentMonth} today={today}
            onChange={openMonth} onToggle={toggle} onEdit={() => setPanel(selected)}/>
        : <div className="surface blank"><Logo/><h1>나의 달력</h1><p>습관을 만들면 날짜별로 기록할 수 있어요.</p>
          <button className="primary" onClick={() => navigate("today")}>첫 습관 만들기</button>
        </div>}
        {lan.role === "standalone" && <aside className="home-downloads" aria-label="기기별 다운로드">
          <a href={downloads.windows} download><Icon name="download" size={17}/>윈도우 프로그램</a>
          <a href={downloads.shortcut} download><Icon name="download" size={17}/>아이폰 단축어</a>
          <a href={downloads.guide}>설치 방법<Icon name="next" size={15}/></a>
        </aside>}
      </main>
      {panel && <Dialog title={panel === "settings" ? "설정" : panel === "add" ? "새 습관 만들기" : "습관 수정"} close={close}>
        {panel === "settings" ? <Settings lan={lan} store={store} damaged={damaged} today={today}
          undo={previous ? () => { undo(); close(); } : undefined}
          restore={data => {
            if (!commit(data, "백업을 복원했어요.", true)) return false;
            close();
            navigate("today");
            return true;
          }}/>
        : <HabitForm habit={typeof panel === "object" ? panel : undefined} today={today}
            onSave={save} onDelete={typeof panel === "object" ? () => remove(panel) : undefined}/>}
        {editError && <p role="alert">{editError}</p>}
      </Dialog>}
      {toast && !panel && <div className="toast" role="status">
        <span>{toast}</span>
        {previous && <button onClick={undo}>되돌리기</button>}
        <button aria-label="알림 닫기" onClick={() => setToast("")}><Icon name="close" size={17}/></button>
      </div>}
    </>
  );
}

export function YearScheduler() {
  const mounted = useSyncExternalStore(subscribe, getClient, getServer);
  return mounted ? <Journal/> : <div className="loading"><Logo/>오늘도 한 알</div>;
}
