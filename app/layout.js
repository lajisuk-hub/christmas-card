import './globals.css';
import { body } from './fonts';

export const metadata = {
  metadataBase: new URL('https://haeoragi-christmas-card.vercel.app'),
  title: '크리스마스 오르골 카드 만들기',
  description: '어린이집 이름을 넣어 오르골처럼 움직이는 입체 크리스마스 카드를 보내세요.',
  openGraph: { images: ['/og.jpg'] },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0d2f28' };

export default function Layout({ children }) {
  return <html lang="ko"><body className={body.className}>{children}</body></html>;
}
