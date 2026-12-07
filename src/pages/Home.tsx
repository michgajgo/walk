import { memo, useRef, type RefObject } from "react";
import { X } from "lucide-react";
import MusicDisc from './MusicDisc';
import { durationText, useStudyRun, type Session } from "../lib/studyRun";
import WorldView from "../world/WorldView";
import "./home.css";

const glyphs: Record<string, string[]> = {
  "0": ["01110", "11011", "11011", "11011", "11011", "11011", "01110"],
  "1": ["01100", "11100", "01100", "01100", "01100", "01100", "11110"],
  "2": ["01110", "11011", "00011", "00110", "01100", "11000", "11111"],
  "3": ["11110", "00011", "00011", "01110", "00011", "00011", "11110"],
  "4": ["11011", "11011", "11011", "11111", "00011", "00011", "00011"],
  "5": ["11111", "11000", "11000", "11110", "00011", "00011", "11110"],
  "6": ["01110", "11000", "11000", "11110", "11011", "11011", "01110"],
  "7": ["11111", "00011", "00110", "00110", "01100", "01100", "01100"],
  "8": ["01110", "11011", "11011", "01110", "11011", "11011", "01110"],
  "9": ["01110", "11011", "11011", "01111", "00011", "00011", "01110"],
  ":": ["00", "11", "11", "00", "11", "11", "00"],
};

const PixelTime = memo(function PixelTime({ value }: { value: string }) {
  let x = 0;
  const path: string[] = [];
  for (const char of value) {
    const glyph = glyphs[char];
    glyph.forEach((row, y) => [...row].forEach((pixel, p) => { if (pixel === "1") path.push(`M${x + p} ${y}h1v1h-1z`); }));
    x += glyph[0].length + 1;
  }
  return <svg className="pixel-time" aria-hidden="true" viewBox={`0 0 ${x - 1} 7`} width={x - 1} height="7" shapeRendering="crispEdges"><path d={path.join("")} fill="currentColor" /></svg>;
});

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" });

const StudyHistory = memo(function StudyHistory({ dialog, sessions }: { dialog: RefObject<HTMLDialogElement | null>; sessions: Session[] }) {
  return (
    <dialog className="study-history" ref={dialog} aria-labelledby="history-heading" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="history-inner">
        <header><h2 id="history-heading">공부 기록</h2><button type="button" aria-label="기록 닫기" onClick={() => dialog.current?.close()}><X size={19} aria-hidden="true" /></button></header>
        {sessions.length ? <ul>{sessions.map(({ startedAt, duration: length }, index) => <li key={`${startedAt}-${index}`}><time dateTime={new Date(startedAt).toISOString()}>{dateFormat.format(startedAt)}</time><strong>{durationText(length)}</strong></li>)}</ul> : <p className="history-empty">아직 기록이 없어요. 직진을 마치면 공부한 시간이 여기에 남아요.</p>}
        <p className="history-note">기록은 지금 사용하는 브라우저에만 저장돼요.</p>
      </div>
    </dialog>
  );
});

export default function Home() {
  const { running, duration, sessions, storageError, toggle, readFrame } = useStudyRun();
  const startMusic = useRef<(() => void) | null>(null);
  const history = useRef<HTMLDialogElement>(null);
  const time = durationText(duration);
  return (
    <main className="forward-app">
      <a className="forward-skip" href="#study-controls">타이머로 건너뛰기</a>
      <div>
        <h1 className="sr-only">그저 직진</h1>
        <section className="world-stage" aria-label="블록 월드">
          <WorldView readFrame={readFrame} />
        </section>

        <MusicDisc start={startMusic} />
        <section className="floating-controls" aria-label="공부 타이머" id="study-controls" tabIndex={-1}>
          <button className="floating-clock" type="button" aria-label={`공부 시간 ${time}, 공부 기록 열기`} aria-haspopup="dialog" title="공부 기록 열기" onClick={() => history.current?.showModal()}><span role="timer"><span className="sr-only">{time}</span><PixelTime value={time} /></span></button>
          <div className="study-action">
            <button className="walk-toggle" data-running={running} type="button" onClick={() => { if (!running) startMusic.current?.(); toggle(); }}>
              <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" shapeRendering="crispEdges">
                <path d={running ? "M3 3h10v10H3z" : "M4 2h2v2h3v2h3v2h2v1h-2v2H9v2H6v2H4z"} />
              </svg>
              {running ? "직진 멈추기" : "직진하기"}
            </button>
          </div>
        </section>
        {storageError && <p className="storage-error" role="alert">공부 기록을 저장하지 못했어요. 브라우저의 사이트 데이터 저장 설정을 확인해 주세요.</p>}
        <StudyHistory dialog={history} sessions={sessions} />
      </div>
    </main>
  );
}
