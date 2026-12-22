// Draws the menu bar / tray icons into src/tray-icons. Run with: npx electron scripts/tray-icons.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'src', 'tray-icons');
const DOTS = { idle: '#43b83a', working: '#f0b000', unread: '#ff7a1a', asking: '#8a4bd8', waiting: '#e0412f', limit: '#e2a200' };
const SIZES = { mac: [18, { '': 1, '@2x': 2 }], win: [16, { '': 1, '@1.25x': 1.25, '@1.5x': 1.5, '@2x': 2, '@3x': 3 }] };
const svg = (dot, px) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 64 64">
  <path d="M10 8h40a7 7 0 0 1 7 7v24a7 7 0 0 1-7 7H29L16 57V46h-6a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7z" fill="#2f7be6" stroke="#fff" stroke-opacity=".55" stroke-width="7"/>
  <path d="M10 8h40a7 7 0 0 1 7 7v24a7 7 0 0 1-7 7H29L16 57V46h-6a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7z" fill="#2f7be6" stroke="#0b3f8f" stroke-width="3"/>
  <circle cx="18" cy="26" r="4.5" fill="#fff"/><circle cx="30" cy="26" r="4.5" fill="#fff"/><circle cx="42" cy="26" r="4.5" fill="#fff"/>
  <circle cx="48" cy="48" r="13.5" fill="${dot}" stroke="#fff" stroke-width="4.5"/></svg>`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false });
  await w.loadURL('data:text/html,<canvas></canvas>');
  fs.mkdirSync(OUT, { recursive: true });
  for (const [os, [base, scales]] of Object.entries(SIZES)) {
    for (const [suffix, scale] of Object.entries(scales)) {
      for (const [state, dot] of Object.entries(DOTS)) {
        const px = Math.round(base * scale);
        const url = await w.webContents.executeJavaScript(`new Promise((ok, no) => {
          const c = document.createElement('canvas'); c.width = c.height = ${px};
          const i = new Image(); i.onerror = no;
          i.onload = () => { c.getContext('2d').drawImage(i, 0, 0, ${px}, ${px}); ok(c.toDataURL('image/png')); };
          i.src = 'data:image/svg+xml,' + encodeURIComponent(${JSON.stringify(svg(dot, px))});
        })`);
        fs.writeFileSync(path.join(OUT, `${os}-${state}${suffix}.png`), Buffer.from(url.split(',')[1], 'base64'));
      }
    }
  }
  app.exit(0);
});
