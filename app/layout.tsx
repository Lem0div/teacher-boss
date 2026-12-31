import './globals.css';
import Holiday from '@/components/Holiday';
import { Gowun_Dodum, Jua } from 'next/font/google';

// 제목·숫자·캔버스 글씨: 주아(둥글둥글 카툰체) / 본문: 고운돋움 (둘 다 SIL OFL, 빌드할 때 받아서 같이 배포됨)
const jua = Jua({ weight: '400', subsets: ['latin'], variable: '--font-title', display: 'swap', preload: false });
const gowun = Gowun_Dodum({ weight: '400', subsets: ['latin'], variable: '--font-body', display: 'swap', preload: false });

export const metadata = { title: '선생님 보스전' };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' as const };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${jua.variable} ${gowun.variable}`}>
      <body>
        {children}
        <Holiday />
      </body>
    </html>
  );
}
