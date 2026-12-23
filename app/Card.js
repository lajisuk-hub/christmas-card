'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { en, ko } from './fonts';

const SRC = { box: '/music/musicbox.mp3', calm: '/music/calm.mp3' };

export default function Card({ name, msg, music = 'box', look = 'small', preview = false }) {
  const host = useRef(null), foot = useRef(null), api = useRef(null), audio = useRef(null);
  const latest = useRef(name);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState('closed'); // closed → opening → open
  const [sound, setSound] = useState(false);
  const [fail, setFail] = useState(false);
  latest.current = name;

  const open = useCallback(() => {
    if (!api.current) return;
    api.current.open();
    setState((s) => (s === 'closed' ? 'opening' : s));
    const a = audio.current;
    if (a) { a.volume = 0.7; a.play().then(() => setSound(true)).catch(() => setSound(false)); }
  }, []);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const [[{ createCard }, art]] = await Promise.all([
          (look === 'wide' ? import('../lib/sceneWide') : import('../lib/scene')).then(async (m) => [m, await m.loadArt()]),
          document.fonts.load(`60px ${en.style.fontFamily}`, 'Merry Christmas'),
          document.fonts.load(`60px ${ko.style.fontFamily}`, latest.current || '우리 어린이집'),
        ]);
        if (dead) return;
        const c = createCard(host.current, {
          name: latest.current, art, fonts: { en: en.style.fontFamily, ko: ko.style.fontFamily }, onOpened: () => setState('open'),
        });
        c.onTap = () => openRef.current();
        api.current = c;
        setReady(true);
      } catch (e) { console.error(e); if (!dead) setFail(true); }
    })();
    return () => { dead = true; api.current?.dispose(); api.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 이름을 고치면 표지·이름표도 바로 바뀐다
  useEffect(() => {
    if (!ready) return undefined;
    const t = setTimeout(async () => {
      await document.fonts.load(`60px ${ko.style.fontFamily}`, name || '우리 어린이집');
      api.current?.setName(name);
    }, 250);
    return () => clearTimeout(t);
  }, [name, ready]);

  // 아래 인사말 높이만큼 카드 자리를 비워 둔다
  useEffect(() => {
    if (!ready || !foot.current) return undefined;
    const ro = new ResizeObserver(() => api.current?.setBottom({ open: (foot.current?.offsetHeight || 170) + 8 }));
    ro.observe(foot.current);
    return () => ro.disconnect();
  }, [ready]);

  useEffect(() => {
    const vis = () => { if (document.hidden) audio.current?.pause(); else if (sound) audio.current?.play().catch(() => {}); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [sound]);

  const toggle = () => {
    const a = audio.current;
    if (a.paused) { a.play().catch(() => {}); setSound(true); } else { a.pause(); setSound(false); }
  };
  const again = () => { api.current?.close(); audio.current?.pause(); if (audio.current) audio.current.currentTime = 0; setSound(false); setState('closed'); };

  return (
    <div className={`card ${preview ? 'is-preview' : ''} is-${fail ? 'open' : state}`}>
      <div ref={host} className="stage" role="img" aria-label="종이 조각이 하나씩 일어서며 아이들이 탄 회전목마와 기차, 대관람차, 산타가 움직이는 크리스마스 마을 입체카드" />
      {!ready && !fail && <p className="wait">카드를 꺼내고 있어요</p>}
      {fail && <p className="wait">이 기기에서는 입체카드를 보여 드릴 수 없어요. 크롬이나 사파리로 열어 주세요.</p>}
      {ready && state === 'closed' && (
        <button type="button" className="hint" onClick={open}>글자를 눌러 카드를 열어 보세요</button>
      )}
      <div ref={foot} className="foot" aria-hidden={state !== 'open' && !fail}>
        <p className={`msg ${ko.className}`}>{msg}</p>
        <p className={`from ${ko.className}`}>{name || '우리 어린이집'}</p>
      </div>
      {state !== 'closed' && (
        <div className="tools">
          <button type="button" onClick={toggle}>{sound ? '음악 끄기' : '음악 켜기'}</button>
          <button type="button" onClick={again}>다시 열어 보기</button>
        </div>
      )}
      <audio ref={audio} src={SRC[music]} loop preload="auto" />
    </div>
  );
}
