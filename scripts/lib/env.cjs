// The app's settings as the build sees them: the environment first, then
// .env.local, then .env (the same order Expo uses for the app itself).

const fs = require('fs');
const path = require('path');

function readEnvFile(file) {
  const values = {};
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return values;
  }
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

/** A function that reads one setting by name ('' when it isn't set). */
function settingsReader(root = path.join(__dirname, '..', '..')) {
  const files = { ...readEnvFile(path.join(root, '.env')), ...readEnvFile(path.join(root, '.env.local')) };
  return (name) => String(process.env[name] ?? files[name] ?? '');
}

module.exports = { readEnvFile, settingsReader };
