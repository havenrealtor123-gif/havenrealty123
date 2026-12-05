// Property illustration, ported from the prototype's `house()` (exterior view).
// If a real uploaded photo exists it is shown instead, otherwise a themed vector
// illustration is drawn so every listing has a consistent visual.

const COLORS = ['#d9e7ef', '#d1e4ea', '#e6e2d2', '#d8e3ee', '#e5e3db', '#dce5eb'];
const WALLS = ['#eee8df', '#e3e5e2', '#f4e8d6', '#eae9e3', '#e6d8c6', '#d4dfe3'];
const ROOFS = ['#39434a', '#52606b', '#7b5345', '#303c49', '#64574f', '#48575f'];

function themeOf(id: string): number {
  let s = 0;
  for (const c of id) s += c.charCodeAt(0);
  return s % 6;
}

export function PropertyThumb({ id, address, photo }: { id: string; address: string; photo?: string }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt={address} />;
  }
  const k = themeOf(id);
  const sky = COLORS[k];
  const wall = WALLS[k];
  const roof = ROOFS[k];
  const roofPath =
    k === 1 || k === 5 ? 'M60 108h360v18H60z M115 52h250v70H115z' : 'M48 124 169 45 293 124z M235 123 340 67 429 123z';

  return (
    <svg viewBox="0 0 480 270" role="img" aria-label={`Illustration extérieure de ${address}`}>
      <rect width="480" height="270" fill={sky} />
      <circle cx="398" cy="45" r="28" fill="#fff5d8" opacity=".8" />
      <path d="M0 145Q90 90 170 150T320 140T480 130V270H0" fill="#9eae91" />
      <rect y="205" width="480" height="65" fill="#a1b28b" />
      <path d="M0 252 480 230v40H0" fill="#c8c3b9" />
      <path d="M210 213h72l55 57H156z" fill="#e1d8ca" />
      <rect x="68" y="119" width="344" height="98" fill={wall} />
      <path d={roofPath} fill={roof} />
      {k === 1 || k === 5 ? <path d="M123 62h234v12H123" fill="#b2c3c6" /> : null}
      <rect x="91" y="137" width="70" height="57" fill="#607985" stroke="#fff" strokeWidth="5" />
      <path d="M126 139v53m-33-28h66" stroke="#eee" strokeWidth="3" />
      <rect x="190" y="134" width="52" height="83" fill="#916f57" stroke="#f5f0e9" strokeWidth="5" />
      <rect x="269" y="137" width="117" height="57" fill="#6d8992" stroke="#fff" strokeWidth="5" />
      <path d="M308 140v52m38-52v52m-74-26h111" stroke="#eee" strokeWidth="3" />
      <path d="M69 213h343v7H69" fill="#7f8175" />
      <g fill="#526e55">
        <circle cx="45" cy="192" r="22" />
        <circle cx="430" cy="186" r="28" />
        <circle cx="18" cy="205" r="16" />
        <circle cx="400" cy="207" r="12" />
      </g>
      <path d="M43 198v30m385-39v37" stroke="#786453" strokeWidth="5" />
      <g fill="#78906a">
        <ellipse cx="112" cy="216" rx="24" ry="9" />
        <ellipse cx="367" cy="215" rx="23" ry="9" />
      </g>
    </svg>
  );
}
