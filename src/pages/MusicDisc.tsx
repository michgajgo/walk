import { memo, useEffect, useRef, useState, type RefObject } from 'react';

const tracks = [
  { id: 'shuniji', title: 'Shuniji', artist: 'C418' },
  { id: 'axolotl', title: 'Axolotl', artist: 'C418' },
  { id: 'dragon-fish', title: 'Dragon Fish', artist: 'C418' },
  { id: 'in-this-shirt', title: 'In This Shirt', artist: 'The Irrepressibles · instrumental slowed' },
];
function shuffle(last = -1) {
  const order = tracks.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  if (order[0] === last) [order[0], order[1]] = [order[1], order[0]];
  return order;
}
export default memo(function MusicDisc({ start }: { start: RefObject<(() => void) | null> }) {
  const [order] = useState(() => shuffle());
  const queue = useRef(order.slice(1));
  const [index, setIndex] = useState(order[0]);
  const [playing, setPlaying] = useState(false), [error, setError] = useState(false);
  const audio = useRef<HTMLAudioElement>(null), touched = useRef(false), currentIndex = useRef(index);
  const track = tracks[index];
  function play() {
    const player = audio.current;
    if (!player) return;
    const path = `${import.meta.env.BASE_URL}music/${tracks[currentIndex.current].id}.mp3`;
    if (player.getAttribute('src') !== path) player.src = path;
    player.volume = .54;
    setError(false);
    player.play().catch((err: Error) => { if (err.name !== 'AbortError') setError(true); });
  }
  useEffect(() => {
    start.current = () => { if (!touched.current) { touched.current = true; play(); } };
    return () => { start.current = null; };
  }, [start]);
  function advance() {
    if (!queue.current.length) queue.current = shuffle(index);
    const next = queue.current.shift()!;
    currentIndex.current = next;
    setIndex(next);
    setPlaying(false);
    play();
  }
  return <>
    <audio ref={audio} preload="none" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={advance} onError={() => {setPlaying(false);setError(true);}} />
    <button className="disc-player" type="button" data-playing={playing} title={playing ? '음악 일시정지' : '음악 재생'} aria-label={`${playing ? '음악 일시정지' : '음악 재생'}: ${track.title}`} onClick={() => { touched.current = true; if (audio.current?.paused) play(); else audio.current?.pause(); }}>
      <span className="song"><strong>{track.title}</strong><small>{error ? '눌러서 다시 재생' : track.artist}</small></span>
      <span className="vinyl"><img width="32" height="32" src={`${import.meta.env.BASE_URL}music/${track.id}.jpg`} alt="" /></span>
    </button>
  </>;
});
