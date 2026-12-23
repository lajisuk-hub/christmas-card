import { cache } from 'react';
import Card from '../../Card';
import { loadCard } from '../../../lib/store';

export const dynamic = 'force-dynamic';
const get = cache(loadCard);

export async function generateMetadata({ params }) {
  const c = await get(params.code);
  if (!c) return { title: '크리스마스 카드' };
  const title = `${c.name}에서 크리스마스 카드가 도착했어요`;
  const description = c.look === 'wide' ? '글자를 누르면 크리스마스 마을이 펼쳐져요.' : '글자를 누르면 오르골이 펼쳐져요.';
  return { title, description, robots: { index: false }, openGraph: { title, description, images: [{ url: c.look === 'wide' ? '/og3.jpg' : '/og2.jpg', width: 1200, height: 630 }] } };
}

export default async function Page({ params }) {
  const c = await get(params.code);
  if (!c) return <main className="missing"><h1>카드를 찾지 못했어요</h1><p>받으신 링크가 끝까지 들어갔는지 확인해 주세요.</p></main>;
  return <main className="full"><Card name={c.name} msg={c.msg} music={c.music} look={c.look} /></main>;
}
