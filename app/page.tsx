'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { Socket } from 'socket.io-client';
import { createSocket } from '@/lib/socket';
import { avatar, chalkboard, nameTag, text } from '@/lib/draw';
import { sec, type Config, type Job, type Meta, type Teacher } from '@/lib/types';

type LobbyPlayer = { id: string; name: string; x: number; y: number; color: string; job: string };
type PartyInfo = { id: string; teacherName: string; color: string; count: number; status: string };

const W = 800;
const H = 600;
const cssVar = (c: string) => ({ '--c': c }) as CSSProperties;

// ---------- 직업 스킬 설명 ----------
function JobDetail({ j }: { j: Job }) {
  return (
    <div className="job-detail">
      <div className="head">
        <span style={{ fontSize: 18, color: j.color }}>
          {j.icon} {j.name}
        </span>
        <span>
          체력 {j.hp} · 이동 {Math.round(j.move * 100)}%
        </span>
      </div>
      <div className="skill-line">
        <span className="k">
          <span className="kbd">자동</span>
        </span>
        <span>{j.basic.name}</span>
      </div>
      <div className="skill-line">
        <span className="k">
          <span className="kbd">Q</span>
        </span>
        <span>
          {j.q.name} <small>· 쿨 {sec(j.q.cd)}</small>
        </span>
      </div>
      <div className="skill-line">
        <span className="k">
          <span className="kbd">E</span>
        </span>
        <span>
          {j.e.name} <small>· 쿨 {sec(j.e.cd)}</small>
        </span>
      </div>
      <div className="skill-line ult">
        <span className="k">
          <span className="kbd">R</span>
        </span>
        <span>
          <span style={{ color: '#ffd54f' }}>궁극기 · {j.ult.name}</span>
          <br />
          <small>{j.ult.desc}</small>
        </span>
      </div>
    </div>
  );
}

// ---------- 튜토리얼 ----------
function Key({ label, on, wide }: { label: string; on?: boolean; wide?: boolean }) {
  return (
    <span className={`key${on ? ' on' : ''}`} style={wide ? { minWidth: 140 } : undefined}>
      {label}
    </span>
  );
}

function Tutorial({ onClose, jobs, config }: { onClose: () => void; jobs: Job[]; config: Config | null }) {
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

  const k = (code: string, label: string, wide?: boolean) => <Key label={label} on={!!pressed[code]} wide={wide} />;
  const maxP = config?.MAX_PLAYERS ?? 3;

  const pages: { title: string; content: ReactNode }[] = [
    {
      title: '게임 목표',
      content: (
        <>
          <p>
            선생님(보스)을 <b>최대 {maxP}명</b>이 파티로 잡는 2D 탄막 보스전이야.
          </p>
          <p>
            ① 오른쪽에서 <b>직업</b>과 <b>선생님</b>을 고르고 <b>파티 만들기</b>
            <br />② 친구는 <b>열린 파티</b>에서 참가하거나 파티 링크로 들어와
            <br />③ 파티장이 <b>전투 시작</b>을 누르면 시작!
          </p>
          <p className="muted">보스 체력과 탄 발사 빈도는 인원이 많을수록 늘어나서 1명이어도 충분히 이길 수 있어.</p>
        </>
      ),
    },
    {
      title: '이동 · 공격 · 대시',
      content: (
        <>
          <p className="muted">직접 눌러봐. 누르는 키가 노랗게 켜져.</p>
          <div style={{ textAlign: 'center', margin: '8px 0' }}>
            <div>{k('KeyW', 'W')}</div>
            <div>
              {k('KeyA', 'A')}
              {k('KeyS', 'S')}
              {k('KeyD', 'D')}
            </div>
            <div style={{ marginTop: 6 }}>{k('Space', 'SPACE', true)}</div>
          </div>
          <p>
            <b>WASD / 방향키</b> 이동 — 살짝 느리게 출발해서 금방 최고 속도, 손을 떼면 바로 멈춰.
            <br />
            <b>마우스</b> 조준 — 전투 중에는 마우스 방향으로 기본 공격을 계속 자동 연사해.
            <br />
            <b>Space</b> 대시 — 순식간에 짧게 튀어나가고, 그 뒤로도 잠깐 무적이 남아. 쿨타임{' '}
            {config ? sec(config.DASH_CD) : '2초'}
          </p>
        </>
      ),
    },
    {
      title: '직업 5종 · Q / E / R',
      content: (
        <>
          <p className="muted">직업마다 기본 공격 모양, 스킬, 궁극기가 전부 달라.</p>
          {jobs.map((j) => (
            <div key={j.id} style={{ marginBottom: 10 }}>
              <JobDetail j={j} />
            </div>
          ))}
        </>
      ),
    },
    {
      title: 'R 궁극기',
      content: (
        <>
          <div style={{ textAlign: 'center', margin: '8px 0' }}>{k('KeyR', 'R')}</div>
          <p>
            보스에게 공격을 맞히면 궁극기 게이지가 차. <b>가득 차면</b> R로 사용!
            <br />
            궁극기는 직업마다 완전히 달라:
          </p>
          {jobs.map((j) => (
            <p key={j.id} style={{ margin: '4px 0' }}>
              <span style={{ color: j.color }}>
                {j.icon} {j.name}
              </span>{' '}
              · <b>{j.ult.name}</b> <span className="muted">— {j.ult.desc}</span>
            </p>
          ))}
        </>
      ),
    },
    {
      title: '체력 · 목숨 · 관전',
      content: (
        <p>
          체력은 <b>직업마다 다르고</b>, 목숨은 <b>{config?.MAX_LIVES ?? 3}개</b>야.
          <br />
          맞는 판정은 캐릭터 가운데 작은 점이라 살짝 스치는 건 괜찮아.
          <br />
          체력이 0이 되면 <b>3초 뒤 부활</b>(2초 무적). 목숨이 다 떨어지면 <b>관전</b>으로 넘어가. (클릭 또는 ← →
          로 대상 변경)
          <br />
          맞으면 체력바에 깎인 만큼 하얀 잔상이 남았다가 주르륵 줄어들어.
        </p>
      ),
    },
    {
      title: '점수 · 등급',
      content: (
        <>
          <p>
            <b>점수</b> = 보스에게 준 데미지 합계. 이기면 <b>남은 체력 보너스(최대 1000)</b>가 붙어.
          </p>
          <p>
            <b>등급</b>은 <b>E에서 시작</b>해서 보스를 깎을수록 <b>A 쪽으로 올라가</b>. 대신 파티가 맞을수록
            올라갈 수 있는 최대 등급이 낮아져.
          </p>
          <div style={{ textAlign: 'center', fontSize: 22 }}>
            <span style={{ color: '#ef5350' }}>E</span>
            {' → '}
            <span style={{ color: '#ffa726' }}>D</span>
            {' → '}
            <span style={{ color: '#ffee58' }}>C</span>
            {' → '}
            <span style={{ color: '#9ccc65' }}>B</span>
            {' → '}
            <span style={{ color: '#66bb6a' }}>A</span>
          </div>
          <p style={{ marginTop: 12 }}>준비 끝! 직업과 선생님을 골라서 파티를 만들어보자.</p>
        </>
      ),
    },
  ];

  const last = step === pages.length - 1;
  return (
    <div className="modal-bg">
      <div className="modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>{pages[step].title}</h2>
          <div className="dots">
            {pages.map((_, i) => (
              <i key={i} className={i === step ? 'on' : ''} />
            ))}
          </div>
        </div>
        <div style={{ marginTop: 12 }}>{pages[step].content}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={onClose}>
            건너뛰기
          </button>
          <div className="row">
            <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>
              이전
            </button>
            <button className="btn btn-primary" onClick={() => (last ? onClose() : setStep(step + 1))}>
              {last ? '시작하기' : '다음'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- 로비 ----------
export default function LobbyPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [entered, setEntered] = useState(false);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const [selected, setSelected] = useState<string>('');
  const [job, setJob] = useState<string>('');
  const [parties, setParties] = useState<PartyInfo[]>([]);
  const [showTutorial, setShowTutorial] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const playersRef = useRef<LobbyPlayer[]>([]);
  const jobsRef = useRef<Job[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const jobRef = useRef('');

  useEffect(() => {
    setName(localStorage.getItem('playerName') || '');
    const j = localStorage.getItem('playerJob') || '';
    setJob(j);
    jobRef.current = j;
  }, []);

  useEffect(() => {
    if (!entered) return;
    const socket = createSocket();
    socketRef.current = socket;

    socket.on('connect', () => socket.emit('enterLobby', { name, job: jobRef.current }));
    socket.on('meta', (m: Meta) => {
      setTeachers(m.teachers);
      setJobs(m.jobs);
      jobsRef.current = m.jobs;
      setConfig(m.config);
      setSelected((s) => s || m.teachers[0]?.id || '');
      setJob((j) => {
        const v = m.jobs.some((x) => x.id === j) ? j : m.jobs[0]?.id || '';
        jobRef.current = v;
        return v;
      });
    });
    socket.on('lobbyState', (list: LobbyPlayer[]) => (playersRef.current = list));
    socket.on('parties', (list: PartyInfo[]) => setParties(list));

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
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = map[e.code];
      if (!k) return;
      e.preventDefault();
      if (keys[k] === down) return;
      keys[k] = down;
      socket.emit('lobbyInput', keys);
    };
    const kd = onKey(true);
    const ku = onKey(false);
    const onBlur = () => {
      keys.up = keys.down = keys.left = keys.right = false;
      socket.emit('lobbyInput', keys);
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', onBlur);

    // 렌더 (서버 좌표를 부드럽게 보간)
    const renderPos = new Map<string, { x: number; y: number }>();
    let raf = 0;
    let last = performance.now();
    const draw = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const k = 1 - Math.exp(-dt * 20);
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (c && ctx) {
        chalkboard(ctx, W, H);
        text(ctx, '선생님 보스전', W / 2, 70, 44, 'rgba(246,242,228,0.16)', 'center', 0);
        text(ctx, '오늘의 보스: 선생님 · 파티를 만들어 도전!', W / 2, 104, 16, 'rgba(246,242,228,0.12)', 'center', 0);

        const list = playersRef.current;
        const ids = new Set(list.map((p) => p.id));
        for (const id of [...renderPos.keys()]) if (!ids.has(id)) renderPos.delete(id);

        for (const p of list) {
          let r = renderPos.get(p.id);
          if (!r) {
            r = { x: p.x, y: p.y };
            renderPos.set(p.id, r);
          }
          if (Math.hypot(p.x - r.x, p.y - r.y) > 120) {
            r.x = p.x;
            r.y = p.y;
          } else {
            r.x += (p.x - r.x) * k;
            r.y += (p.y - r.y) * k;
          }
          const j = jobsRef.current.find((x) => x.id === p.job);
          avatar(ctx, r.x, r.y, 14, p.color, j?.icon || '', p.id === socket.id);
          nameTag(ctx, p.name, r.x, r.y - 22, p.id === socket.id ? '#ffd54f' : '#fff');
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
      socket.disconnect();
    };
  }, [entered, name]);

  const pickJob = (id: string) => {
    setJob(id);
    jobRef.current = id;
    localStorage.setItem('playerJob', id);
    socketRef.current?.emit('lobbyJob', id);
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
    socketRef.current?.emit('createParty', { teacherId: selected }, (res: { id?: string; error?: string }) => {
      if (res.error || !res.id) return alert(res.error || '파티를 못 만들었어');
      go(res.id);
    });
  };

  const enter = () => {
    const n = name.trim() || '익명';
    setName(n);
    localStorage.setItem('playerName', n);
    if (!localStorage.getItem('tutorialSeen')) setShowTutorial(true);
    setEntered(true);
  };

  if (!entered) {
    return (
      <main className="hero">
        <div className="hero-card">
          <div className="hero-icons">✏️⚡📝📚⭐</div>
          <h1 className="hero-title">선생님 보스전</h1>
          <p className="hero-sub">친구랑 최대 3명이서 선생님을 잡는 2D 탄막 레이드</p>
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && enter()}
              placeholder="닉네임 (최대 12자)"
              maxLength={12}
              autoFocus
            />
            <button className="btn btn-primary btn-lg btn-block" onClick={enter}>
              교실 입장
            </button>
          </div>
        </div>
      </main>
    );
  }

  const maxP = config?.MAX_PLAYERS ?? 3;
  const myJob = jobs.find((j) => j.id === job);

  return (
    <main className="page">
      {showTutorial && <Tutorial onClose={closeTutorial} jobs={jobs} config={config} />}

      <header className="topbar">
        <div className="logo">
          선생님 보스전 <small>교실 로비</small>
        </div>
        <div className="row">
          <span className="chip">
            {myJob?.icon} {name}
          </span>
          <button className="btn btn-ghost" onClick={() => setShowTutorial(true)}>
            📖 튜토리얼
          </button>
        </div>
      </header>

      <div className="lobby-grid">
        <section>
          <div className="board-frame">
            <canvas ref={canvasRef} width={W} height={H} />
          </div>
          <p className="hint">
            <span className="kbd">W</span> <span className="kbd">A</span> <span className="kbd">S</span>{' '}
            <span className="kbd">D</span> 로 교실을 돌아다닐 수 있어. 다른 친구들도 여기 보여.
          </p>
        </section>

        <aside className="side">
          <div className="panel">
            <h3 className="step">
              <b>1</b>직업 고르기
            </h3>
            <div className="job-grid">
              {jobs.map((j) => (
                <div key={j.id} className={`job-card${job === j.id ? ' on' : ''}`} style={cssVar(j.color)} onClick={() => pickJob(j.id)}>
                  <span className="ic">{j.icon}</span>
                  <span className="nm">{j.name}</span>
                  <span className="hp">♥ {j.hp}</span>
                </div>
              ))}
            </div>
            {myJob && <JobDetail j={myJob} />}
          </div>

          <div className="panel">
            <h3 className="step">
              <b>2</b>선생님 고르기
            </h3>
            {teachers.map((t) => (
              <div key={t.id} className={`list-card${selected === t.id ? ' on' : ''}`} style={cssVar(t.color)} onClick={() => setSelected(t.id)}>
                <span className="dot">{t.subject}</span>
                <div className="t">
                  <span style={{ color: t.color }}>{t.name}</span> <small className="muted">HP {t.hp}</small>
                  <div>{t.desc}</div>
                </div>
              </div>
            ))}
            <button className="btn btn-primary btn-lg btn-block" onClick={createParty} style={{ marginTop: 6 }}>
              이 선생님으로 파티 만들기
            </button>
          </div>

          <div className="panel">
            <h3 className="step">
              <b>3</b>열린 파티
            </h3>
            {parties.length === 0 && <div className="empty">아직 파티가 없어. 먼저 만들어봐!</div>}
            {parties.map((p) => (
              <div key={p.id} className="party-row">
                <span className="row">
                  <span style={{ color: p.color }}>{p.teacherName}</span>
                  <span className="muted">
                    {p.count}/{maxP}명
                  </span>
                  <span className={`badge${p.status === 'waiting' ? '' : ' busy'}`}>{p.status === 'waiting' ? '대기중' : '전투중'}</span>
                </span>
                <button className="btn" disabled={p.status !== 'waiting' || p.count >= maxP} onClick={() => go(p.id)}>
                  참가
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </main>
  );
}
