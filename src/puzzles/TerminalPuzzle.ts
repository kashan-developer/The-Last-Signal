import { Puzzle, type PuzzleEnv } from './PuzzleBase';
import { h } from '../utils/dom';

export interface TermFile { name: string; content: string; locked?: boolean; onRead?: () => void; }
export interface TermSpec { host: string; user: string; password: string; files: TermFile[]; motd: string; goalFile: string; }

/** Pure command interpreter (exported for tests). Returns output text and whether the goal was reached. */
export class TerminalShell {
  loggedIn = false;
  constructor(public spec: TermSpec) {}
  run(line: string): { out: string; goal: boolean } {
    const [cmd, ...args] = line.trim().split(/\s+/);
    const arg = args.join(' ');
    const f = (n: string) => this.spec.files.find((x) => x.name.toLowerCase() === n.toLowerCase());
    switch ((cmd ?? '').toLowerCase()) {
      case '': return { out: '', goal: false };
      case 'help': return { out: 'Commands: ls, cat <file>, login <password>, whoami, clear', goal: false };
      case 'whoami': return { out: this.loggedIn ? `${this.spec.user} (clearance: DIRECTOR)` : 'guest (clearance: NONE)', goal: false };
      case 'ls': return { out: this.spec.files.map((x) => `${x.locked && !this.loggedIn ? '[locked] ' : '         '}${x.name}`).join('\n'), goal: false };
      case 'cat': case 'open': case 'read': {
        const file = f(arg); if (!file) return { out: `cat: ${arg || '?'}: no such file`, goal: false };
        if (file.locked && !this.loggedIn) return { out: `cat: ${file.name}: permission denied — login required`, goal: false };
        file.onRead?.();
        return { out: file.content, goal: file.name === this.spec.goalFile };
      }
      case 'login': {
        if (arg.toLowerCase() === this.spec.password.toLowerCase()) { this.loggedIn = true; return { out: `Welcome back, ${this.spec.user}.`, goal: false }; }
        return { out: 'login: authentication failure', goal: false };
      }
      default: return { out: `${cmd}: command not found (type help)`, goal: false };
    }
  }
}

/** Retro computer terminal: read files, deduce the password, open the goal file. Tap shortcuts on mobile. */
export class TerminalPuzzle extends Puzzle {
  private shell: TerminalShell;
  constructor(env: PuzzleEnv, id: string, title: string, sub: string, spec: TermSpec, hints: string[]) { super(env, id, title, sub, hints); this.shell = new TerminalShell(spec); }

  protected build(): HTMLElement {
    const out = h('div', { class: 'terminal' });
    const print = (t: string) => { out.textContent += t + '\n'; out.scrollTop = out.scrollHeight; };
    print(this.shell.spec.motd); print("Type 'help' for commands.\n");
    const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, 'aria-label': 'terminal input' }) as HTMLInputElement;
    const exec = (line: string) => {
      print(`${this.shell.loggedIn ? this.shell.spec.user : 'guest'}@${this.shell.spec.host}:~$ ${line}`);
      if (line.trim() === 'clear') { out.textContent = ''; return; }
      const r = this.shell.run(line);
      if (r.out) print(r.out);
      this.env.audio.play('computer', { volume: 0.3 });
      if (line.trim().startsWith('login') && !this.shell.loggedIn) this.fail();
      if (r.goal) { print('\n>>> FILE DECRYPTED — evidence recorded.'); this.solve(); }
      renderCmds();
    };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { exec(input.value); input.value = ''; } });
    const cmds = h('div', { class: 'term-cmds' });
    const renderCmds = () => {
      cmds.innerHTML = '';
      const add = (label: string, line: string) => cmds.append(h('button', { class: 'btn ghost small', onclick: () => exec(line) }, label));
      add('ls', 'ls');
      for (const f of this.shell.spec.files) if (!f.locked || this.shell.loggedIn) add(`cat ${f.name}`, `cat ${f.name}`);
    };
    renderCmds();
    setTimeout(() => { if (!('ontouchstart' in window)) input.focus(); }, 50);
    return h('div', {}, out, h('div', { class: 'terminal-input' }, '$', input, h('button', { class: 'btn small', onclick: () => { exec(input.value); input.value = ''; } }, 'Run')), cmds);
  }
}
