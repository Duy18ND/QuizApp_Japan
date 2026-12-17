import { describe, expect, it } from 'vitest';
import { resolveFlowSceneMedia } from '../../src/config/flowSceneMedia';

describe('resolveFlowSceneMedia', () => {
  it('falls back cleanly to built-in posters with zero videos when flow directory is empty', () => {
    const bundle = resolveFlowSceneMedia({});

    expect(bundle.day.hasCustomPoster).toBe(false);
    expect(bundle.day.hasVideo).toBe(false);
    expect(bundle.day.posterUrl).toBeTruthy();

    expect(bundle.night.hasCustomPoster).toBe(false);
    expect(bundle.night.hasVideo).toBe(false);
    expect(bundle.night.posterUrl).toBeTruthy();

    expect(bundle.authBanner.hasAsset).toBe(false);
  });

  it('auto-discovers Google Flow drop-in posters and video loops with webp priority', () => {
    const bundle = resolveFlowSceneMedia({
      '../assets/flow/scene-day.jpg': '/assets/scene-day.jpg',
      '../assets/flow/scene-day.webp': '/assets/scene-day.webp',
      '../assets/flow/scene-day.mp4': '/assets/scene-day.mp4',
      '../assets/flow/scene-day.webm': '/assets/scene-day.webm',
      '../assets/flow/scene-night.mp4': '/assets/scene-night.mp4',
      '../assets/flow/auth-banner.webp': '/assets/auth-banner.webp',
    });

    expect(bundle.day.hasCustomPoster).toBe(true);
    expect(bundle.day.posterUrl).toBe('/assets/scene-day.webp');
    expect(bundle.day.hasVideo).toBe(true);
    expect(bundle.day.mp4Url).toBe('/assets/scene-day.mp4');
    expect(bundle.day.webmUrl).toBe('/assets/scene-day.webm');

    // Night video works even when custom night poster is omitted (reuses built-in night poster)
    expect(bundle.night.hasCustomPoster).toBe(false);
    expect(bundle.night.hasVideo).toBe(true);
    expect(bundle.night.mp4Url).toBe('/assets/scene-night.mp4');

    expect(bundle.authBanner.hasAsset).toBe(true);
    expect(bundle.authBanner.posterUrl).toBe('/assets/auth-banner.webp');
  });
});
