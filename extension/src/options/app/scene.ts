// The 3D background (valley, brain, statues): options/scene/scenes.js, loaded
// as a plain script before app.js together with Three.js and the brain mesh.
// Without WebGL (or the scripts) the page keeps its CSS gradient.

import { optionsApi } from '../api';
import { t } from '../i18n';
import { toast } from './ui';
import { guarded } from './unlock';

export type SceneKind = 'setup' | 'panel';

export interface Scene {
  setStep(step: number): void;
  strike(): void;
  resetTour(): void;
  wave(nx: number, ny: number): boolean;
  move(nx: number, ny: number): void;
  leave(): void;
  destroy(): void;
}

type SceneCtor = new (canvas: HTMLCanvasElement, root: HTMLElement, opts: { onReady?: (ready: boolean) => void; onError?: (err: string) => void }) => Scene;

declare global {
  interface Window {
    BSScenes?: Record<SceneKind, SceneCtor>;
  }
}

export interface MountedScene {
  kind: SceneKind;
  scene: Scene | null;
  canvas: HTMLCanvasElement;
  destroy(): void;
}

export class BrainClicks {
  private last = 0;
  private count = 0;

  click(hit: boolean, now: number): boolean {
    if (!hit || now - this.last > 600) this.count = 0;
    if (!hit) return false;
    this.last = now;
    if (++this.count < 5) return false;
    this.count = 0;
    return true;
  }
}

async function toggleFilter(): Promise<void> {
  const current = await optionsApi.webFilter();
  if (!current.ok) return toast(t('app.cannotLoad'));
  const saved = await guarded(() => optionsApi.saveWebFilter(!current.data.enabled));
  if (saved.ok) toast(t(saved.data.enabled ? 'app.filter.on' : 'app.filter.off'));
  else if (saved.status !== 202 && saved.status !== 401 && saved.status !== 403) toast(t('common.cannotSave'));
}

/** Mounts the scene on `host` (absolutely positioned canvas) and wires the pointer. */
export function mountScene(kind: SceneKind, host: HTMLElement): MountedScene {
  const canvas = document.createElement('canvas');
  canvas.className = 'bs-scene';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  let scene: Scene | null = null;
  const Ctor = window.BSScenes?.[kind];
  if (Ctor) {
    try {
      scene = new Ctor(canvas, host, {
        onReady: (ready) => canvas.classList.toggle('ready', ready),
        onError: () => canvas.classList.remove('ready'),
      });
    } catch {
      scene = null;
    }
  }
  const norm = (e: MouseEvent): [number, number] => {
    const b = host.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * 2 - 1, -(((e.clientY - b.top) / b.height) * 2 - 1)];
  };
  const onMove = (e: MouseEvent) => scene?.move(...norm(e));
  const onLeave = () => scene?.leave();
  const clicks = new BrainClicks();
  let pending = false;
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const control = target?.closest('a, button, input, textarea, select, label, .bs-aside, [role="dialog"]');
    const hit = !control && scene?.wave(...norm(e)) === true;
    if (clicks.click(hit && !pending, e.timeStamp)) {
      pending = true;
      void toggleFilter().finally(() => { pending = false; });
    }
  };
  host.addEventListener('mousemove', onMove);
  host.addEventListener('mouseleave', onLeave);
  host.addEventListener('click', onClick);
  return {
    kind,
    scene,
    canvas,
    destroy() {
      host.removeEventListener('mousemove', onMove);
      host.removeEventListener('mouseleave', onLeave);
      host.removeEventListener('click', onClick);
      scene?.destroy();
      canvas.remove();
    },
  };
}
