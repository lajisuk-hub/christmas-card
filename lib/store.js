// 카드 내용(어린이집 이름·인사말·음악)을 보관함에 저장하고 6자리 번호로 꺼낸다.
// 내 컴퓨터에서 시험할 때는 진짜 보관함을 건드리지 않고 메모리에만 둔다.
import { put, head } from '@vercel/blob';
import { MSG_MAX } from './limits';

export const DEFAULT_MSG = '크리스마스\n아이들과 즐거운 하루 보내세요!';
const real = Boolean(process.env.BLOB_READ_WRITE_TOKEN) && process.env.NODE_ENV === 'production';
const mem = (globalThis.__cards ||= new Map());
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
let origin = '';

export function clean(b) {
  return {
    name: String(b?.name || '').replace(/\s+/g, ' ').trim().slice(0, 24),
    msg: String(b?.msg || '').replace(/\r/g, '').trim().slice(0, MSG_MAX) || DEFAULT_MSG,
    look: b?.look === 'wide' ? 'wide' : 'small', // 표시가 없는 예전 카드는 처음 만든 오르골 카드로 열린다
    music: b?.music === 'calm' ? 'calm' : 'box',
  };
}

function makeCode() {
  const a = crypto.getRandomValues(new Uint8Array(6));
  return [...a].map((n) => ALPHABET[n % ALPHABET.length]).join('');
}

export async function saveCard(card) {
  if (!real) {
    if (process.env.NODE_ENV === 'production') throw new Error('보관함이 연결되지 않았어요');
    const c = makeCode(); mem.set(c, card); return c;
  }
  for (let i = 0; i < 4; i += 1) {
    const code = makeCode();
    try {
      // 이미 있는 번호면 실패하므로 남의 카드를 덮어쓰지 않는다
      const r = await put(`cards/${code}.json`, JSON.stringify(card), { access: 'public', addRandomSuffix: false, contentType: 'application/json' });
      origin = new URL(r.url).origin;
      return code;
    } catch (e) { if (i === 3) throw e; }
  }
  return null;
}

export async function loadCard(code) {
  if (!/^[a-z0-9]{6}$/.test(code)) return null;
  if (!real) return mem.get(code) || null;
  const path = `cards/${code}.json`;
  const read = async () => {
    const r = await fetch(`${origin}/${path}`, { cache: 'no-store' });
    return r.ok ? clean(await r.json()) : null;
  };
  if (origin) { const c = await read(); if (c) return c; }
  try { origin = new URL((await head(path)).url).origin; } catch { return null; }
  return read();
}
