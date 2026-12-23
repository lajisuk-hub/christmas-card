import Maker from '../Maker';
import { loadCard } from '../../lib/store';

export const dynamic = 'force-dynamic';
const title = '크리스마스 큰 마을 카드 만들기', description = '어린이집 이름과 인사말을 적어 보내세요. 스케이트장, 시장, 썰매 언덕이 있는 큰 마을이 펼쳐져요.';
export const metadata = { title, description, openGraph: { title, description, images: [{ url: '/og3.jpg', width: 1200, height: 630 }] } };

// ?c=카드번호 를 붙이면 그 카드의 이름·인사말이 채워진 채 열린다(새 링크로 만들어지고 원래 카드는 그대로)
export default async function Page({ searchParams }) {
  const start = searchParams?.c ? await loadCard(String(searchParams.c)) : null;
  return <Maker only="wide" start={start} />;
}
