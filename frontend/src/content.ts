/**
 * Text and choices for the website that the backend doesn't hold.
 * Prices, treatments, stylists, opening hours, address, phone and email come from the staff dashboard.
 */
export const content = {
  tagline: 'Hair · Colour · Care',
  heroTitle: 'Your Hair, Your Style, Your Confidence.',
  intro:
    'A calm place for considered cuts, natural colour and hair that still looks good weeks later. We listen first, then pick up the scissors.',

  /** The two labels pointing at the barber pole */
  heroLabels: ['Considered cuts', 'Natural colour'] as [string, string],

  /** Shown on the homepage, by name as written in the dashboard. Unknown names are skipped. */
  signatureServices: ["Women's cut & blow-dry", 'Balayage', 'Full colour', 'Bond repair treatment'],

  about: [
    'Salon Viva is built around one idea: good hair starts with a good conversation. Every appointment begins with time to talk about your hair, your routine and what you would like to change.',
    'We prefer quiet, lasting results. Cuts that grow out well, colour that suits your skin, and honest advice about what your hair needs and what it does not.',
  ],
  values: [
    { title: 'Listen', text: 'We start with a consultation, so you know the plan, the time and the price before we begin.' },
    { title: 'Craft', text: 'Your time is your own. We leave room between appointments so nothing is rushed.' },
    { title: 'Care', text: 'We look after the condition of your hair first. Style follows from that.' },
  ],

  /** Extra details per stylist, by name in lower case. Example: maja: { experience: '8 years', specialities: ['Balayage'] } */
  stylists: {} as Record<string, { experience?: string; specialities?: string[] }>,

  /** Genuine customer reviews only. The section stays hidden while this is empty. */
  testimonials: [] as { quote: string; name: string }[],

  /** Full addresses, e.g. https://instagram.com/yoursalon. Empty ones are hidden. */
  social: { Instagram: '', Facebook: '', TikTok: '' } as Record<string, string>,

  /** Shown on the Pay now card. Add 'MobilePay' once it is switched on in your Stripe account. */
  payNowMethods: ['Credit or debit card'],
};

export const GALLERY = [
  { id: 'haircuts', label: 'Haircuts' },
  { id: 'colour', label: 'Hair colouring' },
  { id: 'balayage', label: 'Balayage' },
  { id: 'highlights', label: 'Highlights' },
  { id: 'styling', label: 'Styling' },
  { id: 'salon', label: 'Salon interior' },
] as const;
