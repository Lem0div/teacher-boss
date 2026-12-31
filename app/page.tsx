'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import SoundControl from '@/components/SoundControl';
import { SKILL_SFX, muffle, setMusic, sfx } from '@/lib/sound';
import type { CSSProperties, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import { createSocket } from '@/lib/socket';
import Roll, { type Perk } from '@/shared/roll';
import { BASIC_ICON, slotIcon, INK, tinted, txt, devTag, dashPips } from '@/lib/art';
import Touch, { isTouch } from '@/components/Touch';
import { createHomeWorld, type HomeState } from '@/lib/homeWorld';
import { PREVIEW_RISE, drawBoard, drawFire, drawFireworks, drawLanterns, drawMeadow, drawPhotos, drawStand, far, festival, fireAt, fy, gy } from '@/lib/meadow';
import { HOME_CD, createHomeFx, drawHomeSlot, homeIcon, specOf, type SkillKey } from '@/lib/homeFx';
import { bindKeys, bindText, drawLook, keyChar, type Bind } from '@/lib/looks';
import CodePane, { type CodeOut } from '@/components/CodePane';
import Movement from '@/shared/movement';
import Room from '@/shared/room';
import { BossSprite, DoodleBg, Icon, PlayerSprite } from '@/components/Art';
import { DIFF_COLOR, sec, type Config, type Diff, type Job, type LeaderRow, type Meta, type Teacher } from '@/lib/types';

// ep 부터는 교실 놀이(home.js): 자리를 옮긴 횟수, 체력, 다시 나올 때까지(ms), 무적, 탈락, 점수
type LobbyPlayer = { id: string; name: string; dev?: boolean; x: number; y: number; color: string; job: string; ep?: number; hp?: number; dead?: number; inv?: number; out?: boolean; pts?: number; size?: number; look?: string; spd?: number; ctl?: number; drv?: [string, string | number, string]; binds?: Bind[]; jobs?: number };
// 빌더의 R 메뉴
type HomeMenu = '' | 'main' | 'game' | 'boss' | 'prank';
const MENU_TITLE: Record<string, string> = { main: '고원 메뉴', game: '미니게임', boss: '보스 소환', prank: '장난' };
const HOME_MENU: [string, string, string][] = [
  ['game', '미니게임', '다 같이 하는 놀이'],
  ['boss', '보스 소환', '선생님 부르기'],
  ['pvp', 'PVP 상태', '서로 싸우기, 계속 부활'],
  ['ball', '축구', '공을 차서 골대에'],
  ['prank', '장난', '불 끄기, 빙판, 폭죽'],
  ['delete', '딜리트', '켜진 것 전부 지우기'],
  ['code', '코드', '소환, 조종, 스킬 만들기'],
];
const HOME_GAMES: [string, string, string][] = [
  ['dodge', '분필 피하기', '끝까지 남으면 승리'],
  ['stars', '별 모으기', '30초 동안 제일 많이'],
  ['paint', '땅따먹기', '걸어간 칸이 내 색이 된다'],
  ['light', '무궁화 꽃', '"멈춰!" 에 움직이면 처음으로'],
  ['tag', '술래잡기', '2명부터, 끝날 때 술래면 패배'],
  ['bomb', '폭탄 돌리기', '2명부터, 터지기 전에 넘겨라'],
  ['chairs', '의자 뺏기', '2명부터, 음악이 멈추면 앉기'],
];
// 켜고 끌 수 있는 것들. 같이 켜도 된다
const HOME_PRANKS: [string, string, string][] = [
  ['dark', '불 끄기', '손전등만 켜진 고원'],
  ['ice', '빙판 바닥', '미끄러져서 바로 못 멈춘다'],
  ['size', '크기 뽑기', '누구는 거인, 누구는 꼬마'],
  ['party', '폭죽 파티', '7초 동안 펑펑'],
  ['sunrise', '해돋이 보기', '30초 동안 해가 뜬다'],
  ['newyear', '신년 행사 보기', '카운트다운과 불꽃놀이'],
];
type PartyInfo = {
  id: string;
  teacherName: string;
  teacherId: string;
  color: string;
  diff: string;
  diffName: string;
  count: number;
  max: number;
  status: string;
};

// 화면 크기. 걸어 다니는 교실은 더 넓고(Room.W x Room.H) Z 배로 줄여 그린다
const W = 800;
const H = 600;
const { Z } = Room;
// 교실 오른쪽 벽의 PVP서버 문. 걸어서 닿으면 들어간다
const DOOR = { x: Room.DOOR.x * Room.Z, y: 350, w: 84, h: 128 }; // 고원 크기로
const HOME_DASH = 1000; // 홈 대시 한 칸이 다시 차는 시간(ms)
const cssVar = (c: string) => ({ '--c': c }) as CSSProperties;
const LOGO_COLORS = ['#ff6b9a', '#ffd84d', '#4c9bff', '#3dbf6e', '#9b6bff', '#ff9f1c'];

function Pips({ n, max, color }: { n: number; max: number; color: string }) {
  return (
    <span className="pips" style={cssVar(color)}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < n ? 'on' : ''} />
      ))}
    </span>
  );
}

// ---------- 직업 상세 ----------
const PERK_TIP: Record<Perk, string> = { dmg: '만랩이면 1,024배', move: '만랩이면 2.2배', dash: '속도만큼 빨리 참, 만랩은 무제한', hp: '뽑은 배수 그대로, 만랩은 1,048,576배' };
function JobDetail({ j, perk, onPerk }: { j: Job; perk: Perk; onPerk: (p: Perk) => void }) {
  const spd = Math.max(1, Math.min(5, Math.round((j.move - 0.8) / 0.07)));
  return (
    <div className="job-detail" key={j.id} style={cssVar(j.color)}>
      <div className="portrait">
        <PlayerSprite job={j.id} color={j.color} scale={2.1} run />
        <span className="name">{j.name}</span>
        <span className="tag" style={cssVar(j.color)}>
          {j.role}
        </span>
      </div>
      <div>
        <div className="stat">
          체력 <Pips n={j.hp - 4} max={7} color="#ff6b81" />
        </div>
        <div className="stat">
          속도 <Pips n={spd} max={5} color="#4c9bff" />
        </div>
        <div className="stat">
          난이도 <Pips n={j.level} max={3} color="#ffd84d" />
        </div>
        <div className="stat">
          사거리 <b>{j.basic.off ? '해골이 쫓아감' : j.basic.range ? '중거리' : '화면 끝까지'}</b>
        </div>
        <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.4 }}>{j.desc}</p>
        {j.q.stat === 'perk' && (
          <div className="perks">
            <small>Q로 키울 능력: {PERK_TIP[perk]}</small>
            {Roll.PERKS.map((k) => (
              <button key={k} className={perk === k ? 'on' : ''} onClick={() => onPerk(k)}>
                {k === 'dash' ? '대시 수' : Roll.PERK_NAME[k]}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="skills">
        <div className="skill-row">
          <span className="ic">
            <Icon name={BASIC_ICON[j.id] || 'star'} />
          </span>
          <span className="t">
            {j.basic.name} {!j.basic.off && <small>· 자동 연사</small>}
          </span>
        </div>
        {(['q', 'e'] as const).map((k) => (
          <div className="skill-row" key={k}>
            <span className="ic">
              <Icon name={slotIcon(j.id, j[k])} />
              <span className="key sm">{k.toUpperCase()}</span>
            </span>
            <span className="t">
              {j[k].name} <small>· {j[k].stat ? `${k === 'q' ? Roll.PERK_NAME[perk] : '속도'}` : `쿨 ${sec(j[k].cd)}`}</small>
            </span>
          </div>
        ))}
        <div className="skill-row ult">
          <span className="ic">
            <Icon name={j.ult.type} />
            <span className="key sm">R</span>
          </span>
          <span className="t">
            {j.ult.name}
            <br />
            <small>{j.ult.desc}</small>
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------- 튜토리얼 ----------
function Tutorial({ onClose, jobs, diffs, config }: { onClose: () => void; jobs: Job[]; diffs: Diff[]; config: Config | null }) {
  const [step, setStep] = useState(0);
  const [pressed, setPressed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const dn = (e: KeyboardEvent) => setPressed((p) => ({ ...p, [e.code]: true }));
    const up = (e: KeyboardEvent) => setPressed((p) => ({ ...p, [e.code]: false }));
    const blur = () => setPressed({});
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const k = (code: string, label: string, w?: number) => (
    <span className={`key${pressed[code] ? ' on' : ''}`} style={w ? { minWidth: w } : undefined}>
      {label}
    </span>
  );
  const maxP = config?.MAX_PLAYERS ?? 6;

  const pages: { title: string; content: ReactNode }[] = [
    {
      title: '게임 목표',
      content: (
        <>
          <p>
            선생님(보스)을 <b>최대 {maxP}명</b>이 파티로 잡는 보스 레이드야.
          </p>
          <p>
            ① <b>캐릭터</b> 고르기 → ② <b>선생님</b>과 <b>시험(난이도)</b> 고르기 → ③ <b>파티 만들기</b>
            <br />
            친구는 <b>열린 파티</b>에서 참가하거나 초대 링크로 들어와. 파티장이 <b>전투 시작</b>!
          </p>
          <p className="muted">선생님은 이리저리 마음대로 돌아다니고, 체력이 줄면 페이즈가 바뀌면서 더 세져.</p>
        </>
      ),
    },
    {
      title: '조작',
      content: (
        <>
          <p className="muted">직접 눌러봐. 누르는 키가 노랗게 눌려.</p>
          <div style={{ textAlign: 'center', margin: '8px 0' }}>
            <div>{k('KeyW', 'W')}</div>
            <div>
              {k('KeyA', 'A')}
              {k('KeyS', 'S')}
              {k('KeyD', 'D')}
            </div>
            <div style={{ marginTop: 6 }}>
              {k('Space', 'SPACE', 150)} {k('KeyQ', 'Q')} {k('KeyE', 'E')} {k('KeyR', 'R')}
            </div>
          </div>
          <p>
            <b>WASD</b> 이동 · <b>마우스</b> 조준 (기본 공격은 자동 연사)
            <br />
            <b>SPACE</b> 대시: 짧게 휙 튀어나가고 그 뒤로도 잠깐 무적. 탄이나 레이저는 뚫고 지나가지만 <b>바닥 범위 공격은 못 피해</b>, 밖으로 나가야 해. <b>3번까지 모아서</b> 이어 쓸 수 있고, {config ? sec(config.DASH_CD) : '2초'}마다 한 칸씩 차
            <br />
            <b>Q / E</b> 스킬 · <b>R</b> 궁극기 (선생님을 때리면 게이지가 참)
          </p>
          <p className="muted">맞는 판정은 캐릭터 가운데 작은 점뿐이야. 체력은 저절로 안 차니까, 맵에 가끔 나오는 <b>회복 물약</b>을 먹어!</p>
        </>
      ),
    },
    {
      title: `캐릭터 ${jobs.length || 6}종`,
      content: (
        <>
          {jobs.map((j) => (
            <div key={j.id} className="row" style={{ marginBottom: 8, alignItems: 'center', gap: 12 }}>
              <PlayerSprite job={j.id} color={j.color} scale={1.1} />
              <div style={{ flex: 1, fontSize: 13 }}>
                <b style={{ fontSize: 16 }}>{j.name}</b>{' '}
                <span className="tag" style={cssVar(j.color)}>
                  {j.role}
                </span>
                <div>
                  Q {j.q.name} · E {j.e.name} · <b>R {j.ult.name}</b>
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {j.ult.desc}
                </div>
              </div>
            </div>
          ))}
        </>
      ),
    },
    {
      title: '선생님의 공격',
      content: (
        <>
          <p>
            <b>탄</b>: 동글동글 잉크 방울, 쌀알, 별, 마름모. 선생님이 <b>팽이처럼 돌기 시작하면</b> 곧 사방으로 쏴!
          </p>
          <p>
            <b>낙하</b>: 바닥에 <span style={{ color: '#e8475f' }}>빨간 원</span>이 차오르면 하늘에서 사전이 떨어져. 원 밖으로!
          </p>
          <p>
            <b>레이저</b>: 줄이 그어지면 곧 발사. 선생님한테서 뻗은 레이저가 <b>빙글 돌며</b> 쓸고 지나가기도 해.
          </p>
          <p>
            <b>충격파</b>: 화면 끝까지 퍼지는 고리. <b>빈틈</b>으로 빠져나가거나 <b>대시 무적</b>으로 통과!
          </p>
          <p>
            <b>부수기</b>: 숙제, 화산, 알람 시계가 나타나면 <b>시간 안에</b> 쏴서 부숴. 못 부수면 전원 피해, 부수면 선생님이 기절해.
          </p>
          <p>
            <b>돌진 · 점프</b>: 화살표/그림자가 보이면 그 길과 착지 지점에서 벗어나. 선생님 몸에 닿아도 아파.
          </p>
          <p>
            <b>웅덩이 · 부하</b>: 빨간 잉크 웅덩이는 한동안 남아 있어. 쫓아오는 공책, 튕겨 다니는 숫자·알파벳은 쏴서 없앨 수 있어.
          </p>
          <p>
            <b>특별 능력</b>: 페이즈가 끝나면 선생님이 무적이 되고 놀이가 바뀌어! 국어=글자 순서대로 밟기, 수학=정답 숫자 쏘기, 사회=땅따먹기, 과학=점프해서 피하기, 영어=키보드로 단어 치기. 성공하면 선생님 기절!
          </p>
          <p>
            <b>전용 패턴</b>: 선생님마다 화면 전체를 쓰는 기술이 하나씩 있어. <span style={{ color: '#3dbf6e' }}>초록 칸</span>만 안전! 국어=맞춤법, 수학=y=ax 그래프(직선을 피해!), 사회=세계지도와 나침반, 과학=바둑판, 영어=객관식.
          </p>
        </>
      ),
    },
    {
      title: '시험 = 난이도',
      content: (
        <>
          {diffs.map((d) => (
            <div key={d.id} className="mech" style={{ ...cssVar(DIFF_COLOR[d.id] || INK), marginBottom: 8 }}>
              <h4>
                {d.name} <span className="tag" style={cssVar(DIFF_COLOR[d.id] || INK)}>{d.tag}</span>
              </h4>
              <p>{d.desc}</p>
            </div>
          ))}
          <p className="muted">혼자서도 다 할 수 있어! 친구랑 같이 하면 협동 기믹이 나와.</p>
        </>
      ),
    },
    {
      title: '협동 기믹 (2명 이상)',
      content: (
        <div className="mech-grid">
          <div className="mech" style={cssVar('#f59f2a')}>
            <h4>모여!</h4>
            <p>
              한 명 위에 노란 원이 뜨면 <b>표시된 인원수만큼</b> 그 안에 모여. 다 모이면 피해 0, 모자라면 안에 있는 사람끼리 큰 피해를 나눠 받아.
            </p>
          </div>
          <div className="mech" style={cssVar('#9b6bff')}>
            <h4>흩어져!</h4>
            <p>모두에게 보라 원이 붙어. 터질 때 다른 사람 원 안에 있으면 맞아. 서로 떨어져!</p>
          </div>
          <div className="mech" style={cssVar('#4c9bff')}>
            <h4>봉인 해제</h4>
            <p>
              페이즈가 바뀌면 선생님이 <b>무적 방패</b>를 쓰고 바닥에 발판이 생겨. <b>발판을 전부 동시에</b> 밟고 있으면 방패가 깨지고 선생님이 기절(추가
              피해)! 20초 안에 못 풀면 폭발.
            </p>
          </div>
          <div className="mech" style={cssVar('#3dbf6e')}>
            <h4>부활</h4>
            <p>둘 이상이면 체력이 0이 될 때 그 자리에 누워. 동료가 옆에 1.5초 서 있어야 목숨 1개를 쓰고 일어나! 모두 누우면 전멸. 혼자면 바로 죽어.</p>
          </div>
        </div>
      ),
    },
    {
      title: 'PVP서버',
      content: (
        <>
          <p>
            로비에서 <b>WASD</b>로 오른쪽 끝까지 걸어가서 <b>보라색 문</b>에 들어가면 돼. <b>한 명이 보스</b>가 되고 나머지(최대 6명)는 한 팀이 되어 싸워!
          </p>
          <p>
            <b>보스</b>는 선생님 모습과 <b>스킬 6개</b>를 골라. WASD로 움직이고, 마우스로 노리고, <b>1~6</b> 키로 스킬을 써. 떨어뜨리거나 돌진하는 스킬은 번호를 누르고 원하는 곳을 <b>클릭</b>! 스킬은 1성 3개, 2성 2개(2페이즈부터), 3성 1개(3페이즈부터)! 겹쳐서 쓸 수 있고, 기본 공격은 없어.
          </p>
          <p>
            <b>도전자</b>는 보스전이랑 똑같아. 쓰러진 친구 옆에 1.5초 서 있으면 부활! 보스를 잡으면 승리, 전멸하거나 <b>8분</b>이 지나면 보스 승리.
          </p>
          <p className="muted">싸우는 중에 들어오면 구경하다가 다음 판부터 할 수 있어. PVP 점수는 리더보드에 안 올라가.</p>
        </>
      ),
    },
    {
      title: '점수 · 등급',
      content: (
        <>
          <p>
            <b>점수</b> = 선생님에게 준 데미지 × 시험 배율. 이기면 <b>남은 체력 보너스</b>가 붙어.
          </p>
          <p>
            <b>등급</b>은 <b>E에서 시작</b>해서 선생님을 깎을수록 올라가. <b>이기면 최소 B</b>, 체력을 많이 남기고 이기면 <b>A</b>! (쪽지시험은 최대 B, 지면 최대 C)
          </p>
          <div style={{ textAlign: 'center', fontFamily: 'var(--title)', fontSize: 30 }}>
            <span style={{ color: '#e8475f' }}>E</span> → <span style={{ color: '#ff9f1c' }}>D</span> → <span style={{ color: '#e0b400' }}>C</span> →{' '}
            <span style={{ color: '#3dbf6e' }}>B</span> → <span style={{ color: '#4c9bff' }}>A</span>
          </div>
        </>
      ),
    },
  ];

  const last = step === pages.length - 1;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal card tape" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>{pages[step].title}</h2>
          <div className="dots">
            {pages.map((_, i) => (
              <i key={i} className={i === step ? 'on' : ''} />
            ))}
          </div>
        </div>
        <div key={step} className="rise" style={{ marginTop: 12, fontSize: 14 }}>
          {pages[step].content}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={onClose}>
            건너뛰기
          </button>
          <div className="row">
            <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>
              ← 이전
            </button>
            <button className="btn btn-primary" onClick={() => (last ? onClose() : setStep(step + 1))}>
              {last ? '시작!' : '다음 →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 스크롤 대신 쪽 넘기기
function Pager({ page, pages, set }: { page: number; pages: number; set: (n: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="pager">
      <button className="btn" disabled={page === 0} onClick={() => set(page - 1)}>
        ←
      </button>
      <span>
        {page + 1} / {pages}
      </span>
      <button className="btn" disabled={page >= pages - 1} onClick={() => set(page + 1)}>
        →
      </button>
    </div>
  );
}

// ---------- 리더보드 ----------
// 이 이름으로 고를 수 있는 캐릭터 (히든은 정해진 이름만. 서버 game.js 의 jobFor 와 같은 규칙)
const canUse = (j: Job, name: string) => !j.hidden || j.hidden === name.normalize('NFC').trim().toLowerCase();
// 히든 선생님은 히든 이름만 고를 수 있다 (서버 game.js 의 canPick 과 같은 규칙)
const isDev = (name: string, jobs: Job[]) => jobs.some((j) => j.hidden && canUse(j, name));
const canPick = (t: Teacher, jobs: Job[], name: string) => !t.hidden || jobs.some((j) => j.hidden && canUse(j, name));
const LB_PAGE = 6;
const PARTY_PAGE = 5;
const RANK_COLOR: Record<string, string> = { E: '#e8475f', D: '#ff9f1c', C: '#e0b400', B: '#3dbf6e', A: '#4c9bff' };
const MEDAL = ['#ffd84d', '#cfd6e4', '#e3a06a'];
const namesOf = (r: LeaderRow) => r.players.map((p) => p.name).join(', ');

function Leaderboard({ rows, diffs, teachers, jobs }: { rows: LeaderRow[]; diffs: Diff[]; teachers: Teacher[]; jobs: Job[] }) {
  const [f, setF] = useState('');
  const [pg, setPg] = useState(0);
  const list = rows.filter((r) => !f || r.diff === f);
  const pages = Math.ceil(list.length / LB_PAGE);
  const page = Math.max(0, Math.min(pg, pages - 1));
  return (
    <>
      <div className="lb-filter">
        {[{ id: '', name: '전체' }, ...diffs].map((d) => (
          <button key={d.id} className={f === d.id ? 'on' : ''} style={cssVar(DIFF_COLOR[d.id] || '#ffd84d')} onClick={() => (setF(d.id), setPg(0))}>
            {d.name}
          </button>
        ))}
      </div>
      {list.length === 0 && <div className="empty">아직 기록이 없어. 첫 번째 주인공이 되어봐!</div>}
      {list.slice(page * LB_PAGE, (page + 1) * LB_PAGE).map((r, k0) => {
        const i = page * LB_PAGE + k0;
        const t = teachers.find((x) => x.id === r.teacherId);
        return (
          <div key={`${r.at}-${r.score}-${i}`} className="lb-row">
            <span className="no" style={{ background: MEDAL[i] || '#fff' }}>
              {i + 1}
            </span>
            <span className="faces">
              {r.players.slice(0, 3).map((p, k) => (
                <PlayerSprite key={k} job={p.job} color={jobs.find((j) => j.id === p.job)?.color || '#4cc9f0'} scale={0.62} />
              ))}
            </span>
            <span className="who">
              <b>{namesOf(r)}</b>
              <small>
                {t?.name || ''} · {diffs.find((d) => d.id === r.diff)?.name || ''} · {r.won ? `${Math.floor(r.time / 60)}분 ${r.time % 60}초 클리어` : '실패'}
              </small>
            </span>
            <span className="rk" style={{ color: RANK_COLOR[r.rank] }}>
              {r.rank}
            </span>
            <span className="sc">{r.score.toLocaleString()}</span>
          </div>
        );
      })}
      <Pager page={page} pages={pages} set={setPg} />
    </>
  );
}

type Tab = 'job' | 'boss' | 'party' | 'rank';

// ---------- 로비 ----------
export default function LobbyPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [entered, setEntered] = useState(false);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [diffs, setDiffs] = useState<Diff[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const [selected, setSelected] = useState('');
  const [diff, setDiff] = useState('quiz');
  const [level, setLevel] = useState('s1'); // 허수아비 단계
  const [job, setJob] = useState('');
  const [perk, setPerk] = useState<Perk>('dmg'); // kk킬러가 룰렛으로 키울 능력
  const pickPerk = (k: Perk) => {
    setPerk(k);
    localStorage.setItem('kkPerk', k);
  };
  const [parties, setParties] = useState<PartyInfo[]>([]);
  const [showTutorial, setShowTutorial] = useState(false);
  const [partyPg, setPartyPg] = useState(0);
  const [tab, setTab] = useState<Tab>('job');
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);

  const [menu, setMenu] = useState<HomeMenu>('');
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeJobs, setCodeJobs] = useState(0);
  const [binds, setBinds] = useState(''); // 직접 만든 스킬 (휴대폰 버튼)
  const codeRef = useRef(false);
  codeRef.current = codeOpen;
  const codeOut = useRef<CodeOut | null>(null);
  const menuRef = useRef<HomeMenu>('');
  menuRef.current = menu;
  const [homeOn, setHomeOn] = useState(''); // 지금 켜진 것들 (메뉴에 표시)
  const pickMenu = useRef<(i: number) => void>(() => {});

  const socketRef = useRef<Socket | null>(null);
  const playersRef = useRef<LobbyPlayer[]>([]);
  const teachersRef = useRef<Teacher[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const jobRef = useRef('');
  const jobsRef = useRef<Job[]>([]);
  const pvpCountRef = useRef(0);

  // 파티에서 나오면 제목 화면을 건너뛰고 바로 홈 (inLobby: 이 탭에서 게임을 시작했는지)
  useLayoutEffect(() => {
    const back = sessionStorage.getItem('inLobby') === '1';
    setName(localStorage.getItem('playerName') || (back ? '익명' : ''));
    if (back) setEntered(true);
    const j = localStorage.getItem('playerJob') || '';
    setJob(j);
    const k = Roll.PERKS.find((q) => q === localStorage.getItem('kkPerk'));
    if (k) setPerk(k);
    jobRef.current = j;
    setDiff(localStorage.getItem('playerDiff') || 'quiz');
    setSelected(localStorage.getItem('playerTeacher') || '');
  }, []);

  useEffect(() => {
    muffle(false);
    setMusic(entered ? 'home' : 'title');
  }, [entered]);

  useEffect(() => {
    if (!entered) return;
    const socket = createSocket();
    socketRef.current = socket;

    // 내 캐릭터는 이 화면에서 바로 움직이고 위치를 서버에 알려준다 (조작이 밀리지 않게)
    const my = { x: 0, y: 0, moveT: 0, dashLeft: 0, dashDx: 0, dashDy: 0, vy: 0, maxX: Room.W, init: false, dashFull: 0, sentAt: 0, sx: 0, sy: 0, ep: 0 };
    const fx = createHomeFx();
    const world = createHomeWorld();
    let aimAt = 0;
    let cam = -1; // 카메라 왼쪽 끝 (세계 좌표). 아직 안 정했으면 -1
    const meNow = () => playersRef.current.find((p) => p.id === socket.id);
    const ready: Record<SkillKey, number> = { q: 0, e: 0, r: 0 };
    const mouse = { x: Room.W / 2, y: 320 };
    const slide = { x: 0, y: 0 }; // 빙판에서 미끄러지는 속도

    socket.on('connect', () => {
      my.init = false;
      my.ep = 0;
      world.reset();
      socket.emit('enterLobby', { name, job: jobRef.current });
    });
    socket.on('meta', (m: Meta) => {
      setTeachers(m.teachers);
      teachersRef.current = m.teachers;
      setJobs(m.jobs);
      jobsRef.current = m.jobs;
      setDiffs(m.diffs || []);
      setConfig(m.config);
      setSelected((s) => (m.teachers.some((t) => t.id === s && canPick(t, m.jobs, name)) ? s : m.teachers[0]?.id || ''));
      setDiff((d) => ((m.diffs || []).some((x) => x.id === d) ? d : m.diffs?.[0]?.id || 'quiz'));
      setJob((j) => {
        const v = m.jobs.some((x) => x.id === j && canUse(x, name)) ? j : m.jobs[0]?.id || '';
        jobRef.current = v;
        return v;
      });
    });
    let gone = false;
    let sentKeys = '';
    const spot = (id: string) => {
      const p = id === socket.id ? my : playersRef.current.find((q) => q.id === id);
      return p && { x: p.x, y: fy(p.y) };
    };
    socket.on('lobbyState', (list: LobbyPlayer[]) => {
      playersRef.current = list;
      const me = list.find((p) => p.id === socket.id);
      if (me && (!my.init || (me.ep || 0) !== my.ep)) Object.assign(my, { x: me.x, y: me.y, init: true, ep: me.ep || 0, dashLeft: 0 });
      if (me?.ctl && my.init && (me.ctl === 1 || !me.drv)) Object.assign(my, { sx: me.x, sy: me.y }); // 조종당하는 중에는 서버가 옮긴다
      setCodeJobs(me?.jobs || 0);
      setBinds(bindText(me?.binds));
      if (!me?.drv) sentKeys = '';
      const busy = me?.ctl || codeRef.current || world.state()?.pvp || world.state()?.game || world.state()?.ball; // 노는 중에는 PVP서버 문이 안 열린다
      if (!gone && !busy && my.init && Math.abs(my.x - Room.DOOR.x) < Room.DOOR.w / 2 && Math.abs(my.y - Room.DOOR.y) < Room.DOOR.h / 2) {
        gone = true;
        sfx('bell');
        localStorage.setItem('playerJob', jobRef.current);
        router.push('/pvp');
      }
    });
    socket.on('home', (s: HomeState) => {
      world.recv(s, socket.id || '', fx.burst, spot, (text, bad) => (codeOut.current ? codeOut.current(text, bad) : world.note(my.x, fy(my.y) - 70, text, bad)), () => setCodeOpen(false));
      setHomeOn([s.pvp && 'pvp', s.ball && 'ball', s.dark && 'dark', s.ice && 'ice', s.size && 'size'].filter(Boolean).join(' '));
    });
    socket.on('pvpCount', (n: number) => (pvpCountRef.current = n));
    socket.on('parties', (list: PartyInfo[]) => setParties(list));
    socket.on('leaderboard', (list: LeaderRow[]) => setLeaders(list));

    // 입력 (e.code 사용 -> 한글 입력 상태에서도 WASD 동작)
    const keys = { up: false, down: false, left: false, right: false };
    const map: Record<string, keyof typeof keys> = {
      KeyW: 'up',
      ArrowUp: 'up',
      KeyS: 'down',
      ArrowDown: 'down',
      KeyA: 'left',
      ArrowLeft: 'left',
      KeyD: 'right',
      ArrowRight: 'right',
    };
    // 홈에서도 스킬과 대시를 쓸 수 있다 (기본 공격은 없음)
    socket.on('lobbyFx', (id: string, key: SkillKey, ang: number, x: number, y: number, jobId: string) => {
      const j = jobsRef.current.find((q) => q.id === jobId);
      if (!j || id === socket.id) return;
      fx.cast(id, j, key, ang, { x, y });
      sfx(SKILL_SFX[specOf(j, key).type || ''] || 'skill', 1, 0.4);
    });
    const aim = () => Math.atan2(mouse.y - my.y, mouse.x - my.x);
    const skillKeys: Record<string, SkillKey> = { KeyQ: 'q', KeyE: 'e', KeyR: 'r' };
    const useSkill = (key: SkillKey) => {
      const j = jobsRef.current.find((q) => q.id === jobRef.current);
      const now = Date.now();
      if (j?.build && key === 'r') {
        sfx('pop', 1.2);
        return setMenu((m) => (m ? '' : 'main'));
      }
      if (meNow()?.drv && key === 'q') return void socket.emit('lobbyDrive', 'stop'); // 직접 조종 끝내기
      if (meNow()?.dead || meNow()?.ctl) return;
      if (!j || !my.init || now < ready[key]) return;
      ready[key] = now + HOME_CD[key];
      const ang = aim();
      fx.cast(socket.id || '', j, key, ang, my);
      sfx(SKILL_SFX[specOf(j, key).type || ''] || 'skill');
      socket.emit('lobbySkill', key, ang);
    };
    const dash = () => {
      if (meNow()?.drv) return void socket.emit('lobbyDrive', 'dash');
      if (meNow()?.ctl) return;
      const now = Date.now();
      if (!my.init || meNow()?.dead || my.dashLeft > 0 || my.dashFull - now > (Movement.DASH_MAX - 1) * HOME_DASH || !Movement.startDash(my, keys)) return;
      my.dashFull = Math.max(my.dashFull, now) + HOME_DASH;
      sfx('dash', 1 + 0.15 * Math.round((my.dashFull - now) / HOME_DASH - 1));
      fx.burst(my.x, fy(my.y) + 34, 10, ['#ffffff', '#e8dcc4'], 140);
    };
    const onMouse = (e: MouseEvent) => {
      const r = canvasRef.current?.getBoundingClientRect();
      if (!r?.width) return;
      mouse.x = ((e.clientX - r.left) / r.width) * Room.VIEW;
      mouse.y = ((e.clientY - r.top) / r.height) * Room.H;
      if (world.state()?.flip) Object.assign(mouse, { x: Room.VIEW - mouse.x, y: Room.H - mouse.y });
      mouse.x += cam;
      mouse.y = gy(mouse.y); // 화면은 앞에서 본 그림이라 땅 위의 자리로 되돌린다
    };
    window.addEventListener('mousemove', onMouse);
    // 코드 창의 mouse, clicked() 가 쓴다. 빌더일 때만 보낸다
    let held = false;
    let mouseSent = '';
    const sendMouse = (click: boolean) => {
      if (jobRef.current !== 'builder') return;
      const at = `${Math.round(mouse.x)},${Math.round(mouse.y)},${held}`;
      if (!click && at === mouseSent) return;
      mouseSent = at;
      socket.emit('codeMouse', Math.round(mouse.x), Math.round(mouse.y), held, click);
    };
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      onMouse(e);
      held = true;
      sendMouse(true);
    };
    const onUp = () => {
      held = false;
      sendMouse(false);
    };
    const board = canvasRef.current;
    board?.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);

    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      // 코드 창이 열려 있으면 Ctrl+X 만 받고 나머지는 전부 글자로 들어간다
      if (codeRef.current) {
        onBlur();
        const area = document.querySelector<HTMLTextAreaElement>('.codepane textarea');
        if (down && e.ctrlKey && e.code === 'KeyX') {
          e.preventDefault();
          setCodeOpen(false);
        } else if (down && area && document.activeElement !== area && !e.ctrlKey && !e.metaKey) area.focus();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (down && !e.repeat) dash();
        return;
      }
      if (down && menuRef.current) {
        const d = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
        if (d) {
          e.preventDefault(); // 코드 창이 바로 열려도 숫자가 안 써지게
          return pickMenu.current(Number(d[1]) - 1);
        }
        if (e.code === 'Escape') return setMenu(menuRef.current === 'main' ? '' : 'main');
      }
      // 직접 만든 스킬 (Q, E 에 넣었으면 원래 스킬 대신 나간다)
      const own = keyChar(e.code);
      const me = meNow();
      if (own && !e.ctrlKey && !e.metaKey && !e.altKey && me?.binds?.some((q) => q[0] === own) && !(me.drv && own === 'Q')) {
        e.preventDefault();
        if (down && !e.repeat) socket.emit('codeKey', own);
        return;
      }
      const sk = skillKeys[e.code];
      if (sk && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (down && !e.repeat) useSkill(sk);
        return;
      }
      const k = map[e.code];
      if (!k) return;
      e.preventDefault();
      if (keys[k] === down) return;
      keys[k] = down;
    };
    const kd = onKey(true);
    const ku = onKey(false);
    const onBlur = () => {
      keys.up = keys.down = keys.left = keys.right = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', onBlur);

    // 렌더 (서버 좌표를 부드럽게 보간, 움직이면 걷기 프레임)
    const renderPos = new Map<string, { x: number; y: number; moving: number; ang: number }>();
    let raf = 0;
    let last = performance.now();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const draw = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const k = 1 - Math.exp(-dt * 20);
      const s = t / 1000;
      const self = meNow();
      if ((world.state()?.pvp || self?.binds || self?.drv || codeRef.current) && t - aimAt > 90) {
        aimAt = t;
        if (isTouch()) {
          // 휴대폰: 제일 가까운 상대를 저절로 겨눈다
          const b = world.state()?.boss;
          const foes = [...playersRef.current.filter((q) => q.id !== socket.id && !q.dead), ...(b ? [{ x: b.x, y: gy(b.y) }] : [])].sort((a, c) => Math.hypot(a.x - my.x, a.y - my.y) - Math.hypot(c.x - my.x, c.y - my.y));
          if (foes[0]) Object.assign(mouse, { x: foes[0].x, y: foes[0].y });
        }
        sendMouse(false);
        socket.emit('lobbyAim', Math.round(aim() * 100) / 100);
      }
      if (self?.drv) {
        const now = JSON.stringify(keys);
        if (now !== sentKeys) {
          sentKeys = now;
          socket.emit('lobbyKeys', keys);
        }
      }
      if (my.init && self?.ctl) {
        my.x += (self.x - my.x) * k;
        my.y += (self.y - my.y) * k;
        my.dashLeft = 0;
      } else if (my.init && !self?.dead) {
        const [ox, oy] = [my.x, my.y];
        const dashing = my.dashLeft > 0;
        Movement.step(my, keys, dt, (fx.hasty(socket.id || '') ? 1.4 : 1) * (self?.spd || 1));
        if (world.state()?.ice && dt > 0) {
          const [vx, vy] = [(my.x - ox) / dt, (my.y - oy) / dt];
          const g = dashing ? 0.25 : 1 - Math.exp(-dt * 1.7);
          slide.x += (Math.max(-900, Math.min(900, vx)) - slide.x) * g;
          slide.y += (Math.max(-900, Math.min(900, vy)) - slide.y) * g;
          if (!dashing) Object.assign(my, { x: ox + slide.x * dt, y: oy + slide.y * dt });
        } else slide.x = slide.y = 0;
        const [bx, by] = [my.x, my.y];
        my.x = Math.max(10, Math.min(my.x, Room.W - 10));
        my.y = Math.max(Room.TOP, Math.min(my.y, Room.H - 10));
        if (bx !== my.x) slide.x *= -0.5; // 빙판에서 벽에 부딪히면 튕긴다
        if (by !== my.y) slide.y *= -0.5;
        if (t - my.sentAt > 33 && (my.sx !== my.x || my.sy !== my.y)) {
          my.sentAt = t;
          my.sx = my.x;
          my.sy = my.y;
          socket.emit('lobbyAt', Math.round(my.x), Math.round(my.y), my.ep);
        }
      }
      // 그릴 때 쓰는 자리 (앞에서 본 높이)
      const posOf = (id: string) => {
        const p = id === socket.id ? (my.init ? my : undefined) : renderPos.get(id);
        return p && { x: p.x, y: fy(p.y) };
      };
      fx.step(dt, posOf);
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (c && ctx) {
        if (c.width !== W * dpr) {
          c.width = W * dpr;
          c.height = H * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const sh = fx.shake();
        if (sh) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
        // 교실 뒤집기: 글자판(hud)과 스킬 칸은 그대로 둔다
        ctx.save();
        if (world.state()?.flip) {
          ctx.translate(W, H);
          ctx.rotate(Math.PI);
        }
        const now0 = Date.now();
        const fest = festival(now0, world.state()?.ny);
        // 카메라: 나를 따라가고, 11시 59분과 첫 해가 뜰 때는 앞뒤 1분 동안 가운데 전망대에 고정
        const end = Room.W - Room.VIEW;
        const sunUp = world.state()?.sun != null ? (world.state()!.sun! - PREVIEW_RISE) * 30 : fest.rise; // 첫 해가 뜨고 몇 초
        const to = Math.abs(fest.t) <= 60 || Math.abs(sunUp) <= 60 ? end / 2 : Math.max(0, Math.min(end, my.x - Room.VIEW / 2));
        const was = cam;
        cam = cam < 0 || !my.init ? to : cam + (to - cam) * (1 - Math.exp(-dt * 6));
        if (was >= 0) mouse.x += cam - was; // 마우스는 화면에 가만히 있다
        const px = cam * Z;
        const dark = drawMeadow(ctx, s, now0, px, world.state()?.sun, (night) => {
          const near = Math.max(1 - Math.max(0, Math.abs(fest.t) - 3000) / 600, 1 - Math.max(0, Math.abs(sunUp) - 1500) / 300);
          drawLanterns(ctx, now0 / 1000, 26, Math.min(1, near) * Math.max(0.35, night));
          drawFireworks(ctx, fest.t, 180);
          drawFireworks(ctx, sunUp, 20);
        });
        ctx.save();
        ctx.translate(-px, 0);
        drawBoard(ctx, s, world.state()?.sun != null ? { ...fest, t: 999, on: true } : fest, sunUp); // 해돋이 미리 보기 때는 해까지 남은 시간
        drawPhotos(ctx, teachersRef.current.filter((q) => !q.hidden && !q.dummy && !q.survive), s, dark, fest);
        ctx.restore();
        // PVP서버 문
        const gate = () => {
          ctx.save();
          ctx.scale(1 / Z, 1 / Z);
          const { x, y, w, h } = DOOR;
          const glow = 0.5 + 0.5 * Math.sin(s * 3);
          ctx.fillStyle = `rgba(155,107,255,${0.1 + glow * 0.1})`;
          ctx.beginPath();
          ctx.ellipse(x - 8, y + h / 2, w * 0.85, 18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = INK;
          ctx.beginPath();
          ctx.roundRect(x - w / 2, y - h / 2, w, h, [38, 38, 4, 4]);
          ctx.fillStyle = '#c98d4f';
          ctx.fill();
          ctx.stroke();
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(x - w / 2 + 9, y - h / 2 + 9, w - 18, h - 9, [30, 30, 0, 0]);
          ctx.fillStyle = '#4b2f8f';
          ctx.fill();
          ctx.stroke();
          ctx.clip();
          for (let i = 0; i < 4; i++) {
            const r = ((s * 22 + i * 18) % 72) + 2;
            ctx.beginPath();
            ctx.arc(x, y + 8, r, 0, Math.PI * 2);
            ctx.lineWidth = 4;
            ctx.strokeStyle = `rgba(201,168,255,${1 - r / 74})`;
            ctx.stroke();
          }
          ctx.restore();
          txt(ctx, 'VS', x, y + 18, 30, '#ffd84d', 'center', INK, 'title', 7);
          txt(ctx, 'PVP서버', x - 6, y - h / 2 - 14, 21, '#9b6bff', 'center', '#fff', 'title', 6);
          txt(ctx, pvpCountRef.current ? `${pvpCountRef.current}명 싸우는 중` : '걸어서 입장', x - 6, y + h / 2 + 22, 14, INK, 'center', '#fff', 'title', 5);
          const ax = x - w / 2 - 34 + Math.sin(s * 5) * 5;
          txt(ctx, '→', ax, y + 14, 34, '#9b6bff', 'center', '#fff', 'title', 6);
          ctx.restore();
        };

        const list = playersRef.current;
        const ids = new Set(list.map((p) => p.id));
        for (const id of [...renderPos.keys()]) if (!ids.has(id)) renderPos.delete(id);
        const everyone = () => list.map((p) => posOf(p.id)).filter((p): p is NonNullable<typeof p> => !!p);
        const angOf = (id: string) => (id === socket.id ? aim() : null);
        ctx.save();
        ctx.scale(Z, Z);
        ctx.translate(-cam, 0);
        world.under(ctx, s, dt);
        fx.draw(ctx, s, true, posOf, everyone, angOf);
        const person = (q: LobbyPlayer) => {
          const p = q.id === socket.id && my.init ? { ...q, x: my.x, y: my.y } : q;
          let r = renderPos.get(p.id);
          if (!r) {
            r = { x: p.x, y: p.y, moving: 0, ang: 1 };
            renderPos.set(p.id, r);
          }
          const dx = p.x - r.x;
          const dy = p.y - r.y;
          if (p.id === socket.id || Math.hypot(dx, dy) > 260) {
            r.x = p.x;
            r.y = p.y;
          } else {
            r.x += dx * k;
            r.y += dy * k;
          }
          const mv = Math.hypot(dx, dy) > (p.id === socket.id ? 0.2 : 1.2);
          r.moving = mv ? 0.15 : Math.max(0, r.moving - dt);
          if (mv && Math.abs(dx) > 0.3) r.ang = dx < 0 ? -1 : 1; // 보는 쪽
          const ry = fy(Math.max(Room.TOP, r.y));
          const big = (p.size || 1) * far(ry);
          if (p.dead) {
            txt(ctx, `${Math.ceil(p.dead / 1000)}초 뒤 부활`, r.x, ry, 23, INK, 'center', '#fff', 'title', 7);
            return;
          }
          const alpha = p.out ? 0.3 : p.inv && Math.floor(s * 12) % 2 ? 0.45 : 1;
          const spin = world.state()?.dance ? Math.sin(s * 9 + r.x) * 0.6 : 0;
          tinted(world.state()?.tints?.[`p:${p.id}`], () => {
          if (p.look) drawLook(ctx, p.look, r.x, ry, 26 * big, s, spin || Math.sin(s * 5) * 0.05);
          else drawStand(ctx, p.job, p.color, r.x, ry, big * 1.3, s, r.moving > 0, r.ang < 0, alpha, spin);
          });
          if (p.ctl === 3) txt(ctx, '얼어붙었다!', r.x, ry + 52 * big, 18, '#2f9fe0', 'center', '#fff', 'title', 6);
          if (p.ctl === 1) txt(ctx, '조종당하는 중', r.x, ry + 52 * big, 18, '#2fbf71', 'center', '#fff', 'title', 6);
          world.person(ctx, p, r.x, ry - (big - 1) * 24, s);
          const me = p.id === socket.id;
          if (p.dev) devTag(ctx, r.x, ry - 24 - 24 * big, 22, s);
          else txt(ctx, p.name, r.x, ry - 18 - 24 * big, 22, me ? '#e8475f' : INK, 'center', '#fff', 'title', 7);
          if (me) {
            const ay = ry - 50 - 24 * big + Math.sin(s * 6) * 4;
            ctx.beginPath();
            ctx.moveTo(r.x - 10, ay);
            ctx.lineTo(r.x + 10, ay);
            ctx.lineTo(r.x, ay + 12);
            ctx.closePath();
            ctx.fillStyle = '#e8475f';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = INK;
            ctx.stroke();
          }
        };
        // 뒤에 있는 것부터 그린다
        [
          { y: fy(Room.DOOR.y + 60), draw: gate },
          { y: fireAt, draw: () => drawFire(ctx, s, dark) },
          ...world.things(s, dt),
          ...list.map((q) => ({ y: fy(q.id === socket.id && my.init ? my.y : q.y), draw: () => person(q) })),
        ]
          .sort((a, b) => a.y - b.y)
          .forEach((q) => q.draw(ctx));
        fx.draw(ctx, s, false, posOf, everyone, angOf);
        world.over(ctx, s, dt, posOf);
        ctx.restore();
        world.dark(ctx, everyone(), cam);
        ctx.restore();
        world.hud(ctx, dt);

        // 스킬 칸
        const j = jobsRef.current.find((q) => q.id === jobRef.current);
        if (j) {
          ctx.globalAlpha = fy(my.y) * Z > H - 110 && Math.abs((my.x - cam) * Z - W / 2) < 170 ? 0.35 : 1;
          const now = Date.now();
          (['q', 'e', 'r'] as const).forEach((k, i) => drawHomeSlot(ctx, W / 2 - 138 + i * 78, H - 68, k.toUpperCase(), j.build && k === 'r' ? 'build' : homeIcon(j, k), j.build && k === 'r' ? '고원 메뉴' : specOf(j, k).name, Math.max(0, ready[k] - now), HOME_CD[k]));
          drawHomeSlot(ctx, W / 2 + 96, H - 68, 'SPACE', 'dash', '대시', Math.max(0, my.dashFull - now - (Movement.DASH_MAX - 1) * HOME_DASH), HOME_DASH);
          (self?.binds || []).forEach(([key, label, left, max], i) => drawHomeSlot(ctx, W / 2 + 168 + (i % 4) * 56, H - 68 - Math.floor(i / 4) * 68, key, 'build', label, left, max));
          if (self?.drv) txt(ctx, `${self.drv[2]} 조종 중 · SPACE 돌진 · Q 끝내기`, W / 2, H - 100, 20, '#4dff9a', 'center', INK, 'title', 7);
          dashPips(ctx, W / 2 + 96 + 22, H - 68 - 20, Math.max(0, my.dashFull - now) / HOME_DASH, Movement.DASH_MAX, 0.8);
          ctx.globalAlpha = 1;
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', onMouse);
      board?.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      socket.disconnect();
    };
  }, [entered, name, router]);

  // 빌더의 R 메뉴에 지금 보이는 것
  const menuItems: [string, string, string][] = menu === 'main' ? HOME_MENU : menu === 'game' ? HOME_GAMES : menu === 'prank' ? HOME_PRANKS : menu === 'boss' ? teachers.filter((t) => !t.dummy).map((t) => [t.id, t.name, t.subject]) : [];
  pickMenu.current = (i) => {
    const it = menuItems[i];
    if (!it) return;
    sfx('pop');
    if (menu === 'main' && (it[0] === 'game' || it[0] === 'boss' || it[0] === 'prank')) return setMenu(it[0]);
    if (menu === 'main' && it[0] === 'code') {
      setMenu('');
      return setCodeOpen(true);
    }
    if (menu === 'main') socketRef.current?.emit('homeCmd', it[0]);
    else socketRef.current?.emit('homeCmd', menu, it[0]);
    setMenu('');
  };

  const pickJob = (id: string) => {
    if (id !== 'builder') {
      setMenu('');
      setCodeOpen(false);
    }
    setJob(id);
    jobRef.current = id;
    localStorage.setItem('playerJob', id);
    socketRef.current?.emit('lobbyJob', id);
  };
  const pickTeacher = (id: string) => {
    setSelected(id);
    localStorage.setItem('playerTeacher', id);
  };
  const pickDiff = (id: string) => {
    setDiff(id);
    localStorage.setItem('playerDiff', id);
  };
  const closeTutorial = () => {
    localStorage.setItem('tutorialSeen', '1');
    setShowTutorial(false);
  };
  const go = (partyId: string) => {
    localStorage.setItem('playerJob', jobRef.current);
    router.push(`/${partyId}`);
  };
  const createParty = () => {
    socketRef.current?.emit('createParty', { teacherId: selected, diff: teachers.find((t) => t.id === selected)?.levels ? level : diff }, (res: { id?: string; error?: string }) => {
      if (res.error || !res.id) return alert(res.error || '파티를 못 만들었어');
      go(res.id);
    });
  };
  const enter = () => {
    const n = name.trim() || '익명';
    setName(n);
    localStorage.setItem('playerName', n);
    if (!localStorage.getItem('tutorialSeen')) setShowTutorial(true);
    sessionStorage.setItem('inLobby', '1');
    setEntered(true);
  };
  // 게임 나가기: 제목 화면으로
  const quit = () => {
    sessionStorage.removeItem('inLobby');
    setEntered(false);
  };

  if (!entered) {
    const title = '선생님 보스전';
    return (
      <main>
        <DoodleBg />
        <div className="title-screen">
          <SoundControl />
          <div className="title-box">
            <div className="title-bosses">
              <BossSprite id="social" color="#f59f2a" scale={0.8} />
              <BossSprite id="korean" color="#ff6b8a" scale={0.95} />
              <BossSprite id="math" color="#4c9bff" scale={1.2} mood={1} />
              <BossSprite id="science" color="#3dbf6e" scale={0.95} />
              <BossSprite id="english" color="#9b6bff" scale={0.8} />
            </div>
            <h1 className="logo-big">
              {[...title].map((ch, i) => (
                <span
                  key={i}
                  style={{ ['--c' as string]: LOGO_COLORS[i % LOGO_COLORS.length], ['--rot' as string]: `${(i % 2 ? 1 : -1) * 3}deg`, animationDelay: `${i * -0.18}s` }}
                >
                  {ch === ' ' ? '\u00a0' : ch}
                </span>
              ))}
            </h1>
            <div className="logo-sub">TEACHER BOSS RAID</div>
            <div className="card tape pop">
              <label style={{ fontFamily: 'var(--title)', fontSize: 14, color: 'var(--ink2)' }}>이름을 적어줘</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && enter()}
                placeholder="닉네임 (최대 12자)"
                maxLength={12}
                autoFocus
                style={{ marginTop: 6 }}
              />
              <button className="btn btn-primary btn-lg btn-block" style={{ marginTop: 12 }} onClick={enter}>
                게임 시작 →
              </button>
            </div>
            <div className="press">PRESS ENTER</div>
            <div className="credit">최대 6인 협동 탄막 레이드 · 쪽지시험 / 중간고사 / 기말고사</div>
          </div>
        </div>
      </main>
    );
  }

  const myJob = jobs.find((j) => j.id === job);
  const myTeacher = teachers.find((t) => t.id === selected);
  const choices: (Pick<Diff, 'id' | 'name' | 'tag' | 'desc'> & Partial<Diff>)[] = myTeacher?.levels || diffs;
  const picked = myTeacher?.levels ? level : diff;
  const myDiff = choices.find((d) => d.id === picked);
  const partyPages = Math.ceil(parties.length / PARTY_PAGE);
  const partyPage = Math.max(0, Math.min(partyPg, partyPages - 1));

  return (
    <main>
      <div className="page fit">
        {showTutorial && <Tutorial onClose={closeTutorial} jobs={jobs.filter((j) => !j.hidden)} diffs={diffs} config={config} />}

        <header className="topbar">
          <div className="logo">
            선생님 보스전<small>LOBBY</small>
          </div>
          <div className="row">
            <span className="me-chip">
              {myJob && <PlayerSprite job={myJob.id} color={myJob.color} scale={0.72} />}
              {isDev(name, jobs) ? <span className="dev-tag">개발자</span> : <span>{name}</span>}
            </span>
            <SoundControl />
            <button className="btn" onClick={() => setShowTutorial(true)}>
              ? 게임 방법
            </button>
          </div>
        </header>

        <div className="lobby">
          <div className="left">
            <section className="card room">
              <div className="room-view">
                <canvas ref={canvasRef} width={W} height={H} />
                {menu && (
                  <div className="home-menu">
                    <h4>
                      {MENU_TITLE[menu]}
                      <button onClick={() => setMenu(menu === 'main' ? '' : 'main')}>{menu === 'main' ? '닫기' : '뒤로'}</button>
                    </h4>
                    <div className={menu !== 'prank' ? 'two' : ''}>
                      {menuItems.map(([id, label, note], i) => (
                        <button key={id} className="it" onClick={() => pickMenu.current(i)}>
                          <i>{i + 1}</i>
                          <span>
                            <b>{label + (homeOn.split(' ').includes(id) ? ' 끄기' : '')}</b>
                            <small>{note}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {!menu && !codeOpen && (
                  <Touch
                    inside
                    keys={[
                      { code: 'Space', label: '대시', big: true },
                      { code: 'KeyQ', label: 'Q' },
                      { code: 'KeyE', label: 'E' },
                      { code: 'KeyR', label: myJob?.build ? '메뉴' : 'R' },
                      ...bindKeys(binds),
                    ]}
                  />
                )}
              </div>
              <button className="top3" onClick={() => setTab('rank')}>
                <b>명예의 전당</b>
                {leaders.length === 0 && <span>아직 기록이 없어. 첫 번째 주인공이 되어봐!</span>}
                {leaders.slice(0, 3).map((r, i) => (
                  <span key={i} className="one">
                    <i style={{ background: MEDAL[i] }}>{i + 1}</i>
                    <em>{namesOf(r)}</em> {r.score.toLocaleString()}
                  </span>
                ))}
              </button>
            </section>
            <button className="btn btn-ghost quit" onClick={quit}>
              ← 게임 나가기
            </button>
          </div>

          <aside className="side">
            {codeOpen && socketRef.current && <CodePane socket={socketRef.current} outRef={codeOut} jobs={codeJobs} game={-2} boss={false} onClose={() => setCodeOpen(false)} />}
            <nav className="tabs">
              {(
                [
                  ['job', '캐릭터', 'pencil'],
                  ['boss', '선생님', 'book'],
                  ['party', '파티', 'plane'],
                  ['rank', '순위', 'crown'],
                ] as [Tab, string, string][]
              ).map(([id, label, icon]) => (
                <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                  <Icon name={icon} scale={1.1} />
                  {label}
                  {id === 'party' && parties.length > 0 && <i className="cnt">{parties.length}</i>}
                </button>
              ))}
            </nav>
            <div className={`card tape panel ${tab === 'boss' ? 'pink' : tab === 'party' ? 'blue' : ''}`} key={tab}>
            {tab === 'job' && (
              <>
              <h3 className="h-title">
                <span className="num">1</span>캐릭터 고르기
              </h3>
              <div className={`job-grid${jobs.some((j) => j.hidden && canUse(j, name)) ? ' seven' : ''}`}>
                {jobs.filter((j) => canUse(j, name)).map((j) => (
                  <div key={j.id} className={`job-card${job === j.id ? ' on' : ''}`} style={cssVar(j.color)} onClick={() => pickJob(j.id)}>
                    <PlayerSprite job={j.id} color={j.color} scale={0.95} run={job === j.id} />
                    <span className="nm">{j.name}</span>
                    <span className="tag" style={cssVar(j.color)}>
                      {j.role}
                    </span>
                  </div>
                ))}
              </div>
              {myJob && <JobDetail j={myJob} perk={perk} onPerk={pickPerk} />}
              </>
            )}
            {tab === 'boss' && (
              <>
              <h3 className="h-title">
                <span className="num">2</span>선생님 · 시험 고르기
              </h3>
              <div className="teacher-grid">
                {teachers.filter((t) => canPick(t, jobs, name)).map((t) => (
                  <div key={t.id} className={`teacher-card${selected === t.id ? ' on' : ''}`} style={cssVar(t.color)} onClick={() => pickTeacher(t.id)}>
                    <BossSprite id={t.id} color={t.color} scale={0.54} mood={selected === t.id ? 1 : 0} />
                    <span className="nm">{t.name}</span>
                  </div>
                ))}
              </div>
              {myTeacher && (
                <div className="teacher-desc">
                  {myTeacher.desc}
                  <div className="phases">
                    {myTeacher.phases.slice(0, myTeacher.minPhases ?? myDiff?.phases ?? 2).map((p, i) => (
                      <span key={i} className="tag" style={cssVar(i === 0 ? '#4c9bff' : i === 1 ? '#f59f2a' : '#e8475f')}>
                        {i + 1}페이즈 · {p}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="diff-row" style={{ gridTemplateColumns: `repeat(${choices.length || 3}, 1fr)` }}>
                {choices.map((d) => (
                  <button key={d.id} className={`diff-btn${picked === d.id ? ' on' : ''}`} style={cssVar(DIFF_COLOR[d.id] || INK)} onClick={() => (myTeacher?.levels ? setLevel(d.id) : pickDiff(d.id))}>
                    {(d.minPlayers || 0) > 1 && (
                      <span className="tag min" style={cssVar(DIFF_COLOR[d.id] || INK)}>
                        {d.minPlayers}인+
                      </span>
                    )}
                    <span className="tg">{d.tag}</span>
                    <span className="nm">{d.name}</span>
                    <span className="pp">
                      {Array.from({ length: d.phases || 0 }, (_, i) => (
                        <i key={i} />
                      ))}
                    </span>
                  </button>
                ))}
              </div>
              <div className="diff-desc">{myTeacher?.survive ? `3페이즈 · ${myTeacher.survive}초씩 세 번, 모두 ${myTeacher.survive * 3}초 버티기` : myTeacher?.minPhases ? myDiff?.desc.replace(/^\d페이즈/, `${myTeacher.minPhases}페이즈`) : myDiff?.desc}</div>
              </>
            )}
            {tab === 'party' && (
              <>
              <h3 className="h-title">
                <span className="num">3</span>열린 파티
              </h3>
              {parties.length === 0 && <div className="empty">아직 열린 파티가 없어. 먼저 만들어봐!</div>}
              {parties.slice(partyPage * PARTY_PAGE, (partyPage + 1) * PARTY_PAGE).map((p) => (
                <div key={p.id} className="party-row">
                  <span className="info">
                    <BossSprite id={p.teacherId} color={p.color} scale={0.4} />
                    <span>
                      <span className="who">{p.teacherName}</span>
                      <br />
                      <span className="tag" style={cssVar(DIFF_COLOR[p.diff] || INK)}>
                        {p.diffName}
                      </span>{' '}
                      <span className="muted">
                        {p.count}/{p.max}명 · {p.status === 'waiting' ? '대기 중' : '전투 중'}
                      </span>
                    </span>
                  </span>
                  <button className="btn btn-primary" disabled={p.status !== 'waiting' || p.count >= p.max} onClick={() => go(p.id)}>
                    참가
                  </button>
                </div>
              ))}
              <Pager page={partyPage} pages={partyPages} set={setPartyPg} />
              </>
            )}
            {tab === 'rank' && (
              <>
                <h3 className="h-title">리더보드</h3>
                <Leaderboard rows={leaders} diffs={diffs} teachers={teachers} jobs={jobs} />
              </>
            )}
            </div>
            <div className="go-bar">
              <span className="pick">
                {myJob?.name} · {myTeacher?.name} · {myDiff?.name}
              </span>
              <button className="btn btn-pink btn-lg" onClick={createParty}>
                파티 만들기 →
              </button>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
