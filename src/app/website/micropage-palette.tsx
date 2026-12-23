'use client';

import { useState } from 'react';
import { Card } from '../../lib/ui/primitives';
import type { MicropageLayout } from '../../core/micropage';
import { EMPTY_THEME, FONTS, hexColor, MODEL_COLORS, PALETTES, type Colors, type MicropageTheme } from '../../core/micropage-theme';

const COLORS: { key: keyof Colors; label: string; hint: string }[] = [
  { key: 'primary', label: 'Couleur principale', hint: 'Boutons, titres et grands aplats' },
  { key: 'secondary', label: 'Couleur secondaire', hint: 'Fonds et zones claires' },
  { key: 'accent', label: 'Couleur d’accent', hint: 'Étiquettes, étoiles et détails' },
];
const Swatches = ({ colors }: { colors: Colors }) => <span className="mpe-swatches" aria-hidden="true">{COLORS.map(({ key }) => <i key={key} style={{ background: colors[key] }} />)}</span>;

/** "Palette du site": ambiance, own colours and font. The parent previews every change at once. */
export function PaletteCard({ theme, layout, fonts, busy, changed, online, message, onChange, onSave, onCancel }: {
  theme: MicropageTheme; layout: MicropageLayout; fonts: string; busy: boolean; changed: boolean; online: boolean;
  message: { ok: boolean; text: string } | null; onChange: (theme: MicropageTheme) => void; onSave: () => void; onCancel: () => void;
}) {
  const base = MODEL_COLORS[layout];
  const colors: Colors = theme.palette ? theme : base;
  // What is being typed in a code field, until it is a full colour.
  const [typed, setTyped] = useState<Partial<Colors>>({});
  const choose = (palette: string, next: Colors) => { setTyped({}); onChange({ ...theme, palette, primary: next.primary, secondary: next.secondary, accent: next.accent }); };
  const paint = (key: keyof Colors, value: string) => onChange({ ...theme, palette: 'custom', primary: colors.primary, secondary: colors.secondary, accent: colors.accent, [key]: value });
  const choice = (id: string, name: string, description: string, own: Colors, pick: () => void) => (
    <label key={id || 'model'} className="mpe-tone">
      <input type="radio" name="mpe-palette" checked={theme.palette === id} onChange={pick} />
      <Swatches colors={own} /><strong>{name}</strong><span className="tiny muted">{description}</span>
    </label>
  );
  return (
    <Card title="Palette du site" sub="Choisissez une ambiance ou créez la vôtre. L’aperçu change tout de suite, votre site seulement après l’enregistrement.">
      <h3 className="mpe-sub" id="mpe-tones">Ambiance</h3>
      <div className="mpe-tones" role="radiogroup" aria-labelledby="mpe-tones">
        {choice('', 'Couleurs du modèle', 'Rendu d’origine', base, () => choose('', EMPTY_THEME))}
        {PALETTES.map((item) => choice(item.id, item.name, item.description, item, () => choose(item.id, item)))}
        {choice('custom', 'Ma palette', 'Vos trois couleurs', colors, () => choose('custom', colors))}
      </div>

      <h3 className="mpe-sub">Vos couleurs</h3>
      <div className="mpe-colors">
        {COLORS.map(({ key, label, hint }) => (
          <div className="form-field" key={key}>
            <label htmlFor={`mpe-c-${key}`}>{label}</label>
            <div className="mpe-color">
              <input type="color" aria-label={`${label}, sélecteur`} value={colors[key]} onChange={(e) => { setTyped((now) => ({ ...now, [key]: undefined })); paint(key, e.target.value); }} />
              <input id={`mpe-c-${key}`} value={typed[key] ?? colors[key]} maxLength={7} spellCheck={false} aria-invalid={typed[key] !== undefined && !hexColor(typed[key])}
                onChange={(e) => { const value = e.target.value; setTyped((now) => ({ ...now, [key]: value })); const hex = hexColor(value.startsWith('#') ? value : `#${value}`); if (hex) paint(key, hex); }}
                onBlur={() => setTyped((now) => ({ ...now, [key]: undefined }))} />
            </div>
            <span className="tiny muted">{hint}</span>
          </div>
        ))}
      </div>
      <p className="tiny muted">Une nuance trop claire ou trop foncée est ajustée automatiquement pour que vos textes restent lisibles.</p>

      <h3 className="mpe-sub" id="mpe-fonts">Police du site</h3>
      <div className={`mpe-tones ${fonts}`} role="radiogroup" aria-labelledby="mpe-fonts">
        {[{ id: '', name: 'Police du modèle', description: 'Rendu d’origine', head: '', weight: 700 }, ...FONTS].map((item) => (
          <label key={item.id || 'model'} className="mpe-tone">
            <input type="radio" name="mpe-font" checked={theme.font === item.id} onChange={() => onChange({ ...theme, font: item.id })} />
            <strong className="mpe-sample" style={item.head ? { fontFamily: `var(--font-mp-${item.head})`, fontWeight: item.weight } : undefined}>{item.name}</strong>
            <span className="tiny muted">{item.description}</span>
          </label>
        ))}
      </div>

      <div className="mpe-apply">
        <button type="button" className="btn primary" disabled={busy || !changed} onClick={onSave}>{busy ? 'Patientez…' : 'Enregistrer la palette'}</button>
        <button type="button" className="btn ghost" disabled={busy || !changed} onClick={() => { setTyped({}); onCancel(); }}>Annuler</button>
        <a className="btn ghost mpe-see" href="#mpe-preview">Voir l’aperçu</a>
        <span className="small muted">{changed ? (online ? 'Aperçu seulement : votre site n’a pas encore changé.' : 'Aperçu seulement : rien n’est enregistré.') : 'Palette enregistrée.'}</span>
        {message ? <p className="small" role={message.ok ? 'status' : 'alert'} style={{ margin: 0, flexBasis: '100%', color: message.ok ? undefined : '#c0262d' }}>{message.text}</p> : null}
      </div>
    </Card>
  );
}
