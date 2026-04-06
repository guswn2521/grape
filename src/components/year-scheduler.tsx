"use client";

import {
  PASTEL_COLOR_PRESETS,
  SCHEDULER_MONTHS,
  SCHEDULER_STORAGE_KEY,
  WEEKDAY_LABELS,
  YEAR_RANGE_LABEL,
  createDefaultStore,
  sanitizeStoredSchedulerStore,
  type DateKey,
  type SchedulerStore,
} from "@/lib/scheduler";
import { useEffect, useId, useMemo, useState } from "react";

function hexToRgb(color: string) {
  const value = color.replace("#", "");
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function makeShadowColor(color: string, opacity: number) {
  const { r, g, b } = hexToRgb(color);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function getTextColor(backgroundColor: string) {
  const { r, g, b } = hexToRgb(backgroundColor);
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  return brightness > 182 ? "#4b2b36" : "#fffafc";
}

export function YearScheduler() {
  const customColorId = useId();
  const [currentMonthIndex, setCurrentMonthIndex] = useState(0);
  const [store, setStore] = useState<SchedulerStore>(() => createDefaultStore());
  const [hasLoadedStore, setHasLoadedStore] = useState(false);

  const currentMonth = SCHEDULER_MONTHS[currentMonthIndex];
  const currentMonthState = store.months[currentMonth.key];

  const monthlyProgress = useMemo(() => {
    const filledCount = currentMonth.dateKeys.reduce((count, dateKey) => {
      return currentMonthState.fills[dateKey] ? count + 1 : count;
    }, 0);

    return {
      completionRatio: `${filledCount}/${currentMonth.daysInMonth}`,
      summaryLabel: `${filledCount}알을 채웠어요`,
    };
  }, [currentMonth, currentMonthState.fills]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SCHEDULER_STORAGE_KEY);
      if (stored) {
        setStore(sanitizeStoredSchedulerStore(JSON.parse(stored)));
      }
    } catch {
      setStore(createDefaultStore());
    } finally {
      setHasLoadedStore(true);
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedStore) {
      return;
    }

    window.localStorage.setItem(SCHEDULER_STORAGE_KEY, JSON.stringify(store));
  }, [hasLoadedStore, store]);

  const handleColorChange = (nextColor: string) => {
    setStore((previousStore) => ({
      ...previousStore,
      activeColor: nextColor.toLowerCase(),
    }));
  };

  const handleTitleChange = (nextTitle: string) => {
    setStore((previousStore) => ({
      ...previousStore,
      months: {
        ...previousStore.months,
        [currentMonth.key]: {
          ...previousStore.months[currentMonth.key],
          title: nextTitle,
        },
      },
    }));
  };

  const handleDateToggle = (dateKey: DateKey) => {
    setStore((previousStore) => {
      const monthState = previousStore.months[currentMonth.key];
      const nextFills = { ...monthState.fills };

      if (nextFills[dateKey] === previousStore.activeColor) {
        delete nextFills[dateKey];
      } else {
        nextFills[dateKey] = previousStore.activeColor;
      }

      return {
        ...previousStore,
        months: {
          ...previousStore.months,
          [currentMonth.key]: {
            ...monthState,
            fills: nextFills,
          },
        },
      };
    });
  };

  const activeColorShadow = makeShadowColor(store.activeColor, 0.3);
  const canMoveBackward = currentMonthIndex > 0;
  const canMoveForward = currentMonthIndex < SCHEDULER_MONTHS.length - 1;

  return (
    <main className="relative isolate overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[22rem] bg-[radial-gradient(circle_at_top,_rgba(246,169,196,0.28),_transparent_54%)]" />
      <div className="pointer-events-none absolute right-[-6rem] top-24 h-52 w-52 rounded-full bg-[rgba(217,215,251,0.52)] blur-3xl" />
      <div className="pointer-events-none absolute left-[-4rem] top-52 h-56 w-56 rounded-full bg-[rgba(255,217,200,0.52)] blur-3xl" />

      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="grid flex-1 gap-6 lg:grid-cols-[0.92fr_1.08fr]">
          <section className="rounded-[2rem] border border-white/70 bg-[var(--panel)] p-5 shadow-[0_28px_80px_var(--shadow)] backdrop-blur-xl sm:p-7">
            <div className="inline-flex rounded-full border border-white/80 bg-white/80 px-3 py-1.5 text-[11px] font-semibold tracking-[0.22em] text-[var(--rose-500)] uppercase">
              Yearly Scheduler
            </div>

            <h1 className="mt-5 text-4xl leading-tight text-[var(--foreground)] sm:text-5xl">
              파스텔 핑크로
              <br />
              하루를 포도알처럼 채우는 달력
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--ink-soft)] sm:text-[15px]">
              한 달씩 넘기면서 날짜를 누르면 포도알이 부드럽게 채워져요. 제목은 비워 두었고,
              원하는 할 일을 직접 적어 한 해 동안 이어갈 수 있게 만들었습니다.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-[1.5rem] border border-white/80 bg-white/80 p-4">
                <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-soft)] uppercase">
                  기간
                </p>
                <p className="mt-2 text-lg font-semibold text-[var(--foreground)]">{YEAR_RANGE_LABEL}</p>
              </div>
              <div className="rounded-[1.5rem] border border-white/80 bg-white/80 p-4">
                <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-soft)] uppercase">
                  저장
                </p>
                <p className="mt-2 text-lg font-semibold text-[var(--foreground)]">
                  {hasLoadedStore ? "이 기기에 자동 저장" : "저장 준비 중"}
                </p>
              </div>
              <div className="rounded-[1.5rem] border border-white/80 bg-white/80 p-4">
                <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-soft)] uppercase">
                  현재 색
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <span
                    className="h-8 w-8 rounded-full border border-white/80"
                    style={{
                      backgroundColor: store.activeColor,
                      boxShadow: `0 10px 24px ${activeColorShadow}`,
                    }}
                  />
                  <span className="font-medium text-[var(--foreground)]">{store.activeColor}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-[1.75rem] border border-white/80 bg-[var(--panel-strong)] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-soft)] uppercase">
                    색상 팔레트
                  </p>
                  <p className="mt-2 text-base font-semibold text-[var(--foreground)]">
                    원하는 색으로 오늘의 알을 채워보세요
                  </p>
                </div>
                <div
                  className="hidden rounded-full px-3 py-1 text-xs font-semibold text-[var(--rose-500)] sm:inline-flex"
                  style={{
                    backgroundColor: makeShadowColor(store.activeColor, 0.14),
                  }}
                >
                  현재 브러시
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                {PASTEL_COLOR_PRESETS.map((color) => {
                  const isActive = store.activeColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => handleColorChange(color)}
                      aria-label={`${color} 색 선택`}
                      className="flex items-center gap-2 rounded-full border px-2.5 py-2 transition hover:-translate-y-0.5"
                      style={{
                        borderColor: isActive ? color : "rgba(255,255,255,0.86)",
                        backgroundColor: isActive ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.72)",
                        boxShadow: isActive ? `0 12px 24px ${makeShadowColor(color, 0.26)}` : "none",
                      }}
                    >
                      <span
                        className="h-8 w-8 rounded-full border border-white/80"
                        style={{ backgroundColor: color }}
                      />
                      <span className="text-xs font-medium text-[var(--foreground)]">{color}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-col gap-3 rounded-[1.4rem] border border-dashed border-[rgba(203,98,138,0.26)] bg-white/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                <label htmlFor={customColorId} className="text-sm font-medium text-[var(--foreground)]">
                  직접 색 고르기
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id={customColorId}
                    type="color"
                    value={store.activeColor}
                    onChange={(event) => handleColorChange(event.target.value)}
                    className="h-11 w-16 rounded-xl border-none bg-transparent p-0"
                    aria-label="직접 색 고르기"
                  />
                  <div className="rounded-full border border-white/80 bg-white/[0.85] px-3 py-2 text-sm font-medium text-[var(--foreground)]">
                    {store.activeColor}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-[2rem] border border-white/70 bg-[var(--panel)] p-4 shadow-[0_28px_80px_var(--shadow)] backdrop-blur-xl sm:p-5">
            <div className="rounded-[1.8rem] border border-white/70 bg-[var(--panel-strong)] p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-soft)] uppercase">
                    월별 스케줄러
                  </p>
                  <h2 className="mt-2 text-3xl text-[var(--foreground)] sm:text-[2.2rem]">
                    {currentMonth.longLabel}
                  </h2>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setCurrentMonthIndex((value) => value - 1)}
                    disabled={!canMoveBackward}
                    className="rounded-full border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-45"
                    style={{
                      borderColor: "rgba(255,255,255,0.86)",
                      backgroundColor: "rgba(255,255,255,0.84)",
                    }}
                  >
                    이전 달
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentMonthIndex((value) => value + 1)}
                    disabled={!canMoveForward}
                    className="rounded-full border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-45"
                    style={{
                      borderColor: "rgba(255,255,255,0.86)",
                      backgroundColor: "rgba(255,255,255,0.84)",
                    }}
                  >
                    다음 달
                  </button>
                </div>
              </div>

              <div className="mt-5 rounded-[1.75rem] border border-[rgba(246,169,196,0.28)] bg-white/[0.82] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex-1">
                    <input
                      value={currentMonthState.title}
                      onChange={(event) => handleTitleChange(event.target.value)}
                      placeholder="예: 유산균먹기"
                      maxLength={40}
                      aria-label={`${currentMonth.longLabel} 제목`}
                      className="w-full border-b border-dashed border-[rgba(203,98,138,0.42)] bg-transparent px-1 py-3 text-2xl text-[var(--foreground)] outline-none placeholder:text-[rgba(127,96,112,0.42)] sm:text-[2rem]"
                    />
                  </div>
                  <div className="rounded-[1.25rem] bg-[var(--rose-100)] px-4 py-3 text-sm text-[var(--foreground)]">
                    <p className="font-semibold">{monthlyProgress.completionRatio}</p>
                    <p className="mt-1 text-[var(--ink-soft)]">{monthlyProgress.summaryLabel}</p>
                  </div>
                </div>

                <div className="mt-5 rounded-[1.6rem] border border-[rgba(246,169,196,0.18)] bg-[linear-gradient(180deg,_rgba(255,246,250,0.96),_rgba(255,255,255,0.98))] p-4 sm:p-5">
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-soft)] uppercase">
                        날짜를 눌러 체크하기
                      </p>
                      <p className="mt-2 text-sm text-[var(--foreground)]">
                        같은 색을 한 번 더 누르면 비워지고, 다른 색을 선택한 뒤 누르면 새 색으로 덮어써져요.
                      </p>
                    </div>
                    <div className="hidden h-16 w-16 rounded-[45%_55%_55%_45%] bg-[linear-gradient(180deg,_rgba(246,169,196,0.76),_rgba(255,214,228,0.82))] shadow-[0_16px_32px_rgba(246,169,196,0.28)] sm:block" />
                  </div>

                  <div className="grid grid-cols-7 gap-2 px-1 text-center text-xs font-semibold tracking-[0.12em] text-[var(--ink-soft)]">
                    {WEEKDAY_LABELS.map((label) => (
                      <div key={label} className="py-2">
                        {label}
                      </div>
                    ))}
                  </div>

                  <div className="mt-2 space-y-3">
                    {currentMonth.weeks.map((week) => (
                      <div
                        key={`${currentMonth.key}-week-${week.rowIndex}`}
                        className="grid grid-cols-7 gap-2 sm:gap-3"
                        style={{
                          paddingLeft: `${week.paddingStart}px`,
                          paddingRight: `${week.paddingEnd}px`,
                        }}
                      >
                        {week.cells.map((cell) => {
                          if (cell.kind === "empty") {
                            return <div key={cell.key} className="aspect-square" aria-hidden="true" />;
                          }

                          const fillColor = currentMonthState.fills[cell.dateKey];
                          const textColor = fillColor ? getTextColor(fillColor) : "#4b2b36";

                          return (
                            <button
                              key={cell.key}
                              type="button"
                              onClick={() => handleDateToggle(cell.dateKey)}
                              aria-label={`${currentMonth.longLabel} ${cell.dayNumber}일 ${cell.weekdayLabel}요일`}
                              className="group flex aspect-square w-full flex-col items-center justify-center rounded-full border text-center transition duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rose-500)]"
                              style={{
                                borderColor: fillColor ? makeShadowColor(fillColor, 0.5) : "rgba(255,255,255,0.9)",
                                backgroundColor: fillColor ?? "rgba(255,255,255,0.84)",
                                color: textColor,
                                boxShadow: fillColor
                                  ? `0 14px 30px ${makeShadowColor(fillColor, 0.32)}`
                                  : "0 12px 22px rgba(242, 207, 222, 0.42)",
                              }}
                            >
                              <span className="text-lg font-semibold leading-none sm:text-[1.4rem]">
                                {cell.dayNumber}
                              </span>
                              <span
                                className="mt-1 text-[10px] font-medium sm:text-[11px]"
                                style={{ color: fillColor ? textColor : "#8a6472" }}
                              >
                                {cell.weekdayLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                { label: "4월 시작", value: "봄부터 가볍게 출발" },
                { label: "한 달씩 집중", value: "화면은 한 달만 또렷하게" },
                { label: "개인용 저장", value: "브라우저 자동 저장" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-[1.4rem] border border-white/70 bg-white/[0.78] px-4 py-3"
                >
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-soft)] uppercase">
                    {item.label}
                  </p>
                  <p className="mt-2 text-sm font-medium text-[var(--foreground)]">{item.value}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
