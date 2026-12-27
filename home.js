// 홈 교실의 놀이. 빌더가 R 메뉴로 켠다: 미니게임, 보스 소환, PVP 상태, 딜리트. 홈에 있는 사람 모두가 같이 논다
const W = 800;
const H = 600;
const TOP = 175; // 사람이 걸어 다닐 수 있는 위쪽 끝
const R = 16;
const HP = 5;
const SAFE_X = 610; // 오른쪽 PVP 문 앞에는 다시 태어나지 않게
const FIGHT = { shotCd: 420, speed: 520, back: 2200, inv: 1500, touch: 700 };
const BOSS = { r: 44, hp: 60, hpEach: 40, speed: 75, chase: 105, cd: 1.6 };
const GAMES = {
  dodge: { name: '분필 피하기', how: '떨어지는 분필을 피해! 끝까지 남으면 승리', secs: 45 },
  stars: { name: '별 모으기', how: '별을 밟아서 모아! 제일 많이 모으면 승리', secs: 30 },
  tag: { name: '술래잡기', how: '술래에게 닿으면 내가 술래! 끝날 때 술래면 패배', secs: 40, min: 2 },
};
const READY = 3; // 미니게임 시작 전 준비(초)
const SHOW = 5; // 결과를 보여주는 시간(초)
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

module.exports = ({ jobFor, teacherOf, shownName }) => {
  const fresh = () => ({ pvp: false, boss: null, game: null, shots: [], ev: [], id: 0, was: false });
  let w = fresh();

  const canUse = (p) => !!p && p.job === 'builder' && jobFor('builder', p.name).id === 'builder';
  const enter = (p) => Object.assign(p, { hp: HP, dead: 0, inv: 0, ep: 0, aim: null, shotAt: 0, kills: 0, out: false, pts: 0 });
  const place = (p) => {
    p.x = rand(60, SAFE_X);
    p.y = rand(TOP + 40, H - 60);
    p.ep++;
  };
  const say = (text, sub = '', color = '#ffd84d') => w.ev.push(['say', text, sub, color]);

  // ---------- 메뉴 ----------
  function clear() {
    w = { ...fresh(), ev: w.ev, id: w.id, was: true };
  }
  function command(lobby, id, cmd, arg, now) {
    const p = lobby.get(id);
    if (!canUse(p) || now < (p.menuAt || 0)) return false;
    p.menuAt = now + 400;
    const people = [...lobby.values()];
    if (cmd === 'delete') {
      const b = w.boss;
      for (const q of people) Object.assign(q, { dead: 0, hp: HP, out: false });
      clear();
      w.ev.push(['del', Math.round(b ? b.x : W / 2), Math.round(b ? b.y : 380)]);
      say('딜리트!', '전부 지워졌다', '#4dff9a');
      return true;
    }
    if (cmd === 'boss') {
      const t = teacherOf(arg);
      if (!t || t.dummy) return false;
      if (w.game) w.game = null;
      const hp = BOSS.hp + BOSS.hpEach * people.length;
      w.boss = { id: t.id, name: t.name, color: t.color, x: 400, y: 250, tx: 400, ty: 300, hp, max: hp, cd: 2, n: 0 };
      w.ev.push(['boom', 400, 250]);
      say(`${t.name} 등장!`, w.pvp ? '모두를 공격한다!' : 'PVP 상태를 켜면 싸울 수 있다', t.color);
      return true;
    }
    if (cmd === 'pvp') {
      w.pvp = !w.pvp;
      w.game = null;
      w.shots = [];
      for (const q of people) Object.assign(q, { hp: HP, dead: 0, kills: 0, out: false, inv: now + 2000 });
      if (w.boss) w.boss.hp = w.boss.max;
      say(w.pvp ? 'PVP 상태!' : 'PVP 끝', w.pvp ? '서로 싸워라! 쓰러져도 계속 다시 나온다' : '다시 평화로운 교실', w.pvp ? '#e8475f' : '#3dbf6e');
      return true;
    }
    if (cmd === 'game' && Object.hasOwn(GAMES, arg)) {
      const g = GAMES[arg];
      if (people.length < (g.min || 1)) {
        w.ev.push(['no', id, `${g.name}는 ${g.min}명부터 할 수 있어`]);
        return false;
      }
      w.pvp = false;
      w.boss = null;
      w.shots = [];
      for (const q of people) Object.assign(q, { hp: HP, dead: 0, out: false, pts: 0 });
      w.game = { k: arg, t: -READY, left: g.secs, next: 0, stars: [], it: arg === 'tag' ? people[Math.floor(Math.random() * people.length)].id : '', tagAt: 0, end: '', over: 0 };
      say(g.name, g.how, '#4cc9f0');
      return true;
    }
    return false;
  }

  // ---------- PVP ----------
  function hurt(p, dmg, by, lobby, now) {
    if (!w.pvp || p.dead || now < p.inv) return false;
    p.hp -= dmg;
    w.ev.push(['hit', p.id, Math.round(p.x), Math.round(p.y), dmg]);
    if (p.hp > 0) return true;
    p.hp = 0;
    p.dead = now + FIGHT.back;
    const q = lobby.get(by);
    if (q && q !== p) q.kills++;
    w.ev.push(['ko', p.id, Math.round(p.x), Math.round(p.y), q ? shownName(q.name) : by === 'boss' && w.boss ? w.boss.name : '', shownName(p.name)]);
    return true;
  }
  function hurtBoss(dmg) {
    const b = w.boss;
    if (!b || !w.pvp) return;
    b.hp -= dmg;
    w.ev.push(['bhit', Math.round(b.x + rand(-20, 20)), Math.round(b.y - 30), dmg]);
    if (b.hp > 0) return;
    w.ev.push(['win', Math.round(b.x), Math.round(b.y)]);
    say(`${b.name}을 쓰러뜨렸다!`, '', '#3dbf6e');
    w.boss = null;
    w.shots = w.shots.filter((s) => s.by !== 'boss');
  }
  const shoot = (by, x, y, a, o = {}) =>
    w.shots.length < 400 && w.shots.push({ id: ++w.id, by, x: x + Math.cos(a) * 22, y: y + Math.sin(a) * 22, vx: Math.cos(a) * (o.speed || FIGHT.speed), vy: Math.sin(a) * (o.speed || FIGHT.speed), r: o.r || 7, dmg: o.dmg || 1, job: o.job || '', life: o.life || 1.6 });
  // 홈 스킬이 PVP 에서 하는 일. 직업 스킬의 종류만 보고 단순하게
  function skill(lobby, p, key, ang, now) {
    if (!w.pvp || p.dead) return;
    const j = jobFor(p.job, p.name);
    const { type } = key === 'r' ? j.ult : j[key];
    const o = { job: p.job };
    if (type === 'spread') for (let i = -2; i <= 2; i++) shoot(p.id, p.x, p.y, ang + i * 0.16, o);
    else if (type === 'laser' || type === 'beam') {
      for (const q of lobby.values()) if (q !== p && onRay(p, ang, q, 26)) hurt(q, 2, p.id, lobby, now);
      if (w.boss && onRay(p, ang, w.boss, BOSS.r + 12)) hurtBoss(key === 'r' ? 12 : 5);
    } else if (['heal', 'rally'].includes(type)) p.hp = Math.min(HP, p.hp + 2);
    else if (['guard', 'shield', 'barrier', 'fortress', 'timeStop'].includes(type)) p.inv = Math.max(p.inv, now + 1500);
    else if (key === 'r') for (let i = 0; i < 14; i++) shoot(p.id, p.x, p.y, (i / 14) * Math.PI * 2, o);
    else if (!['haste', 'rapid'].includes(type)) shoot(p.id, p.x, p.y, ang, { ...o, r: 15, dmg: 2, speed: 430 });
  }
  const onRay = (p, a, q, r) => {
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    return dx * Math.cos(a) + dy * Math.sin(a) > 0 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < r;
  };

  function stepBoss(lobby, dt, now) {
    const b = w.boss;
    const foes = w.pvp ? [...lobby.values()].filter((p) => !p.dead) : [];
    const near = foes.sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
    if (near) [b.tx, b.ty] = [near.x, near.y];
    else if (Math.hypot(b.tx - b.x, b.ty - b.y) < 12) [b.tx, b.ty] = [rand(70, 660), rand(230, 520)];
    const d = Math.hypot(b.tx - b.x, b.ty - b.y);
    const sp = near ? BOSS.chase : BOSS.speed;
    if (d > (near ? 60 : 4)) {
      b.x = clamp(b.x + ((b.tx - b.x) / d) * sp * dt, 50, W - 50);
      b.y = clamp(b.y + ((b.ty - b.y) / d) * sp * dt, TOP + 20, H - 50);
    }
    if (!near) return;
    for (const p of foes)
      if (Math.hypot(p.x - b.x, p.y - b.y) < BOSS.r + R && now > (p.touchAt || 0)) {
        p.touchAt = now + FIGHT.touch;
        hurt(p, 1, 'boss', lobby, now);
      }
    b.cd -= dt;
    if (b.cd > 0) return;
    b.cd = BOSS.cd;
    const a = Math.atan2(near.y - b.y, near.x - b.x);
    const o = { speed: 210, r: 9, life: 4 };
    if (++b.n % 3) for (let i = -2; i <= 2; i++) shoot('boss', b.x, b.y, a + i * 0.24, o);
    else for (let i = 0; i < 16; i++) shoot('boss', b.x, b.y, a + (i / 16) * Math.PI * 2, { ...o, speed: 160 });
  }
  function stepShots(lobby, dt, now) {
    for (const s of w.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.x < 6 || s.x > W - 6 || s.y < 130 || s.y > H - 6) s.life = 0;
      if (s.life <= 0) continue;
      const b = w.boss;
      if (s.by !== 'boss' && b && Math.hypot(b.x - s.x, b.y - s.y) < BOSS.r + s.r) {
        s.life = 0;
        hurtBoss(s.dmg);
        continue;
      }
      for (const p of lobby.values())
        if (p.id !== s.by && !p.dead && Math.hypot(p.x - s.x, p.y - s.y) < R + s.r) {
          s.life = 0;
          hurt(p, s.dmg, s.by, lobby, now);
          break;
        }
    }
    w.shots = w.shots.filter((s) => s.life > 0);
  }

  // ---------- 미니게임 ----------
  function finish(names, sub) {
    w.game.over = SHOW;
    w.game.stars = [];
    w.shots = [];
    say(names ? `${names} 승리!` : '끝!', sub, '#ffd84d');
    w.ev.push(['win', 400, 330]);
  }
  function stepGame(lobby, dt, now) {
    const g = w.game;
    const spec = GAMES[g.k];
    const people = [...lobby.values()];
    if (g.over > 0) {
      g.over -= dt;
      if (g.over <= 0) {
        w.game = null;
        for (const p of people) p.out = false;
      }
      return;
    }
    g.t += dt;
    if (g.t < 0) return;
    g.left = Math.max(0, spec.secs - g.t);
    const names = (list) => list.slice(0, 3).map((p) => shownName(p.name)).join(', ');
    if (g.k === 'dodge') {
      g.next -= dt;
      if (g.next <= 0) {
        g.next = Math.max(0.07, 0.34 - g.t * 0.0065);
        const aimed = people.filter((p) => !p.out);
        const x = aimed.length && Math.random() < 0.3 ? aimed[Math.floor(Math.random() * aimed.length)].x : rand(20, W - 20);
        w.shots.push({ id: ++w.id, by: 'chalk', x, y: 135, vx: rand(-45, 45), vy: rand(170, 240) + g.t * 4, r: 9, dmg: 1, job: '', life: 6 });
      }
      for (const s of w.shots) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.y > H - 4) s.life = 0;
        for (const p of people)
          if (!p.out && Math.hypot(p.x - s.x, p.y - s.y) < R * 0.75 + s.r) {
            p.out = true;
            p.pts = Math.round(g.t);
            w.ev.push(['ko', p.id, Math.round(p.x), Math.round(p.y), '분필', shownName(p.name)]);
          }
      }
      w.shots = w.shots.filter((s) => s.life > 0);
      const live = people.filter((p) => !p.out);
      const many = people.length > 1;
      if (g.left <= 0) finish(names(live), `${spec.secs}초를 버텼다!`);
      else if (!live.length || (many && live.length === 1)) finish(many ? names(live) : '', `${Math.round(g.t)}초 버텼다`);
    } else if (g.k === 'stars') {
      g.next -= dt;
      if (g.next <= 0 && g.stars.length < 6 + people.length * 2) {
        g.next = 0.35;
        g.stars.push({ id: ++w.id, x: rand(40, SAFE_X + 30), y: rand(TOP + 15, H - 100), big: Math.random() < 0.12 });
      }
      for (const p of people)
        g.stars = g.stars.filter((s) => {
          if (Math.hypot(p.x - s.x, p.y - s.y) > R + (s.big ? 24 : 16)) return true;
          p.pts += s.big ? 3 : 1;
          w.ev.push(['star', p.id, Math.round(s.x), Math.round(s.y), s.big ? 3 : 1]);
          return false;
        });
      if (g.left <= 0) {
        const best = Math.max(...people.map((p) => p.pts), 0);
        finish(names(people.filter((p) => p.pts === best && best > 0)), `별 ${best}개`);
      }
    } else {
      const it = lobby.get(g.it) || people[0];
      if (!it) return void (w.game = null);
      g.it = it.id;
      if (now > g.tagAt) {
        const q = people.find((p) => p !== it && Math.hypot(p.x - it.x, p.y - it.y) < R * 2 + 6);
        if (q) {
          g.it = q.id;
          g.tagAt = now + 1200;
          w.ev.push(['tag', q.id, Math.round(q.x), Math.round(q.y)]);
        }
      }
      if (g.left <= 0) finish(names(people.filter((p) => p.id !== g.it)), `마지막 술래: ${shownName(lobby.get(g.it).name)}`);
    }
  }

  function update(lobby, now, dt) {
    if (!lobby.size) {
      if (w.pvp || w.boss || w.game) w = fresh();
      return;
    }
    if (w.game) return stepGame(lobby, dt, now);
    if (w.pvp)
      for (const p of lobby.values()) {
        if (p.dead && now >= p.dead) {
          Object.assign(p, { dead: 0, hp: HP, inv: now + FIGHT.inv });
          place(p);
        }
        if (!p.dead && p.aim != null && now - p.shotAt >= FIGHT.shotCd) {
          p.shotAt = now;
          shoot(p.id, p.x, p.y, p.aim, { job: p.job });
        }
      }
    if (w.boss) stepBoss(lobby, dt, now);
    if (w.shots.length) stepShots(lobby, dt, now);
  }

  // 화면에 보낼 것. 아무 일도 없으면 null (방금 끝났을 때는 한 번 더 보내서 지운다)
  function view() {
    const on = w.pvp || !!w.boss || !!w.game || w.ev.length > 0;
    if (!on && !w.was) return null;
    w.was = on;
    const g = w.game;
    const b = w.boss;
    const out = {
      pvp: w.pvp,
      boss: b && { id: b.id, name: b.name, color: b.color, x: Math.round(b.x), y: Math.round(b.y), hp: b.hp / b.max },
      game: g && { k: g.k, name: GAMES[g.k].name, ready: g.t < 0 ? Math.ceil(-g.t) : 0, left: Math.ceil(g.left), it: g.it, over: g.over > 0, stars: g.stars.map((s) => [Math.round(s.x), Math.round(s.y), s.big ? 1 : 0, s.id]) },
      shots: w.shots.map((s) => [Math.round(s.x), Math.round(s.y), Math.round(s.vx), Math.round(s.vy), s.r, s.by === 'boss' ? 1 : s.by === 'chalk' ? 2 : 0, s.job, s.by]),
      ev: w.ev,
    };
    w.ev = [];
    return out;
  }
  // 사람마다 덧붙일 것
  const extra = (p, now) => ({
    ep: p.ep || undefined,
    hp: w.pvp ? p.hp : undefined,
    dead: w.pvp && p.dead ? Math.max(1, p.dead - now) : undefined,
    inv: w.pvp && now < p.inv ? 1 : undefined,
    out: (w.game && p.out) || undefined,
    pts: w.pvp ? p.kills : w.game && w.game.k === 'stars' ? p.pts : undefined,
  });
  // 미니게임 도중에 들어온 사람은 구경 (별 모으기, 술래잡기는 같이)
  const join = (p) => {
    enter(p);
    if (w.game && w.game.k === 'dodge') p.out = true;
    w.was = true;
  };
  return { join, command, skill, update, view, extra, canUse, max: HP };
};
