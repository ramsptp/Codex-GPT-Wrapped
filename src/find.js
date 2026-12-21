import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function directories(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory());
  } catch {
    return [];
  }
}

export function findCodexDirs({ dir, env = process.env, home = os.homedir(), platform = process.platform } = {}) {
  const candidates = dir ? [dir] : [env.CODEX_HOME, path.join(home, '.codex')];
  if (!dir && platform === 'win32') {
    for (const distro of directories('\\\\wsl$\\')) {
      const homes = path.join('\\\\wsl$\\', distro.name, 'home');
      for (const user of directories(homes)) candidates.push(path.join(homes, user.name, '.codex'));
      candidates.push(path.join('\\\\wsl$\\', distro.name, 'root', '.codex'));
    }
  }
  const checked = [...new Set(candidates.filter(Boolean).map(candidate => path.resolve(candidate)))];
  const dirs = checked.filter(candidate => {
    try {
      return fs.statSync(candidate).isDirectory();
    } catch {
      return false;
    }
  });
  return { checked, dirs };
}

export function listSessionFiles(dir) {
  const files = [];
  function walk(folder) {
    let entries;
    try {
      if (fs.lstatSync(folder).isSymbolicLink()) return;
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.')) walk(file);
      else if (entry.isFile() && /^rollout-.*\.jsonl(?:\.zst)?$/i.test(entry.name)) files.push(file);
    }
  }
  walk(path.join(dir, 'sessions'));
  walk(path.join(dir, 'archived_sessions'));
  return files.sort();
}
