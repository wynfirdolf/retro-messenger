// The icon in the macOS menu bar / next to the Windows clock, and the small window it opens (renderer/tray.html).
// main.js decides what it shows; this file only handles the icon, where the window goes and when it closes.
const { BrowserWindow, Tray, nativeImage, screen } = require('electron');
const path = require('path');

const isMac = process.platform === 'darwin';
const WIDTH = 306;
const GAP = 6;
const icon = (state) => nativeImage.createFromPath(path.join(__dirname, 'tray-icons', `${isMac ? 'mac' : 'win'}-${state}.png`));

let tray = null;
let win = null;
let closedAt = 0;
let shown = '';
let opts = {}; // { preload, page, background(), onMenu(), onDoubleClick() }

const alive = () => win && !win.isDestroyed();
const active = () => !!tray && !tray.isDestroyed();

function create(options) {
  opts = options;
  if (active()) return true;
  try {
    tray = new Tray(icon('idle'));
  } catch {
    tray = null; // no tray on this system: the app then behaves as if the icon were switched off
    return false;
  }
  shown = '';
  tray.on('click', toggle);
  tray.on('right-click', () => { close(); tray.popUpContextMenu(opts.onMenu()); });
  if (!isMac) tray.on('double-click', () => { close(); opts.onDoubleClick(); });
  else tray.setIgnoreDoubleClickEvents(true);
  return true;
}

function destroy() {
  close();
  if (active()) tray.destroy();
  tray = null;
}

// title: a few characters next to the icon (macOS only; Windows has no room for text there).
function update({ state, title, tooltip }) {
  if (!active()) return;
  const key = JSON.stringify([state, title, tooltip]);
  if (key === shown) return;
  shown = key;
  tray.setImage(icon(state));
  if (isMac) tray.setTitle(title ? ` ${title}` : '', { fontType: 'monospacedDigit' });
  tray.setToolTip(tooltip.slice(0, 120)); // Windows cuts longer ones off
}

function toggle() {
  // Clicking the icon while the window is open first closes it (it loses focus); don't open it right again.
  if (alive()) return close();
  if (Date.now() - closedAt < 250) return;
  win = new BrowserWindow({
    width: WIDTH,
    height: 300,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: opts.background(),
    ...(isMac ? { type: 'panel' } : {}), // takes the keyboard without bringing the whole app forward
    webPreferences: { preload: opts.preload },
  });
  const w = win;
  if (isMac) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  w.on('blur', () => { if (w === win && !w.webContents.isDevToolsOpened()) close(); });
  w.on('closed', () => { if (w === win) { win = null; closedAt = Date.now(); } });
  w.loadFile(opts.page);
}

function close() {
  if (!alive()) return;
  const w = win;
  win = null;
  closedAt = Date.now();
  w.destroy();
}

// Where the window goes: under the menu bar, or beside the taskbar, whichever edge of the screen that is on.
function place(anchor, area, height) {
  const h = Math.min(height, area.height - 2 * GAP);
  const clamp = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)));
  const midY = anchor.y + anchor.height / 2;
  const x = clamp(anchor.x + anchor.width / 2 - WIDTH / 2, area.x + GAP, area.x + area.width - WIDTH - GAP);
  const y = midY < area.y + area.height / 2 ? anchor.y + anchor.height + GAP : anchor.y - h - GAP;
  return { x, y: clamp(y, area.y + (isMac ? 0 : GAP), area.y + area.height - h - GAP), width: WIDTH, height: h };
}

// The page reports how tall its content is; the window appears once that is known.
function resize(sender, height) {
  if (!alive() || win.webContents !== sender || !(height > 0)) return;
  let anchor = active() ? tray.getBounds() : null;
  if (!anchor?.width) anchor = { ...screen.getCursorScreenPoint(), width: 0, height: 0 };
  const { workArea } = screen.getDisplayNearestPoint({ x: Math.round(anchor.x + anchor.width / 2), y: Math.round(anchor.y) });
  win.setBounds(place(anchor, workArea, Math.ceil(height)));
  if (!win.isVisible()) { win.show(); win.focus(); }
}

const send = (channel, data) => { if (alive()) win.webContents.send(channel, data); };

module.exports = { create, destroy, active, update, toggle, close, resize, send, place };
