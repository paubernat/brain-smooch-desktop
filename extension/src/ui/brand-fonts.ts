// The redesign's fonts on YouTube: bundled bytes registered with the FontFace
// API under our own family names (no URL to fetch, so no page CSP and no
// web-accessible resources). If anything fails the CSS falls back to system fonts.
import mono400 from '../../options/fonts/ibm-plex-mono-latin-400-normal.woff2';
import mono500 from '../../options/fonts/ibm-plex-mono-latin-500-normal.woff2';
import serifItalic from '../../options/fonts/instrument-serif-latin-400-italic.woff2';
import serif from '../../options/fonts/instrument-serif-latin-400-normal.woff2';
import sans400 from '../../options/fonts/inter-tight-latin-400-normal.woff2';
import sans500 from '../../options/fonts/inter-tight-latin-500-normal.woff2';

export const FONT_SERIF = `"BS Serif", "Instrument Serif", Georgia, serif`;
export const FONT_SANS = `"BS Sans", "Inter Tight", "Segoe UI", system-ui, sans-serif`;
export const FONT_MONO = `"BS Mono", "IBM Plex Mono", Consolas, monospace`;

const FACES: [string, Uint8Array, FontFaceDescriptors][] = [
  ['BS Serif', serif, { style: 'normal', weight: '400' }],
  ['BS Serif', serifItalic, { style: 'italic', weight: '400' }],
  ['BS Sans', sans400, { weight: '400' }],
  ['BS Sans', sans500, { weight: '500' }],
  ['BS Mono', mono400, { weight: '400' }],
  ['BS Mono', mono500, { weight: '500' }],
];

let loaded = false;

export function loadBrandFonts(): void {
  if (loaded) return;
  loaded = true;
  try {
    for (const [family, bytes, desc] of FACES) {
      const face = new FontFace(family, bytes.slice().buffer, desc);
      document.fonts.add(face);
      void face.load().catch(() => undefined);
    }
  } catch {
    // System fonts then.
  }
}
