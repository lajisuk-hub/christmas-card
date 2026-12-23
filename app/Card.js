'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { en, ko } from './fonts';

const SRC = { box: '/music/musicbox.mp3', calm: '/music/calm.mp3' };

// 글씨체는 늦어도 카드를 막지 않는다
const font = (family, text) => Promise.race([document.fonts?.load(`60px ${family}`, text).catch(() => {}), new Promise((r) => { setTimeout(r, 6000); })]);

// 왜 입체로 못 열었는지 작은 글씨로 남겨 화면 사진만 받아도 알 수 있게 한다
function why(e) {
  let gl = 'GL0';
  try { const c = document.createElement('canvas'); gl = c.getContext('webgl2') ? 'GL2' : c.getContext('webgl') ? 'GL1' : 'GL0'; } catch { /* 없음 */ }
  return `${gl} ${String(e?.message || e || '').slice(0, 70)}`;
}

// 카톡·네이버 같은 앱 안에서 열렸을 때 크롬(아이폰은 사파리)으로 넘기는 주소
function outside() {
  const ua = navigator.userAgent, url = window.location.href, android = /Android/i.test(ua);
  const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|BAND\/|Line\/|DaumApps|; wv\)/i.test(ua);
  const chrome = android && !inApp && /Chrome\//.test(ua) && !/SamsungBrowser|EdgA|OPR\/|Whale/i.test(ua);
  if (/KAKAOTALK/i.test(ua) && !android) return { inApp, label: '사파리에서 열기', href: `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}` };
  if (android && !chrome) return { inApp, label: '크롬에서 열기', href: `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=com.android.chrome')};end` };
  return null;
}

export default function Card({ name, msg, music = 'box', look = 'small', preview = false }) {
  const host = useRef(null), foot = useRef(null), api = useRef(null), audio = useRef(null);
  const latest = useRef(name);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState('closed'); // closed → opening → open
  const [sound, setSound] = useState(false);
  const [fail, setFail] = useState(false);
  const [pct, setPct] = useState(0);
  const [tries, setTries] = useState(0); // 0 보통 → 1 가볍게 다시
  const [out, setOut] = useState(null);
  latest.current = name;
  useEffect(() => { setOut(outside()); }, []);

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
    const light = tries > 0 || (navigator.deviceMemory || 8) <= 4;
    // 안 되면 한 번은 가볍게 다시 해 보고, 그래도 안 되면 그림 카드로 보여 준다
    const giveUp = (e) => {
      if (dead) return;
      dead = true; console.warn('card', e);
      api.current?.dispose(); api.current = null;
      setReady(false); setState('closed'); setSound(false); audio.current?.pause();
      if (tries === 0) { setPct(0); setTries(1); } else setFail(why(e));
    };
    (async () => {
      try {
        const [[{ createCard }, art]] = await Promise.all([
          (look === 'wide' ? import('../lib/sceneWide') : import('../lib/scene')).then(async (m) => [m, await m.loadArt({ light, onProgress: (p) => { if (!dead) setPct(p); } })]),
          font(en.style.fontFamily, 'Merry Christmas'),
          font(ko.style.fontFamily, latest.current || '우리 어린이집'),
        ]);
        if (dead) return;
        const c = createCard(host.current, {
          name: latest.current, art, fonts: { en: en.style.fontFamily, ko: ko.style.fontFamily }, onOpened: () => setState('open'), onLost: () => giveUp('그림판이 꺼짐'), light,
        });
        c.onTap = () => openRef.current();
        api.current = c;
        setReady(true);
      } catch (e) { giveUp(e); }
    })();
    return () => { dead = true; api.current?.dispose(); api.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries]);

  // 이름을 고치면 표지·이름표도 바로 바뀐다
  useEffect(() => {
    if (!ready) return undefined;
    const t = setTimeout(async () => {
      await font(ko.style.fontFamily, name || '우리 어린이집');
      api.current?.setName(name);
    }, 250);
    return () => clearTimeout(t);
  }, [name, ready]);

  // 인사말이 길면 화면의 42%를 넘지 않게 글씨를 줄이고, 그 높이만큼 카드 자리를 비워 둔다
  useEffect(() => {
    const f = foot.current, box = f?.parentElement, m = f?.firstElementChild;
    if (!f) return undefined;
    const fit = () => {
      const max = box.clientHeight * 0.42 - 8;
      m.style.fontSize = '';
      let px = parseFloat(getComputedStyle(m).fontSize);
      while (f.scrollHeight > max && px > 15) { px = Math.max(15, px - 1); m.style.fontSize = `${px}px`; }
      f.classList.toggle('is-long', f.scrollHeight > f.clientHeight + 1); // 그래도 넘치면 밀어서 읽는다
      box.style.setProperty('--foot', `${f.offsetHeight}px`);
      api.current?.setBottom({ open: (f.offsetHeight || 170) + 8 });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(f); ro.observe(box); fit();
    return () => ro.disconnect();
  }, [ready, fail, msg, name]);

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
      {!ready && !fail && <p className="wait">카드를 꺼내고 있어요{pct > 0 ? ` ${pct}%` : ''}</p>}
      {fail && <img className="still" src={`/still-${look === 'wide' ? 'wide' : 'small'}.jpg`} alt="크리스마스 마을 카드" />}
      {fail && <small className="why">{fail}</small>}
      {out && !preview && (fail || (out.inApp && state === 'closed')) && <a className="outside" href={out.href}>{out.label}</a>}
      {ready && state === 'closed' && (
        <button type="button" className="hint" onClick={open}>글자를 눌러 카드를 열어 보세요</button>
      )}
      <div ref={foot} className="foot" aria-hidden={state !== 'open' && !fail}>
        <p className={`msg ${ko.className}`}>{msg}</p>
        <p className={`from ${ko.className}`}>{name || '우리 어린이집'}</p>
      </div>
      {(state !== 'closed' || fail) && (
        <div className="tools">
          <button type="button" onClick={toggle}>{sound ? '음악 끄기' : '음악 켜기'}</button>
          {!fail && <button type="button" onClick={again}>다시 열어 보기</button>}
        </div>
      )}
      <audio ref={audio} src={SRC[music]} loop preload={ready || fail ? 'auto' : 'none'} />
    </div>
  );
}
