// App icons for "Add to Home Screen":  node tools/make_icons.mjs   -> public/icons/*.png
// A onewheel seen from the side: board, one big wheel, on the game's dark green.
import sharp from 'sharp';
import fs from 'node:fs';

const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0c100c"/>
  <g transform="translate(256 256) scale(${1 - pad}) translate(-256 -256)">
    <circle cx="256" cy="286" r="230" fill="#162318"/>
    <path d="M40 360 Q256 330 472 360 L472 512 L40 512 Z" fill="#0f1a11"/>
    <g transform="rotate(-8 256 300)">
      <rect x="92" y="262" width="328" height="44" rx="20" fill="#f3f1e7"/>
      <rect x="92" y="262" width="92" height="44" rx="20" fill="#ffb14a"/>
      <circle cx="256" cy="296" r="86" fill="#0c100c"/>
      <circle cx="256" cy="296" r="70" fill="#1d1f1e"/>
      <circle cx="256" cy="296" r="30" fill="#ffb14a"/>
    </g>
  </g>
</svg>`;

fs.mkdirSync('public/icons', { recursive: true });
const out = [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['icon-maskable-512.png', 512, 0.18], // room for the platform's mask
  ['apple-touch-icon.png', 180, 0],
];
for (const [name, size, pad] of out) {
  await sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(`public/icons/${name}`);
  console.log(name, size);
}
