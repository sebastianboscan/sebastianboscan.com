"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GOAL_MINUTES, PLANS, STORY, type Mode } from "./plan";

const FRAME_SIZE = 600;
const STORAGE_KEY = "gingerbread-glasses-v1";
const GOAL_MS = GOAL_MINUTES * 60_000;
const MODES: readonly Mode[] = ["kit", "graham"];

type View = "pick" | "step" | "done" | "story";
const PICK_COUNT = MODES.length + 1; // last entry opens the story of our house

type BuildState = {
  readonly view: View;
  readonly mode: Mode;
  readonly step: number;
  // Step timer: while running, `end` is the timestamp it reaches zero; while paused, `rem` is what is left.
  readonly stepRun: boolean;
  readonly stepEnd: number;
  readonly stepRem: number;
  // Whole-build clock: `acc` is time banked while paused, `t0` is when it last started.
  readonly ovRun: boolean;
  readonly ovT0: number;
  readonly ovAcc: number;
  readonly final: number;
};

const stepMs = (mode: Mode, step: number) => PLANS[mode].steps[step].minutes * 60_000;

function freshState(mode: Mode, view: View = "pick"): BuildState {
  return {
    view,
    mode,
    step: 0,
    stepRun: false,
    stepEnd: 0,
    stepRem: stepMs(mode, 0),
    ovRun: false,
    ovT0: 0,
    ovAcc: 0,
    final: 0,
  };
}

function isBuildState(v: unknown): v is BuildState {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return (
    (s.mode === "kit" || s.mode === "graham") &&
    (s.view === "pick" || s.view === "step" || s.view === "done" || s.view === "story") &&
    Number.isInteger(s.step) &&
    (s.step as number) >= 0 &&
    (s.step as number) < PLANS[s.mode as Mode].steps.length &&
    typeof s.stepRem === "number" &&
    typeof s.ovAcc === "number"
  );
}

const stepLeft = (s: BuildState, now: number) => (s.stepRun ? Math.max(0, s.stepEnd - now) : s.stepRem);
const overall = (s: BuildState, now: number) =>
  s.view === "done" ? s.final : s.ovAcc + (s.ovRun ? now - s.ovT0 : 0);

function fmt(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function goTo(s: BuildState, step: number, now: number): BuildState {
  const d = stepMs(s.mode, step);
  return { ...s, view: "step", step, stepRun: s.ovRun, stepEnd: now + d, stepRem: d };
}

function toggleStep(s: BuildState, now: number): BuildState {
  if (s.stepRun) return { ...s, stepRun: false, stepRem: Math.max(0, s.stepEnd - now) };
  if (s.stepRem <= 0) return s;
  return {
    ...s,
    stepRun: true,
    stepEnd: now + s.stepRem,
    ovRun: true,
    ovT0: s.ovRun ? s.ovT0 : now,
  };
}

function finish(s: BuildState, now: number): BuildState {
  const final = overall(s, now);
  return { ...s, view: "done", stepRun: false, stepRem: stepLeft(s, now), ovRun: false, ovAcc: final, final };
}

function speak(text: string) {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  } catch {
    // Text to speech is optional on the glasses; the screen shows the same message.
  }
}

export default function GingerbreadGlasses() {
  const [state, setState] = useState<BuildState>(() => freshState("kit"));
  const [now, setNow] = useState(0);
  const [pickIndex, setPickIndex] = useState(0);
  const [storyIndex, setStoryIndex] = useState(0);
  const loaded = useRef(false);
  const announced = useRef("");

  // Restore saved progress once, after mount, so the server render and first client render match.
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const saved: unknown = raw ? JSON.parse(raw) : null;
        if (isBuildState(saved)) {
          setState(saved);
          setPickIndex(MODES.indexOf(saved.mode));
        }
      } catch {
        // Storage can be unavailable or cleared; start fresh.
      }
      loaded.current = true;
      setNow(Date.now());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Writes can fail on the glasses; progress then lasts only this session.
    }
  }, [state]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const plan = PLANS[state.mode];
  const left = stepLeft(state, now);
  const timeUp = state.view === "step" && left <= 0;

  useEffect(() => {
    if (!timeUp) return;
    const key = `${state.mode}-${state.step}-${state.stepEnd}`;
    if (announced.current === key) return;
    announced.current = key;
    const next = plan.steps[state.step + 1];
    speak(next ? `Time's up. Next: ${next.title}.` : "Time's up. Last step done.");
  }, [timeUp, state.mode, state.step, state.stepEnd, plan]);

  const act = useCallback(
    (key: string) => {
      const t = Date.now();
      setNow(t);
      setState((s) => {
        const steps = PLANS[s.mode].steps;
        if (s.view === "story") {
          if (key === "ArrowLeft" && storyIndex === 0) return { ...s, view: "pick" };
          return s;
        }
        if (s.view === "pick") {
          if (key !== "Enter") return s;
          if (pickIndex === MODES.length) return { ...s, view: "story" };
          // Picking the plan that's already under way goes back to it; the other plan starts fresh.
          if (s.ovAcc > 0 && MODES[pickIndex] === s.mode) return { ...s, view: "step" };
          return freshState(MODES[pickIndex], "step");
        }
        if (s.view === "done") {
          if (key === "Enter") return freshState(s.mode, "pick");
          if (key === "ArrowLeft") return { ...goTo(s, steps.length - 1, t), stepRun: false, ovRun: false, ovAcc: s.final };
          return s;
        }
        if (key === "Enter") return stepLeft(s, t) <= 0 ? (s.step === steps.length - 1 ? finish(s, t) : goTo(s, s.step + 1, t)) : toggleStep(s, t);
        if (key === "ArrowRight") return s.step === steps.length - 1 ? finish(s, t) : goTo(s, s.step + 1, t);
        if (key === "ArrowLeft") {
          if (s.step > 0) return goTo(s, s.step - 1, t);
          const ovAcc = overall(s, t);
          return { ...s, view: "pick", stepRun: false, stepRem: stepLeft(s, t), ovRun: false, ovAcc };
        }
        if (key === "ArrowUp") {
          const d = stepMs(s.mode, s.step);
          return { ...s, stepRun: false, stepEnd: 0, stepRem: d };
        }
        return s;
      });
    },
    [pickIndex, storyIndex],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const navKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"];
      if (!navKeys.includes(e.key)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (state.view === "pick" && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        setPickIndex((i) => (i + (e.key === "ArrowDown" ? 1 : PICK_COUNT - 1)) % PICK_COUNT);
        return;
      }
      if (state.view === "pick" && e.key === "Enter" && pickIndex === MODES.length) setStoryIndex(0);
      if (state.view === "story" && e.key !== "ArrowLeft") {
        if (e.key === "ArrowRight" || e.key === "Enter" || e.key === "ArrowDown") setStoryIndex((i) => Math.min(STORY.length - 1, i + 1));
        else if (e.key === "ArrowUp") setStoryIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (state.view === "story" && e.key === "ArrowLeft" && storyIndex > 0) {
        setStoryIndex((i) => i - 1);
        return;
      }
      act(e.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.view, act, storyIndex, pickIndex]);

  return (
    <div className="min-h-screen w-full bg-black flex flex-col items-center justify-center font-mono text-white">
      <DisplayFrame>
        {state.view === "pick" && (
          <PickView
            selectedIndex={pickIndex}
            onSelect={setPickIndex}
            onStory={() => {
              setPickIndex(MODES.length);
              setStoryIndex(0);
              setState((s) => ({ ...s, view: "story" }));
            }}
            onEnter={(i) => {
              setPickIndex(i);
              setState((s) => (s.ovAcc > 0 && MODES[i] === s.mode ? { ...s, view: "step" } : freshState(MODES[i], "step")));
            }}
            resumeMode={state.ovAcc > 0 ? state.mode : null}
          />
        )}
        {state.view === "step" && (
          <StepView state={state} now={now} left={left} timeUp={timeUp} onKey={act} />
        )}
        {state.view === "story" && <StoryView index={storyIndex} />}
        {state.view === "done" && <DoneView final={state.final} label={plan.label} onAgain={() => act("Enter")} />}
      </DisplayFrame>
    </div>
  );
}

function DisplayFrame({ children }: { readonly children: React.ReactNode }) {
  return (
    <div
      className="relative bg-black border border-white/30 shadow-[0_0_60px_rgba(255,255,255,0.15)] overflow-hidden"
      style={{ width: `min(${FRAME_SIZE}px, 100vw)`, height: `min(${FRAME_SIZE}px, 100vh)`, cursor: "crosshair" }}
    >
      <div className="absolute inset-0 flex flex-col">{children}</div>
    </div>
  );
}

function PanelHeader({ label, right }: { readonly label: string; readonly right?: string }) {
  return (
    <div className="flex items-center gap-3 px-6 pt-6 pb-3">
      <div className="w-2 h-2 bg-white shadow-[0_0_10px_#ffffff]" />
      <span className="text-[16px] tracking-[0.25em] text-white uppercase">{label}</span>
      <div className="flex-1 h-px bg-gradient-to-r from-white/60 to-transparent" />
      {right && <span className="text-[16px] tracking-[0.1em] text-gray-200 tabular-nums">{right}</span>}
    </div>
  );
}

function PanelFooter({ children }: { readonly children: React.ReactNode }) {
  return (
    <div className="mt-auto px-6 py-4 border-t border-white/20">
      <p className="text-[16px] tracking-[0.15em] uppercase text-gray-200">{children}</p>
    </div>
  );
}

function PickView({
  selectedIndex,
  onSelect,
  onEnter,
  onStory,
  resumeMode,
}: {
  readonly selectedIndex: number;
  readonly onSelect: (i: number) => void;
  readonly onEnter: (i: number) => void;
  readonly onStory: () => void;
  readonly resumeMode: Mode | null;
}) {
  return (
    <>
      <PanelHeader label="GINGERBREAD // 30 MIN" />
      <div className="px-6 pt-1 pb-3">
        <h1 className="text-[28px] leading-tight tracking-wide text-white font-bold">GINGERBREAD HOUSE</h1>
        <p className="text-[17px] text-gray-200 mt-1">Pick a 28-min plan, or see our house.</p>
      </div>
      <ul className="flex-1 flex flex-col px-6 gap-3">
        {MODES.map((m, i) => {
          const active = i === selectedIndex;
          return (
            <li key={m}>
              <button
                type="button"
                onMouseEnter={() => onSelect(i)}
                onClick={() => onEnter(i)}
                className={`w-full flex items-center gap-4 px-4 text-left border transition-colors ${
                  active
                    ? "border-white bg-white/10 text-white shadow-[0_0_18px_rgba(255,255,255,0.35)]"
                    : "border-white/20 text-gray-300"
                }`}
                style={{ minHeight: 88 }}
              >
                <span className={`text-[22px] w-6 inline-block ${active ? "text-white" : "text-white/30"}`}>
                  {active ? "▸" : ""}
                </span>
                <span className="text-[22px] tracking-[0.2em]">{PLANS[m].label}</span>
                {resumeMode === m && <span className="ml-auto text-[16px] tracking-[0.15em] text-gray-200">RESUME</span>}
              </button>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onMouseEnter={() => onSelect(MODES.length)}
            onClick={onStory}
            className={`w-full flex items-center gap-4 px-4 text-left border transition-colors ${
              selectedIndex === MODES.length
                ? "border-white bg-white/10 text-white shadow-[0_0_18px_rgba(255,255,255,0.35)]"
                : "border-white/20 text-gray-300"
            }`}
            style={{ minHeight: 88 }}
          >
            <span className={`text-[22px] w-6 inline-block ${selectedIndex === MODES.length ? "text-white" : "text-white/30"}`}>
              {selectedIndex === MODES.length ? "▸" : ""}
            </span>
            <span className="text-[22px] tracking-[0.2em]">OUR HOUSE</span>
          </button>
        </li>
      </ul>
      {resumeMode && (
        <p className="px-6 pb-2 text-[16px] text-gray-200">The other plan starts a new build.</p>
      )}
      <PanelFooter>[↑↓] CHOOSE &nbsp; [⏎] START</PanelFooter>
    </>
  );
}

function StepView({
  state,
  now,
  left,
  timeUp,
  onKey,
}: {
  readonly state: BuildState;
  readonly now: number;
  readonly left: number;
  readonly timeUp: boolean;
  readonly onKey: (key: string) => void;
}) {
  const plan = PLANS[state.mode];
  const step = plan.steps[state.step];
  const total = plan.steps.length;
  const d = step.minutes * 60_000;
  const ov = overall(state, now);
  const over = ov > GOAL_MS;
  const status = timeUp
    ? state.step === total - 1
      ? "TIME'S UP · [⏎] FINISH"
      : "TIME'S UP · [⏎] NEXT STEP"
    : state.stepRun
      ? "RUNNING"
      : left < d
        ? "PAUSED"
        : "[⏎] START TIMER";

  return (
    <>
      <PanelHeader
        label={`STEP ${String(state.step + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`}
        right={over ? `+${fmt(ov - GOAL_MS)}` : `${fmt(ov)} / 30:00`}
      />
      <div className="px-6 flex-1 flex flex-col min-h-0">
        <h2 className="text-[28px] font-bold leading-tight text-white">{step.title}</h2>
        <ul className="mt-2 flex flex-col gap-1">
          {step.lines.map((l) => (
            <li key={l} className="text-[19px] leading-snug text-gray-100">
              {l}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => onKey("Enter")}
          className={`mt-auto mb-3 w-full border text-left px-4 py-2 ${
            timeUp ? "border-yellow-400 text-yellow-300" : "border-white/40 text-white"
          }`}
          style={{ minHeight: 88 }}
        >
          <span className="block text-[64px] leading-none font-bold tabular-nums">{fmt(left)}</span>
          <span className="block text-[16px] tracking-[0.15em] mt-1" aria-live="polite">{status}</span>
        </button>
        <div className="h-1.5 w-full bg-white/20 mb-3">
          <div className="h-full bg-white" style={{ width: `${Math.min(100, (1 - left / d) * 100)}%` }} />
        </div>
      </div>
      <PanelFooter>[←→] STEP &nbsp; [⏎] TIMER &nbsp; [↑] RESET</PanelFooter>
    </>
  );
}

function DoneView({ final, label, onAgain }: { readonly final: number; readonly label: string; readonly onAgain: () => void }) {
  const under = final <= GOAL_MS;
  return (
    <>
      <PanelHeader label={`DONE // ${label}`} />
      <div className="px-6 py-3 flex-1 flex flex-col">
        <h2 className="text-[30px] font-bold leading-tight text-white">
          {under ? "Built in under 30 minutes" : "House built"}
        </h2>
        <p className="text-[72px] leading-none font-bold tabular-nums mt-4 text-white">{fmt(final)}</p>
        <p className="text-[19px] text-gray-100 mt-3">
          {under ? `${fmt(GOAL_MS - final)} to spare.` : `${fmt(final - GOAL_MS)} over the 30 minutes.`}
        </p>
        <p className="text-[18px] text-gray-200 mt-3">Let the icing harden about an hour before you move it.</p>
        <button
          type="button"
          onClick={onAgain}
          className="mt-auto mb-3 w-full border border-white text-white text-[20px] tracking-[0.2em]"
          style={{ minHeight: 88 }}
        >
          BUILD ANOTHER
        </button>
      </div>
      <PanelFooter>[⏎] NEW BUILD &nbsp; [←] LAST STEP</PanelFooter>
    </>
  );
}

function StoryView({ index }: { readonly index: number }) {
  const slide = STORY[index];
  return (
    <>
      <PanelHeader
        label={`OUR HOUSE ${String(index + 1).padStart(2, "0")} / ${String(STORY.length).padStart(2, "0")}`}
      />
      <div className="px-6 pb-3 flex-1 flex flex-col min-h-0">
        {slide.kicker && <p className="text-[16px] tracking-[0.2em] uppercase text-gray-200">{slide.kicker}</p>}
        {slide.title && <h2 className="text-[26px] font-bold leading-tight text-white mt-1">{slide.title}</h2>}
        {slide.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/gingerbread-house/frostwick.jpg"
            alt="Our finished gingerbread house with icing icicles, a snowflake lattice roof and candy trees"
            className="mt-3 flex-1 min-h-0 w-full object-contain"
          />
        ) : (
          <p className="text-[21px] leading-snug text-gray-100 mt-3">{slide.text}</p>
        )}
        <div className="mt-auto pt-3 flex items-center justify-center gap-2">
          {STORY.map((_, i) => (
            <span key={i} className={`h-1.5 ${i === index ? "w-6 bg-white" : "w-2 bg-white/30"}`} />
          ))}
        </div>
      </div>
      <PanelFooter>{index === 0 ? "[→] NEXT  [←] MENU" : "[←→] PAGE"}</PanelFooter>
    </>
  );
}
