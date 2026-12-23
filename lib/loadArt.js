// 종이 그림을 받아 온다. 인터넷이 끊겨도 다시 받고, 끝내 못 받은 조각은 비워 둔 채 카드를 연다.
import * as THREE from 'three';

const zz = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function getImage(url) {
  for (let i = 0; i < 3; i += 1) {
    try {
      return await new Promise((ok, no) => {
        const im = new Image(), t = setTimeout(() => no(new Error('timeout')), 45000);
        im.onload = () => { clearTimeout(t); ok(im); };
        im.onerror = () => { clearTimeout(t); no(new Error('load')); };
        im.src = i ? `${url}?r=${i}` : url;
      });
    } catch { await zz(600 * (i + 1)); }
  }
  return null;
}

function draw(im, max) {
  const c = document.createElement('canvas'), s = Math.min(1, max / Math.max(im.width, im.height));
  c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s));
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c;
}

// light: 메모리가 적은 휴대폰용(큰 그림을 줄여서 쓴다)
export async function loadSprites(keys, { light = false, onProgress } = {}) {
  let done = 0, missed = 0;
  const list = await Promise.all(keys.map(async (k) => {
    let im = await getImage(`/art/${k}.webp`);
    if (!im) { missed += 1; im = document.createElement('canvas'); im.width = im.height = 8; }
    const t = new THREE.Texture(light && Math.max(im.width, im.height) > 900 ? draw(im, 900) : im);
    t.needsUpdate = true;
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = light ? 2 : 8;
    // 투명한 정도만 따로 뽑아 종이 단면에 쓴다
    const c = draw(im, 256), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i + 3]; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    t.userData.alpha = new THREE.CanvasTexture(c);
    done += 1; onProgress?.(Math.round((done / keys.length) * 100));
    return [k, t];
  }));
  if (missed > keys.length / 3) throw new Error('그림을 받지 못했어요');
  return Object.fromEntries(list);
}
