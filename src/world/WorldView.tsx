import { memo, useEffect, useRef, useState } from "react";
import type { ReadFrame } from "./scene";

export default memo(function WorldView({ readFrame }: { readFrame: ReadFrame }) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  useEffect(() => {
    let cancelled = false, dispose: (() => void) | undefined;
    const node = host.current;
    if (!node) return;
    import("./scene").then(({ mountWorld }) => {
      if (cancelled) return;
      dispose = mountWorld(node, readFrame);
      setStatus("ready");
    }).catch(() => { if (!cancelled) setStatus("unavailable"); });
    return () => { cancelled = true; dispose?.(); };
  }, [readFrame]);

  return (
    <>
      <div className="world-canvas" ref={host} data-world-status={status} role="img" aria-label="비스듬히 내려다보는 블록 월드. 캐릭터가 얼음길을 따라 직진해요." />
      {status !== "ready" && <p className="world-message" role="status">{status === "loading" ? "월드를 불러오는 중…" : "이 브라우저에서는 3D 월드를 열 수 없어요. 타이머는 계속 쓸 수 있어요."}</p>}
    </>
  );
});
