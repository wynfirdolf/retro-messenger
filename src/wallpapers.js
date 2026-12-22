// Conversation backgrounds: built-in patterns (drawn in renderer/chat.html) or the user's own picture,
// which is copied into <userData>/wallpapers, scaled down so big photos stay light.
const { nativeImage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PRESETS = ['none', 'hills', 'sunset', 'night', 'dots', 'gingham', 'notebook', 'hearts'];
const EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
const MAX_SIDE = 1800;
const MAX_BYTES = 30 * 1024 * 1024;

let dir = null;
const ensure = (app) => { dir = path.join(app.getPath('userData'), 'wallpapers'); };

// Returns the new file's name, or null when the picture can't be read.
function add(file) {
  try {
    if (!EXTENSIONS.includes(path.extname(file).slice(1).toLowerCase()) || fs.statSync(file).size > MAX_BYTES) return null;
    fs.mkdirSync(dir, { recursive: true });
    const img = nativeImage.createFromPath(file);
    if (img.isEmpty()) {
      // A format Electron can't decode here (e.g. webp) is kept as it is; the page can still show it.
      if (!/\.(webp|gif)$/i.test(file)) return null;
      const name = crypto.randomUUID() + path.extname(file).toLowerCase();
      fs.copyFileSync(file, path.join(dir, name));
      return name;
    }
    const { width, height } = img.getSize();
    const small = Math.max(width, height) <= MAX_SIDE ? img : img.resize(width >= height ? { width: MAX_SIDE, quality: 'best' } : { height: MAX_SIDE, quality: 'best' });
    const name = crypto.randomUUID() + '.jpg';
    fs.writeFileSync(path.join(dir, name), small.toJPEG(86));
    return name;
  } catch {
    return null;
  }
}

// { id, file? } from the store -> { id, path? } for the page. A picture that is gone counts as no background.
function resolve(wp) {
  if (wp?.id === 'image') {
    const p = path.join(dir, path.basename(String(wp.file || '')));
    return wp.file && fs.existsSync(p) ? { id: 'image', path: p } : { id: 'none' };
  }
  return { id: PRESETS.includes(wp?.id) ? wp.id : 'none' };
}

// Deletes our copies of pictures that no chat uses any more.
function prune(used) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return; }
  for (const n of names) if (!used.has(n)) fs.rmSync(path.join(dir, n), { force: true });
}

module.exports = { PRESETS, EXTENSIONS, ensure, add, resolve, prune };
