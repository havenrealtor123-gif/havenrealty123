import { Instrument_Sans, Source_Serif_4 } from 'next/font/google';

// CRM typefaces, self-hosted by Next. Only the agent CRM shell uses them.
const serif = Source_Serif_4({ subsets: ['latin'], display: 'swap', variable: '--font-crm-serif' });
const sans = Instrument_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-crm-sans' });

export const crmFonts = `${serif.variable} ${sans.variable}`;
