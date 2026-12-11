import qrcode from 'qrcode-generator';
/** QR codes are generated locally (qrcode-generator, MIT). Black on white with a 4-module quiet zone for reliable screen scanning. */
export function qrMatrix(text, ecc = 'M') { const q = qrcode(0, ecc); q.addData(text); q.make(); const n = q.getModuleCount(); const m = []; for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < n; c++) row.push(q.isDark(r, c)); m.push(row); } return m; }
export function qrCanvas(text, px = 192, quiet = 4) {
  const m = qrMatrix(text), n = m.length, total = n + quiet * 2, cell = Math.max(2, Math.floor(px / total)), size = cell * total;
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (m[r][k]) g.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
  return c;
}
export const qrDownload = (text, name) => { const c = qrCanvas(text, 1024), a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = name; document.body.append(a); a.click(); a.remove(); };
