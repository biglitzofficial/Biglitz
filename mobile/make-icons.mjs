import sharp from "sharp";

const B = (size, pad) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><g transform="translate(${pad} ${pad}) scale(${(512 - 2 * pad) / 512})"><text x="256" y="340" font-family="Arial,sans-serif" font-size="280" font-weight="700" text-anchor="middle" fill="#f59e0b">B</text></g></svg>`;
const bg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="#0f172a"/></svg>`;

const out = (name, svg) => sharp(Buffer.from(svg)).png().toFile(`assets/${name}`);
await out("icon-background.png", bg(1024));
await out("icon-foreground.png", B(1024, 150));
const full = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#0f172a"/><g transform="scale(2)"><text x="256" y="340" font-family="Arial,sans-serif" font-size="280" font-weight="700" text-anchor="middle" fill="#f59e0b">B</text></g></svg>`;
await out("icon-only.png", full);
const splash = `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732"><rect width="2732" height="2732" fill="#0f172a"/><g transform="translate(1066 1066) scale(1.2)"><text x="256" y="340" font-family="Arial,sans-serif" font-size="280" font-weight="700" text-anchor="middle" fill="#f59e0b">B</text></g></svg>`;
await out("splash.png", splash);
await out("splash-dark.png", splash);
