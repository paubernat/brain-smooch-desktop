// The YouTube player as the gate sees it: pause every <video> while the gate
// holds, find the main video for the quota (position / duration) and seek.
// Media events do not bubble, so the hold listens in the capture phase.

export class PlayerHold {
  /** `shouldHold(media)`: must this media element stay paused now? */
  constructor(private readonly shouldHold: (media: HTMLMediaElement) => boolean) {
    document.addEventListener(
      'play',
      (event) => {
        if (event.target instanceof HTMLMediaElement && this.shouldHold(event.target)) event.target.pause();
      },
      true,
    );
  }

  /** Re-check now (after a state change): pause whatever must be held. */
  apply(): void {
    for (const video of Array.from(document.querySelectorAll('video'))) {
      if (!video.paused && this.shouldHold(video)) video.pause();
    }
  }
}

/** Containers of the watch-page player: on its page or shrunk into the miniplayer after
 * leaving it (YouTube moves the same player there). Feed hover previews live elsewhere. */
const WATCH_PLAYER_HOSTS = 'ytd-miniplayer, ytd-watch-flexy, ytd-watch-grid, #movie_player';

/** The watch-page / miniplayer video (not a feed hover preview). */
export function watchPlayerOwns(media: Element): boolean {
  return media.closest(WATCH_PLAYER_HOSTS) !== null && media.closest('ytd-video-preview, #inline-player') === null;
}

/** Pause the watch-page player (it lives on in the miniplayer after leaving the page). */
export function pauseWatchPlayer(): void {
  for (const video of Array.from(document.querySelectorAll('video'))) {
    if (!video.paused && watchPlayerOwns(video)) video.pause();
  }
}

export function pauseAll(): void {
  for (const video of Array.from(document.querySelectorAll('video'))) {
    if (!video.paused) video.pause();
  }
}

const SHORTS_SELECTORS = ['ytd-reel-video-renderer[is-active] video', '#shorts-player video'];
const WATCH_SELECTORS = ['#movie_player video', 'video.html5-main-video'];

/** Where to look for the main video on this page. YouTube keeps the Shorts player in the
 * DOM (hidden, paused) after leaving Shorts: on /watch it must not win, or the quota sees
 * a paused video and never counts. */
export function mainVideoSelectors(pathname: string): string[] {
  return pathname.startsWith('/shorts/') ? [...SHORTS_SELECTORS, ...WATCH_SELECTORS] : [...WATCH_SELECTORS, ...SHORTS_SELECTORS];
}

/** The video on screen (on Shorts, the active one). */
export function mainVideo(): HTMLVideoElement | null {
  for (const selector of mainVideoSelectors(location.pathname)) {
    const el = document.querySelector(selector);
    if (el instanceof HTMLVideoElement) return el;
  }
  const playing = Array.from(document.querySelectorAll('video')).find((v) => !v.paused);
  return playing ?? document.querySelector('video');
}

export interface Progress {
  duration: number | null;
  position: number | null;
  playing: boolean;
}

export function progress(): Progress {
  const video = mainVideo();
  if (!video) return { duration: null, position: null, playing: false };
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
  return { duration, position: Number.isFinite(video.currentTime) ? video.currentTime : null, playing: isPlaying(video, adShowing()) };
}

const HAVE_FUTURE_DATA = 3;

/** Time really advancing for the quota: not paused, ended, seeking or buffering, and no ad. */
export function isPlaying(video: Pick<HTMLMediaElement, 'paused' | 'ended' | 'seeking' | 'readyState'>, ad: boolean): boolean {
  return !video.paused && !video.ended && !video.seeking && video.readyState >= HAVE_FUTURE_DATA && !ad;
}

/** YouTube marks the player while an ad plays in the same <video>. */
function adShowing(): boolean {
  return document.querySelector('.html5-video-player.ad-showing') !== null;
}

export function seekTo(seconds: number): void {
  const video = mainVideo();
  if (video && Number.isFinite(seconds) && seconds > 0) video.currentTime = seconds;
}
