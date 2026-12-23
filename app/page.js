'use client';
import { useState } from 'react';
import Card from './Card';
import { ko } from './fonts';

const MSG = '크리스마스\n아이들과 즐거운 하루 보내세요!';

export default function Home() {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState(MSG);
  const [look, setLook] = useState('wide');
  const [music, setMusic] = useState('box');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState('');
  const change = (fn) => (e) => { fn(e.target.value); setLink(''); setErr(''); setCopied(''); };

  async function make() {
    if (!name.trim()) { setErr('어린이집 이름을 먼저 적어 주세요.'); return; }
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, msg, music, look }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setLink(`${window.location.origin}/c/${d.code}`);
    } catch (e) { setErr(e.message || '카드를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
    setBusy(false);
  }
  async function copy(withText) {
    const text = withText ? `${name.trim()}에서 크리스마스 카드를 보내 드려요.\n글자를 누르면 크리스마스 마을이 펼쳐집니다.\n${link}` : link;
    try { await navigator.clipboard.writeText(text); setCopied(withText ? '안내 글과 링크를 복사했어요. 카톡에 붙여 넣으세요.' : '링크를 복사했어요. 카톡에 붙여 넣으세요.'); }
    catch { setCopied('복사가 막혔어요. 위 주소를 길게 눌러 복사해 주세요.'); }
  }

  return (
    <main className="maker">
      <section className="form">
        <h1 className={ko.className}>크리스마스 입체카드</h1>
        <p className="lead">어린이집 이름을 적으면 카드에 바로 들어가요. 링크를 만들어 부모님께 보내세요.</p>
        <fieldset className="looks">
          <legend>카드 고르기</legend>
          {[['wide', '넓은 마을 카드', '스케이트장, 시장, 썰매 언덕'], ['small', '오르골 카드', '회전목마와 기차']].map(([v, t, d]) => (
            <label key={v} className={look === v ? 'on' : ''}>
              <input type="radio" name="lk" value={v} checked={look === v} onChange={change(setLook)} />
              <img src={`/look-${v}.jpg`} alt="" width="180" height="120" />
              <b>{t}</b><span>{d}</span>
            </label>
          ))}
        </fieldset>
        <label htmlFor="n">어린이집 이름</label>
        <input id="n" value={name} maxLength={24} placeholder="예: 해오라기어린이집" onChange={change(setName)} />
        <label htmlFor="m">카드 밑에 들어갈 인사말</label>
        <textarea id="m" rows={3} maxLength={120} value={msg} onChange={change(setMsg)} />
        <fieldset>
          <legend>음악</legend>
          <label><input type="radio" name="mu" value="box" checked={music === 'box'} onChange={change(setMusic)} /> 오르골 소리</label>
          <label><input type="radio" name="mu" value="calm" checked={music === 'calm'} onChange={change(setMusic)} /> 잔잔한 징글벨 연주</label>
        </fieldset>
        {!link && <button type="button" className="main" disabled={busy} onClick={make}>{busy ? '만들고 있어요' : '카드 링크 만들기'}</button>}
        {err && <p className="err" role="alert">{err}</p>}
        {link && (
          <div className="done">
            <p className={ko.className}>카드가 완성됐어요</p>
            <a href={link} target="_blank" rel="noreferrer">{link.replace(/^https?:\/\//, '')}</a>
            <button type="button" className="main" onClick={() => copy(true)}>안내 글과 함께 복사</button>
            <button type="button" className="sub" onClick={() => copy(false)}>링크만 복사</button>
            {copied && <p role="status">{copied}</p>}
          </div>
        )}
        <p className="credit">잔잔한 연주: Jingle Bells (Calm), Kevin MacLeod (incompetech.com), CC BY 3.0</p>
      </section>
      <section className="view" aria-label="미리 보기"><Card key={look} look={look} name={name.trim()} msg={msg.trim() || MSG} music={music} preview /></section>
    </main>
  );
}
