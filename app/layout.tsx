import './globals.css';
import { Jua } from 'next/font/google';

// 둥글고 귀여운 한글 게임 폰트. 캔버스에서도 같은 폰트를 쓴다 (--font-game)
const jua = Jua({ weight: '400', subsets: ['latin'], variable: '--font-game', display: 'swap', preload: false });

export const metadata = { title: '선생님 보스전' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={jua.variable}>
      <body>{children}</body>
    </html>
  );
}
