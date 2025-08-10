
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

const ROWS = 8, COLS = 8, TYPES = 5;
const GEMS = [ { img: "/cow.png" }, { emoji: "🟡" }, { emoji: "🟢" }, { emoji: "🔵" }, { emoji: "🟣" } ];
const TARGET = 500, MAX_MOVES = 30;

const CELL = { GEM: "gem", EMPTY: "empty", BLOCK: "block" };
const rand = (n) => Math.floor(Math.random() * n);
const key = (r, c) => `${r}-${c}`;
const adj = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

function makeGem(type){ return { kind: CELL.GEM, type, uid: Math.random().toString(36).slice(2) }; }
function clone(b){ return b.map(row => row.map(cell => (cell ? { ...cell } : cell))); }

function genBoard(){
  const b = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => makeGem(rand(TYPES))));
  for (let i = 0; i < 2; i++) {
    const m = findMatches(b);
    if (!m.size) break;
    applyMatches(b, m);
    collapse(b);
    refill(b);
  }
  return b;
}

function findMatches(b){
  const s = new Set();
  for (let r = 0; r < ROWS; r++) {
    let st = 0;
    for (let c = 1; c <= COLS; c++) {
      const same = c < COLS && b[r][c]?.kind === CELL.GEM && b[r][st]?.kind === CELL.GEM && b[r][c].type === b[r][st].type;
      if (!same) {
        const len = c - st;
        if (len >= 3 && b[r][st]?.kind === CELL.GEM) for (let k = st; k < c; k++) s.add(key(r, k));
        st = c;
      }
    }
  }
  for (let c = 0; c < COLS; c++) {
    let st = 0;
    for (let r = 1; r <= ROWS; r++) {
      const same = r < ROWS && b[r][c]?.kind === CELL.GEM && b[st][c]?.kind === CELL.GEM && b[r][c].type === b[st][c].type;
      if (!same) {
        const len = r - st;
        if (len >= 3 && b[st][c]?.kind === CELL.GEM) for (let k = st; k < r; k++) s.add(key(k, c));
        st = r;
      }
    }
  }
  return s;
}

function applyMatches(b, m){
  for (const pos of m) {
    const [r, c] = pos.split("-").map(Number);
    if (b[r][c]?.kind === CELL.GEM) b[r][c] = { kind: CELL.EMPTY };
  }
}

function collapse(b){
  for (let c = 0; c < COLS; c++) {
    let w = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const cell = b[r][c];
      if (cell?.kind === CELL.GEM) {
        b[w][c] = cell;
        if (w !== r) b[r][c] = { kind: CELL.EMPTY };
        w--;
      }
      if (cell?.kind === CELL.BLOCK) {
        b[r][c] = { ...cell };
        w = r - 1;
      }
    }
  }
}

function refill(b){
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!b[r][c] || b[r][c].kind === CELL.EMPTY) b[r][c] = makeGem(rand(TYPES));
    }
  }
}

export default function SimpleMatch3(){
  const [board, setBoard] = useState(null);
  const [sel, setSel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [moves, setMoves] = useState(MAX_MOVES);
  const [editMode, setEditMode] = useState(false);
  const [tileSize, setTileSize] = useState(64);

  // client-only board to avoid hydration mismatch
  useEffect(() => { setBoard(genBoard()); }, []);

  const reached = score >= TARGET;
  const gameOver = moves <= 0 || reached;

  const handleCell = async (r, c, e) => {
    if (editMode) return editCell(r, c, e);
    if (busy || gameOver || !board) return;
    const cur = { r, c };
    if (!sel) return setSel(cur);
    if (sel.r === r && sel.c === c) return setSel(null);
    if (!adj(sel, cur)) return setSel(cur);
    if (board[sel.r][sel.c]?.kind !== CELL.GEM || board[r][c]?.kind !== CELL.GEM) { setSel(null); return; }

    setBusy(true);
    const sw = clone(board);
    const tmp = sw[sel.r][sel.c];
    sw[sel.r][sel.c] = sw[r][c];
    sw[r][c] = tmp;

    const matches = findMatches(sw);
    if (!matches.size) { setSel(null); setBusy(false); return; }

    setMoves(m => m - 1);
    setBoard(sw);
    await resolveBoard(sw);
    setSel(null);
    setBusy(false);
  };

  function editCell(r, c, e){
    e?.preventDefault?.();
    if (!board) return;
    const next = clone(board);
    const cell = next[r][c];
    if (e?.type === "contextmenu") { next[r][c] = { kind: CELL.EMPTY }; setBoard(next); return; }
    if (e?.shiftKey) { next[r][c] = cell?.kind === CELL.BLOCK ? makeGem(rand(TYPES)) : { kind: CELL.BLOCK }; setBoard(next); return; }
    if (cell?.kind === CELL.GEM) next[r][c] = makeGem((cell.type + 1) % TYPES); else next[r][c] = makeGem(rand(TYPES));
    setBoard(next);
  }

  async function resolveBoard(b0){
    let b = clone(b0);
    let total = 0;
    while (true) {
      const m = findMatches(b);
      if (!m.size) break;
      total += m.size;
      applyMatches(b, m);
      setBoard(clone(b));
      await wait(120);
      collapse(b);
      setBoard(clone(b));
      await wait(120);
      refill(b);
      setBoard(clone(b));
      await wait(100);
    }
    if (total) {
      const gained = total * 10;
      setScore(s => { const ns = s + gained; if (ns > best) setBest(ns); return ns; });
    }
  }

  const reset = () => { setBoard(genBoard()); setSel(null); setBusy(false); setScore(0); setMoves(MAX_MOVES); };
  const onMint = () => { alert("Mint butonu placeholder. İstersen cüzdan/kontrat entegrasyonunu ekleyelim."); };

  const gridStyle = { gridTemplateColumns: `repeat(${COLS}, ${tileSize}px)`, gap: 6, justifyContent: "center" };

  if (!board) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-neutral-900 text-neutral-100 p-4">
        <div>Yükleniyor…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-neutral-900 text-neutral-100 p-4">
      <div className="w-full max-w-5xl grid md:grid-cols-[1fr_300px] gap-4">
        <div className="bg-neutral-800/70 rounded-2xl p-4 shadow-xl border border-neutral-700">
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-2xl font-bold">Basit Match‑3 (Animated)</h1>
            <button onClick={reset} className="px-3 py-2 rounded-xl bg-neutral-700 hover:bg-neutral-600">Sıfırla</button>
          </div>
          <div className="grid" style={gridStyle}>
            {board.map((row, r) => row.map((cell, c) => (
              <button
                key={key(r, c)}
                onClick={(e) => handleCell(r, c, e)}
                onContextMenu={(e) => handleCell(r, c, e)}
                className={`relative text-2xl flex items-center justify-center rounded-xl border transition bg-neutral-700 hover:scale-105 ${sel && sel.r===r && sel.c===c ? "border-white" : "border-neutral-600"}`}
                style={{ height: tileSize, width: tileSize }}
                aria-label={`cell-${r}-${c}`}
                title={editMode ? "Düzenle: Tık tip değiştir, Shift+Tık engel, Sağ tık boşalt" : "Oyna: Komşu taşı seç"}
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  {cell?.kind === CELL.GEM && (
                    <motion.div
                      key={cell.uid}
                      layout
                      initial={{ scale: 0.8, opacity: 0, y: -12 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      exit={{ scale: 0, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 400, damping: 22, mass: 0.6, duration: 0.15 }}
                      className="w-[80%] h-[80%] flex items-center justify-center"
                    >
                      {GEMS[cell.type]?.img ? (
                        <img src={GEMS[cell.type].img} alt="gem" className="w-full h-full object-contain" />
                      ) : (
                        <span>{GEMS[cell.type]?.emoji ?? ""}</span>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
                {cell?.kind === CELL.BLOCK && <span>🪨</span>}
              </button>
            )))}
          </div>
        </div>
        <aside className="bg-neutral-800/70 rounded-2xl p-4 shadow-xl border border-neutral-700">
          <div className="space-y-2">
            <div className="flex items-center justify-between"><span>Skor</span><strong>{score}</strong></div>
            <div className="flex items-center justify-between"><span>En iyi</span><strong>{best}</strong></div>
            <div className="flex items-center justify-between"><span>Hamle</span><strong>{moves}</strong></div>
            <div className="flex items-center justify-between"><span>Hedef</span><strong>{TARGET}</strong></div>
          </div>
          <hr className="my-4 border-neutral-700"/>
          <div className="space-y-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={editMode} onChange={(e) => setEditMode(e.target.checked)} />
              <span>Düzenleme modu</span>
            </label>
            <label className="block text-sm">
              Kare boyutu (px)
              <input
                type="number" min={32} max={96} value={tileSize}
                onChange={(e) => setTileSize(Number(e.target.value) || 64)}
                className="mt-1 w-full bg-neutral-700 border border-neutral-600 rounded-lg px-2 py-1"
              />
            </label>
          </div>
          <hr className="my-4 border-neutral-700"/>
          {reached ? (
            <button onClick={onMint} className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-semibold">Mint 🎉</button>
          ) : (
            <button disabled className="w-full py-3 rounded-xl bg-neutral-700 text-neutral-300">Mint için hedefe ulaş</button>
          )}
          {gameOver && !reached && (
            <p className="mt-3 text-sm text-neutral-300">Oyun bitti. Hedefe ulaşamadın. Yeniden dene!</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function wait(ms){ return new Promise(res => setTimeout(res, ms)); }
