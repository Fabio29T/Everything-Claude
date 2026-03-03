#!/usr/bin/env node
const { readStdin } = require('./adapter');
readStdin().then(raw => {
  try {
    const input = JSON.parse(raw);
    const cmd = input.command || '';

    // 1. Block dev server outside tmux (allow tmux launcher commands that wrap the dev server)
    // Quote-aware split: only split on &&, ||, ; that are outside quotes
    const devRe = /(npm run dev\b|pnpm( run)? dev\b|yarn dev\b|bun run dev\b)/;
    const tmuxDevRe = /^\s*tmux\b.*\b(new|new-session|new-window|split-window)\b.*(npm run dev\b|pnpm( run)? dev\b|yarn dev\b|bun run dev\b)/;
    const splitQuoteAware = (s) => {
      const segs = []; let cur = '', sq = false, dq = false;
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === "'" && !dq) { sq = !sq; cur += c; continue; }
        if (c === '"' && !sq) { dq = !dq; cur += c; continue; }
        if (!sq && !dq && (c === ';' || (c === '&' && s[i+1] === '&') || (c === '|' && s[i+1] === '|') || (c === '&' && s[i+1] !== '&'))) {
          segs.push(cur.trim()); cur = ''; if ((c === '&' && s[i+1] === '&') || (c === '|' && s[i+1] === '|')) i++; continue;
        }
        cur += c;
      }
      if (cur.trim()) segs.push(cur.trim());
      return segs;
    };
    const segments = splitQuoteAware(cmd);
    const hasDirectDev = segments.some(seg => devRe.test(seg) && !tmuxDevRe.test(seg));
    if (process.platform !== 'win32' && hasDirectDev) {
      console.error('[ECC] BLOCKED: Dev server must run in tmux for log access');
      console.error('[ECC] Use: tmux new-session -d -s dev "npm run dev"');
      process.exit(2);
    }

    // 2. Tmux reminder for long-running commands
    if (process.platform !== 'win32' && !process.env.TMUX &&
        /(npm (install|test)|pnpm (install|test)|yarn (install|test)?|bun (install|test)|cargo build|make\b|docker\b|pytest|vitest|playwright)/.test(cmd)) {
      console.error('[ECC] Consider running in tmux for session persistence');
    }

    // 3. Git push review reminder
    if (/git push/.test(cmd)) {
      console.error('[ECC] Review changes before push: git diff origin/main...HEAD');
    }
  } catch {}
  process.stdout.write(raw);
}).catch(() => process.exit(0));
