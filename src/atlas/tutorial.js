/** First-time tutorial: eight steps, each completed by actually doing the gesture. Demos are small looping SVG sketches, not photos or video. */
const hand = (fingers, extra = '', cls = '') => `<svg viewBox="0 0 80 80" aria-hidden="true"><g class="hand ${cls}"><rect x="26" y="40" width="28" height="26" rx="10"/>${fingers}${extra}</g></svg>`;
const F = (x, y2, y1 = 42) => `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}"/>`;
export const TUTORIAL = [
  { id: 'summon', title: 'Open your palm to summon Earth', text: 'Hold one open hand up to the camera.', demo: hand(F(31, 18) + F(39, 12) + F(47, 14) + F(54, 22) + '<line x1="26" y1="52" x2="16" y2="40"/>', '', 'pulse') },
  { id: 'navigate', title: 'Move your right palm to navigate', text: 'Keep your right hand open and drag it. The Earth turns with it.', demo: hand(F(31, 18) + F(39, 12) + F(47, 14) + F(54, 22) + '<line x1="54" y1="52" x2="64" y2="40"/>') },
  { id: 'zoom', title: 'Pinch with your left hand to zoom', text: 'Pinch thumb and index together, then move towards or away from the camera.', demo: hand('<line x1="34" y1="42" x2="38" y2="22"/><line x1="26" y1="52" x2="36" y2="26"/>', '<circle cx="37" cy="24" r="3"/>', 'v') },
  { id: 'resize', title: 'Resize with two fingers on your left hand', text: 'Raise index and middle fingers together and move up or down.', demo: hand(F(36, 14) + F(44, 14), '', 'v') },
  { id: 'reposition', title: 'Reposition with two fingers on your right hand', text: 'Raise index and middle fingers and drag the Earth where you want it.', demo: hand(F(36, 14) + F(44, 14)) },
  { id: 'lock', title: 'Close your fist to lock the Earth', text: 'A fist holds the Earth still.', demo: hand('', '<rect x="28" y="30" width="24" height="14" rx="6"/>', 'pulse') },
  { id: 'confirm', title: 'Give a thumbs-up to confirm', text: 'Hold a thumbs-up for one second. It plants a flag or marks a country as visited.', demo: hand('<line x1="40" y1="42" x2="40" y2="20"/>', '', 'pulse') },
  { id: 'point', title: 'Point at an option to select it', text: 'Point with one finger at Next below and hold for a second.', demo: hand(F(40, 12), '', '') },
];
