// teacher-images/ 폴더의 선생님 그림을 보내준다.
//   /teacher-art        → { "국어.png": 수정시각, ... }
//   /teacher-art?f=이름 → 그 이미지
import { promises as fs } from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const DIR = path.join(process.cwd(), 'teacher-images');
const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const typeOf = (f: string) => TYPES[path.extname(f).toLowerCase()];

export async function GET(req: Request) {
  const files = (await fs.readdir(DIR).catch(() => [] as string[])).filter(typeOf);
  const want = new URL(req.url).searchParams.get('f');
  if (want === null) {
    const list: Record<string, number> = {};
    // 맥은 한글 파일 이름을 자음/모음으로 쪼개서 저장하기도 해서 NFC로 맞춘다
    for (const f of files) list[f.normalize('NFC')] = Math.round((await fs.stat(path.join(DIR, f))).mtimeMs);
    return Response.json(list, { headers: { 'Cache-Control': 'no-store' } });
  }
  // 폴더 목록에 실제로 있는 이름만 보낸다
  const file = files.find((f) => f.normalize('NFC') === want.normalize('NFC'));
  if (!file) return new Response('not found', { status: 404 });
  const body = await fs.readFile(path.join(DIR, file));
  return new Response(new Uint8Array(body), { headers: { 'Content-Type': typeOf(file), 'Cache-Control': 'public, max-age=86400' } });
}
