import Maker from './Maker';
import { loadCard } from '../lib/store';

export const dynamic = 'force-dynamic';

// ?c=카드번호 를 붙이면 그 카드의 이름·인사말이 채워진 채 열린다(새 링크로 만들어지고 원래 카드는 그대로)
export default async function Page({ searchParams }) {
  const start = searchParams?.c ? await loadCard(String(searchParams.c)) : null;
  return <Maker start={start} />;
}
