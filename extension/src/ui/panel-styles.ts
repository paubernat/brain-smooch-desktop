// Styles for the label panel (scoped inside its Shadow DOM), lilac glass like
// the gate layer and the local web.
//
// Layout rules that keep every control inside the 268px panel whatever the
// level states, label or font size: flex/grid children get `min-width: 0` so
// they can shrink, the three label buttons are an equal-width grid that never
// overflows, and long texts are ellipsized instead of pushing siblings out.
import { FONT_MONO, FONT_SANS } from './brand-fonts';

export const PANEL_CSS = `
:host { all: initial; }
.panel {
  --soft: #e9dcff; --mute: #c3b2ee; --deep: #2a1647; --no: #ff86b0; --limit: #ffc670; --libre: #9dffb0;
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
  width: 268px; max-width: calc(100vw - 32px); box-sizing: border-box; overflow: hidden;
  font: 400 12px/1.4 ${FONT_SANS}; color: #fff;
  background: linear-gradient(165deg, rgba(91,47,192,.9), rgba(42,11,99,.94));
  border: 1px solid rgba(255, 255, 255, 0.28); border-radius: 18px;
  backdrop-filter: blur(14px); box-shadow: 0 16px 40px rgba(20, 0, 50, 0.45);
  opacity: 0.6; transition: opacity 0.2s;
}
.panel *, .panel *::before, .panel *::after { box-sizing: border-box; }
.panel:hover, .panel:focus-within, .panel.busy { opacity: 1; }
.panel.hidden { display: none; }
.head { display: flex; align-items: center; gap: 6px; padding: 8px 10px; cursor: pointer; user-select: none; min-width: 0; }
.brand { flex: none; font: italic 400 15px/1 "BS Serif", "Instrument Serif", Georgia, serif; color: #fff; letter-spacing: 0; }
.levels { display: flex; gap: 3px; flex: 1 1 auto; min-width: 0; overflow: hidden; }
.lvl { flex: none; padding: 1px 6px; border-radius: 9999px; background: rgba(255,255,255,.12); color: var(--mute); font: 400 10px/1.5 ${FONT_MONO}; white-space: nowrap; }
.lvl.ok { background: rgba(157,255,176,.18); color: var(--libre); }
.lvl.pending { background: rgba(255,198,112,.18); color: var(--limit); }
.lvl.bad { background: rgba(255,134,176,.2); color: var(--no); }
.current { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 11px ${FONT_MONO}; }
.panel:not(.collapsed) .current { display: none; } /* the selected button shows it */
.body { padding: 0 10px 10px; }
.panel.collapsed .body { display: none; }
.title-row { display: flex; align-items: center; gap: 4px; min-width: 0; margin-bottom: 6px; }
.title { flex: 1 1 auto; min-width: 0; color: var(--soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.signals { display: flex; gap: 3px; flex: none; }
.signals:empty { display: none; }
.signal { padding: 1px 6px; border-radius: 9999px; font: 500 10px ${FONT_MONO}; letter-spacing: 0.03em; }
.signal.ai { background: rgba(255,255,255,.18); color: #fff; }
.signal.live { background: var(--no); color: #2a0620; }
.verdict { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 6px; margin-bottom: 8px; min-width: 0; font-size: 12px; }
.verdict.muted { color: var(--mute); font-style: italic; }
.verdict.error { color: var(--no); }
.verdict-main { font-weight: 500; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.verdict-note { padding: 0 6px; border-radius: 9999px; background: rgba(255,255,255,.14); color: var(--soft); font: 400 10px/1.6 ${FONT_MONO}; }
.verdict-match { font-size: 11px; }
.verdict-match.yes { color: var(--libre); } .verdict-match.no { color: var(--no); }
.buttons { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin-bottom: 8px; }
button {
  font: inherit; color: #fff; cursor: pointer; margin: 0;
  border: 1px solid rgba(255,255,255,.35); border-radius: 9999px; background: transparent;
  transition: background .2s, color .2s, border-color .2s;
}
button.label {
  min-width: 0; padding: 6px 2px; font: 500 10px/1.3 ${FONT_MONO}; letter-spacing: .04em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.panel.waiting button.label { opacity: 0.6; }
button.NO { border-color: var(--no); color: var(--no); }
button.LIMITADO { border-color: var(--limit); color: var(--limit); }
button.LIBRE { border-color: var(--libre); color: var(--libre); }
button.label:hover { background: rgba(255,255,255,.12); }
button.label:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
button.label.selected.NO { background: var(--no); color: #2a0620; }
button.label.selected.LIMITADO { background: var(--limit); color: #2b1600; }
button.label.selected.LIBRE { background: var(--libre); color: #08260f; }
button.icon { flex: none; padding: 0 4px; border: 0; background: none; color: var(--mute); font-weight: 400; font-size: 13px; line-height: 1; }
button.icon:hover { color: #fff; }
button.badge {
  flex: none; padding: 0 7px; border: 0; background: #fff; color: var(--deep);
  font: 500 10px/16px ${FONT_MONO};
}
button.link { flex: none; background: none; border: none; padding: 0; color: var(--soft); font-weight: 400; text-decoration: underline; text-underline-offset: 2px; }
button.link:hover { color: #fff; }
button.calibrate { display: block; margin: 0 0 4px; font-size: 11px; }
.hidden { display: none !important; }
input {
  width: 100%; font: inherit; padding: 6px 12px; margin: 0 0 6px;
  color: #fff; background: rgba(20,0,50,.35); border: 1px solid rgba(255,255,255,.35); border-radius: 9999px;
}
input::placeholder { color: var(--mute); }
input:focus { outline: none; border-color: #fff; box-shadow: 0 0 0 3px rgba(255,217,255,.18); }
.status { color: var(--mute); min-height: 1.4em; display: flex; gap: 6px; align-items: center; min-width: 0; overflow-wrap: anywhere; }
.status.error { color: var(--no); }
.status.ok { color: var(--libre); }
.hint { color: var(--mute); font: 400 10px ${FONT_MONO}; opacity: .8; }
.quota { margin: 0 0 8px; font-size: 11px; color: var(--limit); }
.quota-text { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ${FONT_MONO}; }
.quota-bar { display: block; height: 2px; margin-top: 4px; background: rgba(255,255,255,.25); overflow: hidden; }
.quota-fill { display: block; height: 100%; background: var(--limit); box-shadow: 0 0 8px var(--limit); }
.channel-row { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; min-width: 0; font-size: 11px; }
.channel-row.busy { opacity: 0.6; pointer-events: none; }
.channel-label { flex: none; color: var(--mute); }
.channel-state { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--mute); }
.pins { display: flex; gap: 3px; flex: none; }
button.pin { padding: 1px 6px; font: 500 10px ${FONT_MONO}; border-color: rgba(255,255,255,.25); }
button.pin.NO { color: var(--no); } button.pin.LIMITADO { color: var(--limit); } button.pin.LIBRE { color: var(--libre); }
button.pin.selected { border-color: currentColor; background: rgba(255,255,255,.12); }
button.pin:hover { background: rgba(255,255,255,.12); }
.NO-text { color: var(--no); } .LIMITADO-text { color: var(--limit); } .LIBRE-text { color: var(--libre); }
`;
