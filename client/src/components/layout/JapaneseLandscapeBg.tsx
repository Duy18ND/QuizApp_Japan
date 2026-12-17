import React, { useEffect, useRef, useState } from 'react';
import { FLOW_SCENE_MEDIA, type SceneMediaTrack } from '../../config/flowSceneMedia';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useTheme } from '../../hooks/useTheme';

export type SceneMode = 'ambient' | 'focus';

interface SakuraPetalSpec {
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  layerClass: string;
}

/**
 * 14 calibrated depth-layered Sakura petals (trimmed from 30 for lower GPU/DOM cost).
 * Automatically hidden when a Google Flow Veo video is actively playing so natural video
 * motion never clashes with synthetic petals, and paused in focus mode.
 */
const SAKURA_PETALS: SakuraPetalSpec[] = [
  // Foreground (4 petals)
  { left: '95%', top: '16%', size: 15, duration: '9.2s', delay: '-1.4s', layerClass: 'opacity-75' },
  { left: '86%', top: '6%', size: 16, duration: '10.4s', delay: '-4.8s', layerClass: 'opacity-75' },
  { left: '74%', top: '2%', size: 14, duration: '9.8s', delay: '-6.3s', layerClass: 'opacity-70' },
  { left: '58%', top: '-4%', size: 14, duration: '10.0s', delay: '-3.1s', layerClass: 'opacity-70' },
  // Midground (6 petals)
  { left: '97%', top: '28%', size: 11, duration: '13.0s', delay: '-2.2s', layerClass: 'opacity-55' },
  { left: '89%', top: '20%', size: 12, duration: '14.2s', delay: '-8.4s', layerClass: 'opacity-55' },
  { left: '80%', top: '10%', size: 10, duration: '13.4s', delay: '-5.6s', layerClass: 'opacity-50' },
  { left: '66%', top: '-2%', size: 11, duration: '14.8s', delay: '-9.7s', layerClass: 'opacity-50' },
  { left: '46%', top: '-5%', size: 10, duration: '12.6s', delay: '-10.4s', layerClass: 'opacity-50' },
  { left: '30%', top: '-4%', size: 11, duration: '13.9s', delay: '-2.9s', layerClass: 'opacity-45' },
  // Background (4 petals)
  { left: '92%', top: '12%', size: 7, duration: '18.5s', delay: '-3.5s', layerClass: 'opacity-35' },
  { left: '72%', top: '-3%', size: 8, duration: '20.2s', delay: '-11.2s', layerClass: 'opacity-30' },
  { left: '52%', top: '-5%', size: 7, duration: '19.4s', delay: '-5.4s', layerClass: 'opacity-30' },
  { left: '22%', top: '-4%', size: 7, duration: '18.8s', delay: '-9.3s', layerClass: 'opacity-30' },
];

// 24 subtle twinkling stars across the upper night sky
const NIGHT_STARS = [
  { cx: 78, cy: 32, r: 1.4, delay: '0s', duration: '3.2s' },
  { cx: 148, cy: 68, r: 1.2, delay: '-1.1s', duration: '3.8s' },
  { cx: 215, cy: 26, r: 1.8, delay: '-2.3s', duration: '4.4s' },
  { cx: 290, cy: 58, r: 1.3, delay: '-0.6s', duration: '3.3s' },
  { cx: 356, cy: 24, r: 1.7, delay: '-1.9s', duration: '4.6s' },
  { cx: 430, cy: 76, r: 1.3, delay: '-3.2s', duration: '2.9s' },
  { cx: 492, cy: 36, r: 1.9, delay: '-0.4s', duration: '4.1s' },
  { cx: 564, cy: 20, r: 1.2, delay: '-2.7s', duration: '3.5s' },
  { cx: 628, cy: 62, r: 1.6, delay: '-1.4s', duration: '4.5s' },
  { cx: 702, cy: 28, r: 1.7, delay: '-3.6s', duration: '3.1s' },
  { cx: 764, cy: 72, r: 1.3, delay: '-0.8s', duration: '3.9s' },
  { cx: 832, cy: 22, r: 2.0, delay: '-2.1s', duration: '4.8s' },
  { cx: 896, cy: 50, r: 1.4, delay: '-1.6s', duration: '3.2s' },
  { cx: 964, cy: 18, r: 1.6, delay: '-0.2s', duration: '4.2s' },
  { cx: 1032, cy: 46, r: 1.5, delay: '-2.9s', duration: '3.0s' },
  { cx: 1098, cy: 26, r: 1.8, delay: '-1.3s', duration: '3.7s' },
  { cx: 1168, cy: 64, r: 1.2, delay: '-3.4s', duration: '4.3s' },
  { cx: 1236, cy: 22, r: 1.6, delay: '-0.7s', duration: '3.4s' },
  { cx: 1304, cy: 48, r: 1.9, delay: '-2.5s', duration: '4.7s' },
  { cx: 1378, cy: 30, r: 1.3, delay: '-1.8s', duration: '2.8s' },
  { cx: 260, cy: 104, r: 1.3, delay: '-1.5s', duration: '3.9s' },
  { cx: 540, cy: 98, r: 1.5, delay: '-2.8s', duration: '4.2s' },
  { cx: 860, cy: 96, r: 1.4, delay: '-0.9s', duration: '3.6s' },
  { cx: 1140, cy: 102, r: 1.5, delay: '-2.4s', duration: '4.4s' },
];

// 8 Warm firefly particles near the Pagoda lanterns & lake
const FIREFLIES = [
  { left: '78%', bottom: '22%', size: 6, duration: '5.8s', delay: '-0.8s' },
  { left: '84%', bottom: '31%', size: 7, duration: '6.9s', delay: '-2.4s' },
  { left: '88%', bottom: '18%', size: 5, duration: '6.1s', delay: '-4.1s' },
  { left: '74%', bottom: '14%', size: 6, duration: '7.2s', delay: '-1.5s' },
  { left: '91%', bottom: '26%', size: 5, duration: '6.4s', delay: '-3.3s' },
  { left: '44%', bottom: '11%', size: 5, duration: '6.7s', delay: '-1.9s' },
  { left: '54%', bottom: '13%', size: 6, duration: '7.1s', delay: '-3.8s' },
  { left: '66%', bottom: '10%', size: 5, duration: '6.2s', delay: '-2.2s' },
];

const BG_IMAGE_STYLE: React.CSSProperties = {
  imageRendering: 'auto',
  transform: 'translateZ(0)',
  backfaceVisibility: 'hidden',
};

interface NetworkInformationLike {
  saveData?: boolean;
}

function prefersSaveData(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  return Boolean(conn?.saveData);
}

/** Delays non-critical video mounting until after first paint so FCP stays < 1.5s (NFR-01). */
function useIdleReady(enabled: boolean): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    if (ready) return;

    let cancelled = false;
    const markReady = () => {
      if (!cancelled) setReady(true);
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const handle = win.requestIdleCallback(markReady, { timeout: 600 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(handle);
      };
    }

    const timer = window.setTimeout(markReady, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, ready]);

  return enabled && ready;
}

interface FlowVideoLayerProps {
  track: SceneMediaTrack;
  active: boolean;
  shouldPlay: boolean;
  layerClassName: string;
  onPlayingChange: (playing: boolean) => void;
}

const FlowVideoLayer: React.FC<FlowVideoLayerProps> = ({
  track,
  active,
  shouldPlay,
  layerClassName,
  onPlayingChange,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [canPlay, setCanPlay] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const syncPlayback = () => {
      const allowed = active && shouldPlay && document.visibilityState === 'visible';
      if (allowed) {
        const playPromise = el.play();
        if (playPromise) {
          playPromise
            .then(() => onPlayingChange(true))
            .catch(() => {
              // iOS Low Power Mode or autoplay policy blocked playback -> poster fallback stays crisp
              onPlayingChange(false);
            });
        }
      } else {
        el.pause();
        if (!active) onPlayingChange(false);
      }
    };

    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
      el.pause();
    };
  }, [active, shouldPlay, onPlayingChange]);

  if (!track.hasVideo) return null;

  return (
    <video
      ref={videoRef}
      poster={track.posterUrl}
      muted
      loop
      playsInline
      preload={active ? 'metadata' : 'none'}
      onCanPlay={() => setCanPlay(true)}
      onError={() => {
        setCanPlay(false);
        onPlayingChange(false);
      }}
      style={BG_IMAGE_STYLE}
      className={`${layerClassName} ${canPlay ? '' : '!opacity-0'}`}
    >
      {track.webmUrl && <source src={track.webmUrl} type="video/webm" />}
      {track.mp4Url && <source src={track.mp4Url} type="video/mp4" />}
    </video>
  );
};

export interface JapaneseLandscapeBgProps {
  /**
   * `ambient` (Home, Login, Register): full scenic atmosphere + Google Flow video loop (when provided).
   * `focus` (Study, Quiz, SRS, JLPT, Admin): pauses motion and applies a calm Focus Veil for reading contrast.
   */
  mode?: SceneMode;
  /** Legacy alias for `mode="focus"`. */
  subdued?: boolean;
}

export const JapaneseLandscapeBg: React.FC<JapaneseLandscapeBgProps> = ({
  mode,
  subdued = false,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const resolvedMode: SceneMode = mode ?? (subdued ? 'focus' : 'ambient');
  const isFocus = resolvedMode === 'focus';

  const reducedMotion = useReducedMotion();
  const [saveData] = useState(prefersSaveData);
  const [dayVideoPlaying, setDayVideoPlaying] = useState(false);
  const [nightVideoPlaying, setNightVideoPlaying] = useState(false);
  // Chỉ tải ảnh của giao diện đang dùng; đã tải rồi thì giữ lại để chuyển sáng/tối mượt
  const [used, setUsed] = useState({ day: !isDark, night: isDark });
  if (!used[isDark ? 'night' : 'day']) setUsed({ day: true, night: true });

  const hasAnyVideo = FLOW_SCENE_MEDIA.day.hasVideo || FLOW_SCENE_MEDIA.night.hasVideo;
  const videoAllowed = !isFocus && !reducedMotion && !saveData && hasAnyVideo;
  const mountVideo = useIdleReady(videoAllowed);
  const activeVideoPlaying = isDark ? nightVideoPlaying : dayVideoPlaying;

  // Gentle Ken Burns drift only when static poster is shown in ambient mode (never fighting video)
  const usePosterDrift = !isFocus && !reducedMotion && !activeVideoPlaying;

  return (
    <div
      aria-hidden
      data-scene-mode={resolvedMode}
      data-flow-video={activeVideoPlaying ? 'playing' : 'poster'}
      className={`scene-backdrop pointer-events-none fixed inset-0 -z-10 h-dvh w-screen overflow-hidden select-none print:hidden ${
        isFocus ? 'scene-paused' : ''
      }`}
    >
      {/* 1. Primary Dual Japanese Landscape Posters (instant FCP & offline fallback) */}
      <div className={`absolute inset-0 ${usePosterDrift ? 'animate-scene-breathe' : ''}`}>
        {used.day && (
          <img
            src={FLOW_SCENE_MEDIA.day.posterUrl}
            alt=""
            decoding="async"
            loading="eager"
            style={BG_IMAGE_STYLE}
            className="bg-day-layer bg-landscape-responsive absolute inset-0 h-full w-full opacity-100 select-none transition-opacity duration-700 ease-in-out"
          />
        )}
        {used.night && (
          <img
            src={FLOW_SCENE_MEDIA.night.posterUrl}
            alt=""
            decoding="async"
            loading="eager"
            style={BG_IMAGE_STYLE}
            className="bg-night-layer bg-landscape-responsive absolute inset-0 h-full w-full opacity-0 select-none transition-opacity duration-700 ease-in-out"
          />
        )}
      </div>

      {/* 2. Optional Google Flow (Veo) Seamless Video Loops (lazy-mounted after idle, active theme only) */}
      {mountVideo && (
        <>
          <FlowVideoLayer
            track={FLOW_SCENE_MEDIA.day}
            active={!isDark}
            shouldPlay={videoAllowed}
            onPlayingChange={setDayVideoPlaying}
            layerClassName="bg-day-layer bg-landscape-responsive absolute inset-0 h-full w-full opacity-100 select-none transition-opacity duration-700 ease-in-out"
          />
          <FlowVideoLayer
            track={FLOW_SCENE_MEDIA.night}
            active={isDark}
            shouldPlay={videoAllowed}
            onPlayingChange={setNightVideoPlaying}
            layerClassName="bg-night-layer bg-landscape-responsive absolute inset-0 h-full w-full opacity-0 select-none transition-opacity duration-700 ease-in-out"
          />
        </>
      )}

      {/* 3. Subtle Atmospheric Light Wash & Top Readability Scrim (keeps sky/greeting WCAG AA crisp) */}
      <div className="scene-top-scrim absolute inset-x-0 top-0 z-[5] h-56 sm:h-64" />
      <div className="scene-ambient-glow absolute inset-0 z-[4]" />

      {/* 4. Celestial Sun & Moon Rise/Set Layer (hidden when custom Google Flow video drives the sky) */}
      {!activeVideoPlaying && (
        <svg
          viewBox="0 0 1440 320"
          preserveAspectRatio="xMidYMin slice"
          className="absolute inset-x-0 top-14 z-[3] h-64 w-full md:top-16 md:h-72"
          fill="none"
        >
          <defs>
            <mask id="crescent-moon-mask">
              <rect x="0" y="0" width="1440" height="320" fill="black" />
              <circle cx="910" cy="78" r="28" fill="white" />
              <circle cx="922" cy="68" r="23" fill="black" />
            </mask>
            <radialGradient id="morning-sun-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--sun-disc)" stopOpacity="0.48" />
              <stop offset="55%" stopColor="var(--sakura)" stopOpacity="0.14" />
              <stop offset="100%" stopColor="var(--sakura)" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="crescent-moon-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--sun-disc)" stopOpacity="0.34" />
              <stop offset="60%" stopColor="var(--sun-disc)" stopOpacity="0.10" />
              <stop offset="100%" stopColor="var(--sun-disc)" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g className="celestial-sun">
            <circle
              cx="890"
              cy="74"
              r="60"
              className="animate-sun-pulse"
              fill="url(#morning-sun-glow)"
            />
            <circle
              cx="890"
              cy="74"
              r="25"
              className="text-sun-disc opacity-80"
              fill="currentColor"
            />
            <circle
              cx="890"
              cy="74"
              r="18"
              className="text-on-hero opacity-85"
              fill="currentColor"
            />
          </g>

          <g className="celestial-moon">
            <circle cx="910" cy="78" r="58" fill="url(#crescent-moon-glow)" />
            <circle
              cx="910"
              cy="78"
              r="28"
              mask="url(#crescent-moon-mask)"
              className="text-sun-disc opacity-95"
              fill="currentColor"
            />
          </g>
        </svg>
      )}

      {/* 5. Nighttime Twinkling Stars & Pagoda Fireflies (paused in focus mode or when Flow video plays) */}
      {!activeVideoPlaying && (
        <div className="sky-night-layer absolute inset-0 z-[3]">
          <svg
            viewBox="0 0 1440 240"
            preserveAspectRatio="xMidYMin slice"
            className="absolute inset-x-0 top-0 h-56 w-full md:h-64"
            fill="none"
          >
            {NIGHT_STARS.map((star, idx) => (
              <g
                key={idx}
                className="animate-star-twinkle text-sun-disc"
                style={{ animationDelay: star.delay, animationDuration: star.duration }}
                fill="currentColor"
              >
                <circle cx={star.cx} cy={star.cy} r={star.r} />
                {idx % 6 === 0 && (
                  <path
                    d={`M${star.cx - 4.5} ${star.cy} H${star.cx + 4.5} M${star.cx} ${star.cy - 4.5} V${star.cy + 4.5}`}
                    stroke="currentColor"
                    strokeWidth="0.75"
                    opacity="0.7"
                  />
                )}
              </g>
            ))}
          </svg>

          {FIREFLIES.map((fly, idx) => (
            <span
              key={idx}
              style={{
                left: fly.left,
                bottom: fly.bottom,
                width: fly.size,
                height: fly.size,
                animationDuration: fly.duration,
                animationDelay: fly.delay,
              }}
              className="animate-firefly absolute rounded-full bg-sun-disc ring-2 ring-sun-disc/40"
            />
          ))}
        </div>
      )}

      {/* 6. Ambient Falling Sakura Petals (hidden when Flow video handles natural sakura motion) */}
      {!activeVideoPlaying &&
        SAKURA_PETALS.map((petal, idx) => (
          <svg
            key={idx}
            viewBox="0 0 24 24"
            width={petal.size}
            height={petal.size}
            style={{
              left: petal.left,
              top: petal.top,
              animationDuration: petal.duration,
              animationDelay: petal.delay,
            }}
            className={`animate-sakura-3d absolute z-[4] text-sakura ${petal.layerClass}`}
            fill="currentColor"
          >
            <path d="M12 2.2 L9.8 5.8 L7.4 3.4 C4.2 6.8 3.8 13.2 6.6 17.8 C8.5 20.8 10.6 22.2 12 22.5 C13.4 22.2 15.5 20.8 17.4 17.8 C20.2 13.2 19.8 6.8 16.6 3.4 L14.2 5.8 Z" />
          </svg>
        ))}

      {/* 7. Focus Veil for Study / Quiz / SRS pages (smoothly softens scenery so study text is hero) */}
      <div
        className={`absolute inset-0 z-10 bg-glass-veil transition-opacity duration-300 ease-out-soft ${
          isFocus ? 'opacity-100 backdrop-blur-[3px]' : 'opacity-0'
        }`}
      />
    </div>
  );
};
