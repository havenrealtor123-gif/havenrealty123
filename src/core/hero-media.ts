import type { TemplateDesign } from '../lib/templates/package';

/** A model's default video must never take precedence over a personal photo. */
export function resolveHeroMedia(
  media: { heroImage?: string; heroVideo?: string },
  design?: Pick<TemplateDesign, 'heroPosterUrl' | 'heroVideoUrl'>,
) {
  return {
    image: media.heroImage || design?.heroPosterUrl || '',
    video: media.heroVideo || (media.heroImage ? '' : design?.heroVideoUrl || ''),
  };
}
