import fallbackDayPoster from '../assets/bK.webp';
import fallbackNightPoster from '../assets/aK.webp';

export interface SceneMediaTrack {
  /** High-resolution static poster shown immediately for instant FCP and offline fallback. */
  posterUrl: string;
  /** Optional Google Flow (Veo) H.264 MP4 seamless loop (<= 2 MB recommended). */
  mp4Url?: string;
  /** Optional Google Flow (Veo) WebM VP9/AV1 seamless loop for smaller bandwidth. */
  webmUrl?: string;
  /** True when custom Google Flow assets override the default built-in illustration. */
  hasCustomPoster: boolean;
  /** True when at least one video loop source is bundled. */
  hasVideo: boolean;
}

export interface FlowSceneMediaBundle {
  day: SceneMediaTrack;
  night: SceneMediaTrack;
  authBanner: {
    posterUrl?: string;
    mp4Url?: string;
    webmUrl?: string;
    hasAsset: boolean;
  };
}

/**
 * Auto-discovers drop-in Google Flow exports placed in `client/src/assets/flow/`.
 * Supported filenames (drop in any subset — zero 404s when omitted):
 *   - scene-day.webp / .jpg / .png
 *   - scene-day.mp4  / scene-day.webm
 *   - scene-night.webp / .jpg / .png
 *   - scene-night.mp4 / scene-night.webm
 *   - auth-banner.webp / .jpg / .png / .mp4 / .webm
 */
const flowAssetUrls = import.meta.glob<string>(
  '../assets/flow/*.{mp4,webm,webp,jpg,jpeg,png}',
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
);

function findAssetUrl(
  assets: Record<string, string>,
  baseName: string,
  extensions: readonly string[],
): string | undefined {
  for (const ext of extensions) {
    const suffix = `/${baseName}.${ext}`;
    for (const [path, url] of Object.entries(assets)) {
      if (path.toLowerCase().endsWith(suffix)) {
        return url;
      }
    }
  }
  return undefined;
}

export function resolveFlowSceneMedia(
  assets: Record<string, string> = flowAssetUrls,
): FlowSceneMediaBundle {
  const imageExts = ['webp', 'png', 'jpg', 'jpeg'] as const;

  const customDayPoster = findAssetUrl(assets, 'scene-day', imageExts);
  const dayMp4 = findAssetUrl(assets, 'scene-day', ['mp4']);
  const dayWebm = findAssetUrl(assets, 'scene-day', ['webm']);

  const customNightPoster = findAssetUrl(assets, 'scene-night', imageExts);
  const nightMp4 = findAssetUrl(assets, 'scene-night', ['mp4']);
  const nightWebm = findAssetUrl(assets, 'scene-night', ['webm']);

  const authPoster = findAssetUrl(assets, 'auth-banner', imageExts);
  const authMp4 = findAssetUrl(assets, 'auth-banner', ['mp4']);
  const authWebm = findAssetUrl(assets, 'auth-banner', ['webm']);

  return {
    day: {
      posterUrl: customDayPoster ?? fallbackDayPoster,
      mp4Url: dayMp4,
      webmUrl: dayWebm,
      hasCustomPoster: Boolean(customDayPoster),
      hasVideo: Boolean(dayMp4 || dayWebm),
    },
    night: {
      posterUrl: customNightPoster ?? fallbackNightPoster,
      mp4Url: nightMp4,
      webmUrl: nightWebm,
      hasCustomPoster: Boolean(customNightPoster),
      hasVideo: Boolean(nightMp4 || nightWebm),
    },
    authBanner: {
      posterUrl: authPoster,
      mp4Url: authMp4,
      webmUrl: authWebm,
      hasAsset: Boolean(authPoster || authMp4 || authWebm),
    },
  };
}

export const FLOW_SCENE_MEDIA = resolveFlowSceneMedia();
