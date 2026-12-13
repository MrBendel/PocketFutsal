// How the RPG's progression plays out in Futnet (2026-12-02): CPU opponents on three
// tiers, against your side played by a bot as a weak, an average or a strong person
// would (src/play_ai.c, ai_skill), at each of your stat levels. Each cell plays bot
// points for a while on a few seeds (the score kept at 0-0 so the match never ends)
// and reports the share of points you win, and from it the chance you'd take a set
// (first to 11 by two, 15 caps it).
//
//   node tools/progression.mjs                       the whole grid (the ROM built first)
//   FRAMES=30000 SEEDS=1,2,3 node tools/progression.mjs
//   LEVELS=1,4,8 SKILLS=strong PROFILES=hard node tools/progression.mjs
//
// The profiles here are proposals, measured before anything in the game changes: the
// title's Casual / Normal / Expert (fn_pace) and the league's divisions still set only
// the CPU's Power. Results: build/progression.json and a table on stdout.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(HERE), '..');

// The CPU's tiers. pace is fn_pace (moving its Power two levels down or up, its serve on
// fire and how often it goes for its ring); the levels are its Speed, Control, Power (1-8;
// 4 is the old fixed tuning, and the CPU keeps its own handicaps on top: 2 SUB a frame
// slower, 4 more charge to meet fire).
export const PROFILES = {
  easy:   { pace: 0, speed: 3, control: 3, power: 4, note: 'Div 3: slow, mishits under pressure, drives at Power 2' },
  medium: { pace: 1, speed: 4, control: 4, power: 4, note: 'Div 2: the old Normal' },
  hard:   { pace: 2, speed: 6, control: 6, power: 5, note: 'Div 1 / Premier: quick, steady, drives at Power 7' },
  // At your level, as the title's playtest level sets it (2026-12-03).
  matched: { pace: 1, same: true, note: 'the CPU at your level' },
  // The title's Futnet difficulties as played there: the CPU at your level, by fn_pace.
  casual: { pace: 0, same: true, note: 'Casual, the CPU at your level' },
  normal: { pace: 1, same: true, note: 'Normal (as matched)' },
  expert: { pace: 2, same: true, note: 'Expert, the CPU at your level' },
};
// Your side's bot, as a person: ai_skill in src/play_ai.c.
export const SKILLS = { weak: 1, average: 2, strong: 3 };
// Which of your stats take the level (the rest at 4): STATS=power,control,speed (all).
const STATS = (process.env.STATS || 'speed,control,power').split(',');
const REASON = ['winner', 'net', 'out', 'bounce', 'touches', 'fault'];

/** One cell: points played with these settings; returns what happened. */
async function runCell({ profile, skill, level, frames, seeds }) {
  const { bootToTitle, startGame, at } = await import(pathToFileURL(path.join(ROOT, 'tests', 'helpers.mjs')).href);
  const p = PROFILES[profile];
  const out = { profile, skill, level, stats: STATS, won: 0, lost: 0, frames: 0, touches: [], slams: [0, 0], how: {} };
  const lv = (k, cpu) => [STATS.includes(k) ? level : 4, p.same ? level : cpu];
  for (const seed of seeds) {
    const t = bootToTitle();
    t.writeBytes(t.symbols.addr('pl_speed_lv'), lv('speed', p.speed));
    t.writeBytes(t.symbols.addr('pl_control_lv'), lv('control', p.control));
    t.writeBytes(t.symbols.addr('pl_power_lv'), lv('power', p.power));
    t.write8(t.symbols.addr('fn_pace'), p.pace);
    t.write8(t.symbols.addr('ai_skill'), SKILLS[skill]);
    const emu = startGame(t, seed);
    emu.write8(emu.symbols.addr('you_ai'), 1);
    const sc = emu.symbols.addr('score');
    let touches = 0;
    for (let f = 0; f < frames && emu.v('game_state') === 1; f++) {
      if (!emu.v('goal_timer')) { emu.write8(sc, 0); emu.write8(sc + 1, 0); }
      const g0 = emu.v('goal_timer'), sp0 = emu.v('ball_special'), sh = at(emu, 'pl_shots', 0) + at(emu, 'pl_shots', 1);
      emu.idle(1);
      touches += at(emu, 'pl_shots', 0) + at(emu, 'pl_shots', 1) - sh;
      if (!sp0 && emu.v('ball_special')) out.slams[emu.v('last_touch')]++;
      if (!g0 && emu.v('goal_timer')) {
        const cpu = emu.v('last_scorer') === 1;
        cpu ? out.lost++ : out.won++;
        const k = `${cpu ? 'lost' : 'won'}: ${emu.v('last_touch') ? 'CPU' : 'you'} ${REASON[emu.v('point_reason')]}`;
        out.how[k] = (out.how[k] || 0) + 1;
        out.touches.push(touches);
        touches = 0;
      }
      out.frames++;
    }
  }
  return out;
}

/** The chance of taking a set (first to 11, by two, 15 caps it) winning each point with p. */
export function setChance(p) {
  const memo = new Map();
  const go = (a, b) => {
    if (a >= 15 || (a >= 11 && a >= b + 2)) return 1;
    if (b >= 15 || (b >= 11 && b >= a + 2)) return 0;
    const k = a * 32 + b;
    if (!memo.has(k)) memo.set(k, p * go(a + 1, b) + (1 - p) * go(a, b + 1));
    return memo.get(k);
  };
  return go(0, 0);
}

const list = (env, all) => (process.env[env] ? process.env[env].split(',') : all);

async function main() {
  if (process.argv[2] === '--cell') {
    process.stdout.write(JSON.stringify(await runCell(JSON.parse(process.argv[3]))));
    return;
  }
  const frames = +(process.env.FRAMES || 20000);
  const seeds = list('SEEDS', ['11', '4242']).map(Number);
  const levels = list('LEVELS', ['1', '2', '4', '6', '8']).map(Number);
  const cells = [];
  for (const profile of list('PROFILES', Object.keys(PROFILES)))
    for (const skill of list('SKILLS', Object.keys(SKILLS)))
      for (const level of levels) cells.push({ profile, skill, level, frames, seeds });
  const jobs = Math.max(1, Math.min(cells.length, os.cpus().length - 2));
  console.error(`${cells.length} cells, ${frames} frames x ${seeds.length} seeds each, ${jobs} at a time`);
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < cells.length) {
      const cell = cells[next++];
      const r = await new Promise((resolve, reject) => {
        const c = spawn(process.execPath, [HERE, '--cell', JSON.stringify(cell)], { stdio: ['ignore', 'pipe', 'inherit'] });
        let s = '';
        c.stdout.on('data', (d) => (s += d));
        c.on('close', (code) => (code ? reject(new Error(`cell ${JSON.stringify(cell)}: exit ${code}`)) : resolve(JSON.parse(s))));
      });
      results.push(r);
      console.error(`  ${r.profile} ${r.skill} L${r.level}: ${r.won}-${r.lost}`);
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'build', 'progression.json'), JSON.stringify(results, null, 1));
  // The table: a row a profile and skill, a column a level: point share, set chance.
  const find = (p, s, l) => results.find((r) => r.profile === p && r.skill === s && r.level === l);
  console.log(`| CPU | you play | ${levels.map((l) => `L${l}`).join(' | ')} |`);
  console.log(`| --- | --- | ${levels.map(() => '---').join(' | ')} |`);
  for (const p of list('PROFILES', Object.keys(PROFILES)))
    for (const s of list('SKILLS', Object.keys(SKILLS))) {
      const row = levels.map((l) => {
        const r = find(p, s, l), n = r.won + r.lost;
        if (!n) return '-';
        const q = r.won / n;
        return `${Math.round(q * 100)}% / ${Math.round(setChance(q) * 100)}%`;
      });
      console.log(`| ${p} | ${s} | ${row.join(' | ')} |`);
    }
  const t = results.flatMap((r) => r.touches).sort((a, b) => a - b);
  console.log(`\npoints ${t.length}, touches a point: median ${t[t.length >> 1]}, 90th ${t[Math.floor(t.length * 0.9)]}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
