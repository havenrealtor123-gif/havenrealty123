'use client';

import { isPaletteColor as hex, paletteText } from '../core/palette';

export type SitePalette = { primary: string; secondary: string; accent: string };

const palettes: { name: string; colors: SitePalette }[] = [
  { name: 'Riviera', colors: { primary: '#17324D', secondary: '#F5F1E8', accent: '#C49A59' } },
  { name: 'Océan', colors: { primary: '#103F4C', secondary: '#EAF3F2', accent: '#19A7A0' } },
  { name: 'Émeraude', colors: { primary: '#143D35', secondary: '#EFF3EC', accent: '#B69862' } },
  { name: 'Terracotta', colors: { primary: '#5B342A', secondary: '#FAF1E9', accent: '#C7734E' } },
  { name: 'Nuit & or', colors: { primary: '#242321', secondary: '#F5F0E7', accent: '#B99B52' } },
];

export function SitePalettePicker({ value, onChange, disabled = false, inputNames = false }: { value: SitePalette; onChange: (value: SitePalette) => void; disabled?: boolean; inputNames?: boolean }) {
  const selected = palettes.find(item => Object.keys(item.colors).every(key => item.colors[key as keyof SitePalette].toLowerCase() === value[key as keyof SitePalette].toLowerCase()))?.name;
  const safe = { primary: hex(value.primary) ? value.primary : palettes[0].colors.primary, secondary: hex(value.secondary) ? value.secondary : palettes[0].colors.secondary, accent: hex(value.accent) ? value.accent : palettes[0].colors.accent };
  const fields: { key: keyof SitePalette; label: string; hint: string }[] = [
    { key: 'primary', label: 'Couleur principale', hint: 'En-tête et bandeaux' },
    { key: 'secondary', label: 'Couleur secondaire', hint: 'Cartes et fonds clairs' },
    { key: 'accent', label: 'Couleur d’accent', hint: 'Boutons et liens' },
  ];
  return <section className="site-palette" aria-label="Couleurs du site">
    <div className="site-palette-heading"><div><h3>Couleurs de votre site</h3><p>Choisissez une ambiance ou créez votre propre palette.</p></div><span>3 couleurs</span></div>
    <div className="site-palette-presets" aria-label="Palettes suggérées">{palettes.map(item => <button type="button" key={item.name} className={selected === item.name ? 'selected' : ''} aria-pressed={selected === item.name} disabled={disabled} onClick={() => onChange(item.colors)}><span className="site-palette-dots"><i style={{ background: item.colors.primary }} /><i style={{ background: item.colors.secondary }} /><i style={{ background: item.colors.accent }} /></span>{item.name}</button>)}<button type="button" disabled={disabled} onClick={() => onChange({ primary: '', secondary: '', accent: '#3568e8' })}>Couleurs du modèle</button></div>
    <div className="site-palette-fields">{fields.map(({ key, label, hint }) => <label key={key}><strong>{label}</strong><span className="site-palette-input"><input type="color" aria-label={`Choisir ${label.toLowerCase()}`} value={safe[key]} disabled={disabled} onChange={event => onChange({ ...value, [key]: event.target.value })} /><input type="text" name={inputNames ? key : undefined} value={value[key]} maxLength={7} pattern="#[0-9a-fA-F]{6}" aria-label={label} disabled={disabled} onChange={event => onChange({ ...value, [key]: event.target.value })} /></span><small>{hint}</small>{value[key] && !hex(value[key]) && <em>Utilisez un code hexadécimal, par exemple #17324D.</em>}</label>)}</div>
    <div className="site-palette-preview"><div className="site-palette-preview-title">Aperçu de la palette</div><div className="site-palette-preview-header" style={{ background: safe.primary, color: paletteText(safe.primary) }}><strong>Votre agence</strong><span>Accueil&nbsp;&nbsp; Biens&nbsp;&nbsp; Contact</span></div><div className="site-palette-preview-body" style={{ background: safe.secondary, color: paletteText(safe.secondary) }}><div><span className="site-palette-preview-eyebrow" style={{ color: safe.accent }}>IMMOBILIER D’EXCEPTION</span><strong>Des lieux qui vous ressemblent.</strong><p>Une sélection pensée pour chaque projet de vie.</p><span className="site-palette-preview-button" style={{ background: safe.accent, color: paletteText(safe.accent) }}>Découvrir les biens →</span></div><div className="site-palette-preview-property"><span>VOTRE PROCHAIN CHAPITRE</span></div></div></div>
  </section>;
}
