'use client';
// 빌더의 코드 창 (R). 파이썬 프롬프트처럼 한 줄 치고 Enter 로 실행한다. 닫는 키는 Ctrl+X 하나뿐이고 나머지는 전부 글자로 들어간다
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import type { Socket } from 'socket.io-client';
import Script, { type Hint, type Schema } from '@/shared/script';

type Row = { k: 'in' | 'out' | 'err' | 'tip'; text: string };
export type CodeOut = (text: string, bad: boolean) => void;

function Paint({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => (
        <span key={i}>
          {i > 0 && '\n'}
          {Script.lex(line, true).map(([k, v], j) => (
            <span key={j} className={'c-' + k}>
              {v}
            </span>
          ))}
        </span>
      ))}
    </>
  );
}

// 창을 닫았다 열어도 남아 있는 것. 새 판이 시작되면 저번 판 코드는 전부 지운다
const memory: { rows: Row[]; past: string[]; game: number } = { rows: [], past: [], game: -1 };

export default function CodePane({ socket, outRef, jobs, game, boss, onClose }: { boss: boolean; game: number; socket: Socket; outRef: RefObject<CodeOut | null>; jobs: number; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => {
    if (memory.game !== game) Object.assign(memory, { rows: [], past: [], game });
    return memory.rows;
  });
  const [text, setText] = useState('');
  const [caret, setCaret] = useState(0);
  const [schema, setSchema] = useState<Schema>({});
  const [pick, setPick] = useState(-1); // 화살표로 고른 추천. -1 이면 아직 안 고름
  const [hide, setHide] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const edit = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const past = useRef({ at: memory.past.length });
  const want = useRef<number | null>(null); // 글을 바꾼 뒤 커서를 둘 자리

  const add = useCallback((r: Row) => setRows((q) => (memory.rows = [...q, r].slice(-200))), []);
  const refresh = useCallback(() => socket.emit('codeInfo', (s: Schema | null) => s && setSchema(s)), [socket]);

  useEffect(() => {
    socket.emit('codeOpen', true);
    refresh();
    const t = setInterval(refresh, 1000);
    area.current?.focus();
    return () => {
      clearInterval(t);
      socket.emit('codeOpen', false);
    };
  }, [socket, refresh]);
  useEffect(() => {
    outRef.current = (t, bad) => add({ k: bad ? 'err' : 'out', text: t });
    return () => {
      outRef.current = null;
    };
  }, [outRef, add]);
  useLayoutEffect(() => {
    log.current?.scrollTo(0, 1e6);
  }, [rows, text]);
  useLayoutEffect(() => {
    if (want.current === null) return;
    area.current?.setSelectionRange(want.current, want.current);
    want.current = null;
  }, [text]);
  // 커서가 있는 줄이 늘 보이게. 입력 칸은 안에서 스크롤하지 않고 바깥(cp-edit)만 스크롤한다
  useLayoutEffect(() => {
    const [t, box] = [area.current, edit.current];
    if (!t || !box) return;
    t.scrollTop = t.scrollLeft = 0;
    const before = text.slice(0, caret).split('\n');
    const h = t.offsetHeight / text.split('\n').length;
    const y = (before.length - 1) * h;
    if (y < box.scrollTop) box.scrollTop = y;
    else if (y + h + 12 > box.scrollTop + box.clientHeight) box.scrollTop = y + h + 12 - box.clientHeight;
    if (before[before.length - 1].length < 12) box.scrollLeft = 0;
  }, [text, caret]);

  const hints: Hint[] = hide ? [] : Script.complete(text.slice(0, caret), schema);
  const sel = Math.min(pick, hints.length - 1);
  useLayoutEffect(() => {
    list.current?.children[Math.max(0, sel)]?.scrollIntoView({ block: 'nearest' });
  }, [sel, text]);

  const put = (value: string, at: number) => {
    want.current = at;
    setText(value);
    setCaret(at);
    setPick(-1);
    setHide(false);
  };
  const accept = (h: Hint) => {
    const a = caret - h.del;
    const pad = /^ */.exec(text.slice(0, a).split('\n').pop() || '')![0];
    const ins = h.put.replace('\n', '\n' + pad);
    put(text.slice(0, a) + ins + text.slice(caret), a + ins.length);
    area.current?.focus();
  };
  const send = () => {
    const code = text.replace(/\s+$/, '');
    if (!code.trim()) return put('', 0);
    add({ k: 'in', text: code });
    if (memory.past[memory.past.length - 1] !== code) memory.past = [...memory.past, code].slice(-50);
    past.current.at = memory.past.length;
    if (code.trim() === 'clear()') setRows((memory.rows = []));
    else socket.emit('code', code);
    put('', 0);
    setTimeout(refresh, 180);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return; // 한글을 조합하는 중
    const stop = () => e.preventDefault();
    if (e.key === 'Tab') {
      stop();
      if (hints.length) accept(hints[Math.max(0, sel)]);
      else put(text.slice(0, caret) + '    ' + text.slice(caret), caret + 4);
    } else if (e.key === 'Enter') {
      stop();
      if (sel >= 0) return accept(hints[sel]);
      const before = text.slice(0, caret);
      const line = before.split('\n').pop() || '';
      const pad = /^ */.exec(line)![0];
      // 파이썬처럼: 콜론으로 끝나면 이어 쓰고, 여러 줄이면 빈 줄에서 Enter 를 쳐야 실행
      // 여는 { 가 남았거나 함수 첫 줄이면 아직 덜 쓴 것
      const plain = text.replace(/"[^"\n]*"|'[^'\n]*'|#.*/g, '');
      const left = plain.split('{').length - plain.split('}').length;
      const open = plain.split('[').length > plain.split(']').length; // 리스트를 덜 닫았다
      const head = !text.includes('\n') && !text.includes('{') && /^(?:export +)?(def|function|skill) +[^("]+(\([^)]*\))?\s*$/.test(line);
      if (open) put(before + '\n' + pad + text.slice(caret), caret + 1 + pad.length);
      else if (left > 0 || (left === 0 && /\}\s*$/.test(plain) && caret === text.length)) {
        if (!left) return send();
        const more = /\{\s*$/.test(line) ? '    ' : '';
        put(before + '\n' + pad + more + text.slice(caret), caret + 1 + pad.length + more.length);
      } else if (head || /:\s*(#.*)?$/.test(line)) put(before + '\n' + pad + '    ' + text.slice(caret), caret + 1 + pad.length + 4);
      else if (e.shiftKey || (text.includes('\n') && line.trim())) put(before + '\n' + pad + text.slice(caret), caret + 1 + pad.length);
      else send();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.shiftKey) {
      const d = e.key === 'ArrowDown' ? 1 : -1;
      const old = past.current;
      if ((!text || memory.past[old.at] === text) && memory.past.length && (d < 0 || old.at < memory.past.length) && sel < 0) {
        // 빈 칸이거나 지난 코드를 보는 중이면 지난 코드 넘기기
        stop();
        old.at = Math.max(0, Math.min(memory.past.length, old.at + d));
        const q = memory.past[old.at] || '';
        put(q, q.length);
        setHide(true);
      } else if (hints.length && !(text.includes('\n') && sel < 0 && d < 0)) {
        stop();
        setPick(Math.max(-1, Math.min(hints.length - 1, sel + d)));
      }
    } else if (e.key === 'Escape') setHide(true);
    else if (e.key === 'Backspace' && caret === area.current?.selectionEnd && /(^|\n) +$/.test(text.slice(0, caret))) {
      // 들여쓰기는 4칸씩 지운다
      stop();
      const n = ((/ +$/.exec(text.slice(0, caret))![0].length - 1) % 4) + 1;
      put(text.slice(0, caret - n) + text.slice(caret), caret - n);
    }
  };

  const lines = text.split('\n').length;
  return (
    <aside className="codepane" onMouseDown={(e) => e.target !== area.current && !(e.target as HTMLElement).closest('.cp-log') && (e.preventDefault(), area.current?.focus())}>
      <header>
        <b>builder.py</b>
        {jobs > 0 && (
          <button
            onClick={() => {
              add({ k: 'in', text: 'stop()' });
              socket.emit('code', 'stop()');
            }}
          >
            ■ {jobs}개 실행 중
          </button>
        )}
        <button onClick={onClose}>Ctrl+X 닫기</button>
      </header>
      <div className="cp-log" ref={log}>
        {!rows.length && (
          <div className="r-tip">
            게임 데이터를 직접 바꾸는 창이에요. 아래 추천에서 ↓ 로 고르고 Tab 을 누르면 써져요.
            {'\n'}예: me.hp = 100{'\n'}모르겠으면 help()
          </div>
        )}
        {rows.map((r, i) => (
          <div key={i} className={'r-' + r.k}>
            {r.k === 'in' ? (
              <>
                {r.text.split('\n').map((l, j) => (
                  <div key={j}>
                    <i>{j ? '... ' : '>>> '}</i>
                    <Paint text={l} />
                  </div>
                ))}
              </>
            ) : (
              r.text
            )}
          </div>
        ))}
      </div>
      <div className="cp-edit" ref={edit}>
        <pre className="cp-mark">{Array.from({ length: lines }, (_, i) => (i ? '...' : '>>>')).join('\n')}</pre>
        <div className="cp-text">
          <pre aria-hidden>
            <Paint text={text} />
            {'\u200b'}
          </pre>
          <textarea
            ref={area}
            value={text}
            rows={lines}
            maxLength={3000}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            aria-label="코드"
            onChange={(e) => {
              setText(e.target.value);
              setCaret(e.target.selectionEnd);
              setPick(-1);
              setHide(false);
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionEnd)}
            onKeyDown={onKey}
          />
        </div>
      </div>
      {lines > 1 && (
        <button className="cp-run" onMouseDown={(e) => e.preventDefault()} onClick={send}>
          ▶ 저장하고 실행 <small>빈 줄에서 Enter</small>
        </button>
      )}
      <ul className="cp-hints" ref={list}>
        {hints.map((h, i) => (
          <li key={h.name + i} className={i === Math.max(0, sel) ? (sel >= 0 ? 'on pick' : 'on') : ''} onMouseDown={(e) => (e.preventDefault(), accept(h))}>
            <code>{h.name}</code>
            <span>{h.d}</span>
            {h.v !== undefined && <em>{typeof h.v === 'number' ? h.v.toLocaleString() : Script.show(h.v)}</em>}
          </li>
        ))}
      </ul>
      <footer>Tab 추천 넣기 · Enter 실행 · ↑ 지난 코드 · {boss ? '버그가 나면 닫혀요' : '여는 동안 무적'}</footer>
    </aside>
  );
}
