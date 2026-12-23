import { Cormorant_Garamond, DM_Sans, Figtree, Gabarito, Lora, Marcellus, Montserrat, Newsreader, Outfit, Playfair_Display, Poppins, Urbanist } from 'next/font/google';

// Self-hosted by Next. Not preloaded: this route also serves the website models,
// which must not download fonts they never use.
const essentiel = Urbanist({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-essentiel' });
const immersion = Outfit({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-immersion' });
const carnet = Newsreader({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-carnet' });
const carnetText = Figtree({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-carnet-text' });
const riviera = Marcellus({ weight: '400', subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-riviera' });
const mosaique = Gabarito({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-mosaique' });
// Only offered in "Palette du site".
const dmSans = DM_Sans({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-dm-sans' });
const montserrat = Montserrat({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-montserrat' });
const poppins = Poppins({ weight: ['400', '500', '600', '700'], subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-poppins' });
const playfair = Playfair_Display({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-playfair' });
const cormorant = Cormorant_Garamond({ weight: ['500', '600', '700'], subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-cormorant' });
const lora = Lora({ subsets: ['latin'], preload: false, display: 'swap', variable: '--font-mp-lora' });

export const micropageFonts = {
  essentiel: essentiel.variable,
  immersion: immersion.variable,
  carnet: `${carnet.variable} ${carnetText.variable}`,
  riviera: `${riviera.variable} ${carnetText.variable}`,
  mosaique: mosaique.variable,
};
/** Every font an agent can pick. A font file is only downloaded once a text uses it. */
export const allFonts = [essentiel, immersion, carnet, carnetText, riviera, mosaique, dmSans, montserrat, poppins, playfair, cormorant, lora].map((font) => font.variable).join(' ');
