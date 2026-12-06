'use client';

import { StudioPanel } from '../../components/studio';
import type { AgentContext } from '../../core/demo';
import { plans, type Plan } from '../../core/catalog';
import type { WebsiteConfig } from './constants';

/**
 * Studio tab: reuses the prototype's site builder (StudioPanel). It is a local
 * simulation — drafts and previews live in the browser (localStorage) and the
 * preview loads /public-preview.html, exactly as in the prototype.
 */
export function StudioMount({
  tenant,
  plan,
  config,
  agentName,
}: {
  tenant: string;
  plan: string;
  config: WebsiteConfig;
  agentName: string;
}) {
  const context: AgentContext = {
    tenant,
    plan: (plans.includes(plan as Plan) ? plan : 'Standard') as Plan,
    website: {
      title: config.title,
      tagline: config.tagline,
      bio: config.bio,
      accent: config.accent,
      seoTitle: config.seoTitle,
      seoDescription: config.seoDescription,
    },
    profile: { logo: '', name: agentName },
  };

  return (
    <>
      <link rel="stylesheet" href="/assets/css/studio.css" precedence="haven-studio" />
      <StudioMountNote />
      <StudioPanel context={context} />
    </>
  );
}

function StudioMountNote() {
  return (
    <div className="notice v3-domain-notice" style={{ marginBottom: 14 }}>
      <div>
        <strong>Studio en simulation locale</strong>
        <p className="small">
          Les brouillons et aperçus sont enregistrés dans ce navigateur. La publication reliera ce studio à votre vitrine
          dans la version serveur.
        </p>
      </div>
    </div>
  );
}
