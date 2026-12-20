'use client';

import { StudioPanel } from '../../components/studio';
import type { AgentContext } from '../../core/demo';
import { plans, type Plan } from '../../core/catalog';
import type { WebsiteConfig } from './constants';

/**
 * Studio tab: catalogue and drafts are stored in Supabase. The iframe preview
 * remains isolated in the current browser until the agent publishes.
 */
export function StudioMount({
  tenant,
  plan,
  config,
  agentName,
  canEdit,
}: {
  tenant: string;
  plan: string;
  config: WebsiteConfig;
  agentName: string;
  canEdit: boolean;
}) {
  const context: AgentContext = {
    tenant,
    plan: (plans.includes(plan as Plan) ? plan : 'Standard') as Plan,
    website: {
      title: config.title,
      tagline: config.tagline,
      bio: config.bio,
      accent: config.accent,
      primary: config.primary,
      secondary: config.secondary,
      layout: config.layout,
      templateId: config.templateId,
      logo: config.logo,
      agentPhoto: config.agentPhoto,
      heroImage: config.heroImage,
      heroVideo: config.heroVideo,
      sections: config.sections,
      background: config.background,
      foreground: config.foreground,
      font: config.font,
      seoTitle: config.seoTitle,
      seoDescription: config.seoDescription,
    },
    profile: { logo: '', name: agentName },
  };

  return (
    <>
      <link rel="stylesheet" href="/assets/css/studio.css" precedence="haven-studio" />
      <link rel="stylesheet" href="/assets/css/site-palette.css" precedence="haven-palette" />
      <StudioPanel context={context} canEdit={canEdit} livePreview />
    </>
  );
}
