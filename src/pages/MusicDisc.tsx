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
function openMusicDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('walk-personal-music', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('tracks');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export default memo(function MusicDisc({ start }: { start: RefObject<(() => void) | null> }) {
  const [order] = useState(() => shuffle());
  const queue = useRef(order.slice(1));
  const [index, setIndex] = useState(order[0]);
  const [playing, setPlaying] = useState(false), [error, setError] = useState(false);
  const [count, setCount] = useState(0), [notice, setNotice] = useState('');
  const [hostedCount, setHostedCount] = useState<number | null>(null);
  const hosted = useRef<Set<string> | null>(null);
  const audio = useRef<HTMLAudioElement>(null), touched = useRef(false), currentIndex = useRef(index);
  const input = useRef<HTMLInputElement>(null), urls = useRef<Record<string,string>>({});
  const track = tracks[index];
  function addLocal(id: string, file: Blob) {
    if (urls.current[id]) URL.revokeObjectURL(urls.current[id]);
    urls.current[id] = URL.createObjectURL(file);
  }
  useEffect(() => {
    let alive = true;
    fetch(`${import.meta.env.BASE_URL}music/available.json`, {cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then((ids:unknown)=> {
      if (!alive || !Array.isArray(ids)) return;
      hosted.current = new Set(ids.filter((id):id is string=>typeof id==='string'));
      setHostedCount(hosted.current.size);
    }).catch(()=>{});
    openMusicDB().then(db => {
      const tx = db.transaction('tracks','readonly');
      for (const t of tracks) {
        const r = tx.objectStore('tracks').get(t.id);
        r.onsuccess = () => { if (alive && r.result instanceof Blob) { addLocal(t.id,r.result); setCount(Object.keys(urls.current).length); } };
      }
      tx.oncomplete = () => db.close();
    }).catch(() => {});
    return () => { alive = false; for (const url of Object.values(urls.current)) URL.revokeObjectURL(url); urls.current = {}; };
  }, []);
  async function importFiles(files: FileList | null) {
    if (!files) return;
    const found: {id:string,file:File}[] = [];
    for (const file of Array.from(files)) {
      const name = file.name.toLowerCase().replace(/[-_]/g,' ');
      const match = tracks.find(t => name.includes(t.title.toLowerCase()));
      if (match) { addLocal(match.id,file); found.push({id:match.id,file}); }
    }
    setCount(Object.keys(urls.current).length);
    setError(false);
    if (!found.length) { setNotice('지정된 4곡의 MP3를 선택해 주세요.'); return; }
    try {
      const db = await openMusicDB();
      await new Promise<void>((resolve,reject) => {
        const tx = db.transaction('tracks','readwrite');
        for (const item of found) tx.objectStore('tracks').put(item.file,item.id);
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
      });
      db.close();
      setNotice('음원 저장 완료 · 재생 버튼을 눌러 주세요.');
    } catch { setNotice('이번 접속에서 재생 가능 · 영구 저장 실패'); }
    if (!audio.current?.paused) audio.current?.pause();
  }
  function play() {
    const player = audio.current;
    if (!player) return;
    let id = tracks[currentIndex.current].id;
    if (hosted.current && !hosted.current.has(id) && !urls.current[id]) {
      const available = tracks.map((t,i)=>({t,i})).filter(({t})=>hosted.current!.has(t.id)||urls.current[t.id]);
      if (!available.length) {setError(true);return;}
      const pick = available[Math.floor(Math.random()*available.length)].i;
      currentIndex.current = pick; setIndex(pick); id = tracks[pick].id;
    }
    const path = urls.current[id] || `${import.meta.env.BASE_URL}music/${id}.mp3`;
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
    if (!queue.current.length) queue.current = shuffle(currentIndex.current);
    const next = queue.current.shift()!;
    currentIndex.current = next;
    setIndex(next);
    setPlaying(false);
    play();
  }
  return <>
    <audio ref={audio} preload="none" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={advance} onError={() => {setPlaying(false);setError(true);}} />
    <button className="disc-player" type="button" data-playing={playing} title={playing ? '음악 일시정지' : '음악 재생'} aria-label={`${playing ? '음악 일시정지' : '음악 재생'}: ${track.title}`} onClick={() => { touched.current = true; if (audio.current?.paused) play(); else audio.current?.pause(); }}>
      <span className="song"><strong>{track.title}</strong><small>{error ? '음원을 추가하거나 다시 재생' : track.artist}</small></span>
      <span className="vinyl" />
    </button>
    <input ref={input} type="file" accept=".mp3,audio/mpeg" multiple hidden onChange={e => {void importFiles(e.currentTarget.files); e.currentTarget.value = '';}} />
    {hostedCount !== 4 && count !== 4 && <div style={{position:'absolute',left:12,top:12,zIndex:3,maxWidth:'46%'}}>
      <button type="button" onClick={() => input.current?.click()} style={{background:'#172016e8',color:'#eef0df',padding:'8px 11px',border:'1px solid #fff7e84a',borderRadius:5,fontSize:12}}>내 음원 추가 ({count}/4)</button>
      {notice && <p role="status" style={{fontSize:12,background:'#172016e8',padding:5}}>{notice}</p>}
    </div>}
  </>;
});
