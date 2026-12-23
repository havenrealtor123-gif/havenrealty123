import { Figtree, Gabarito, Marcellus, Newsreader, Outfit, Urbanist } from 'next/font/google';

// Self-hosted by Next. Not preloaded: this route also serves the website models,
// which must not download fonts they never use.
const essentiel = Urbanist({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-essentiel' });
const immersion = Outfit({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-immersion' });
const carnet = Newsreader({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-carnet' });
const carnetText = Figtree({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-carnet-text' });
const riviera = Marcellus({ weight: '400', subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-riviera' });
const mosaique = Gabarito({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-mosaique' });

export const micropageFonts = {
  essentiel: essentiel.variable,
  immersion: immersion.variable,
  carnet: `${carnet.variable} ${carnetText.variable}`,
  riviera: `${riviera.variable} ${carnetText.variable}`,
  mosaique: mosaique.variable,
};
