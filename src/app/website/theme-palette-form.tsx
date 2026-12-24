'use client';

import { useState } from 'react';
import { SitePalettePicker, type SitePalette } from '../../components/site-palette-picker';
import { SubmitButton } from '../../components/form-controls';
import { saveTheme } from './actions';
import { FONTS, type WebsiteConfig } from './constants';

export function ThemePaletteForm({ config, canEdit }: { config: WebsiteConfig; canEdit: boolean }) {
  const [palette, setPalette] = useState<SitePalette>({ primary: config.primary, secondary: config.secondary, accent: config.accent });
  return <form className="card pad" action={saveTheme}>
    <div className="card-head"><div><h2>Palette du site</h2><p className="muted small">Les changements seront visibles sur la vitrine publique après enregistrement.</p></div></div>
    <link rel="stylesheet" href="/assets/css/site-palette.css" precedence="haven-palette" />
    <SitePalettePicker value={palette} onChange={setPalette} disabled={!canEdit} inputNames />
    <input type="hidden" name="background" value="" />
    <input type="hidden" name="foreground" value="" />
    <div className="form-field" style={{ marginTop: 18 }}><label htmlFor="site-font">Police du site</label><select id="site-font" key={config.font} name="font" defaultValue={config.font} disabled={!canEdit}><option value="">Police du modèle</option>{FONTS.map(font => <option key={font} value={font}>{font}</option>)}</select></div>
    <div className="modal-actions"><SubmitButton icon="check" pendingLabel="Enregistrement…" disabled={!canEdit}>Enregistrer les couleurs</SubmitButton></div>
  </form>;
}
