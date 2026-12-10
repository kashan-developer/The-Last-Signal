/** Game branding. Replace logo/image paths to rebrand without touching gameplay code. */
export const BRANDING = {
  title: 'The Last Signal',
  tagline: 'Some transmissions should never be answered.',
  studio: 'The Last Signal Team',
  version: '1.0.0',
  logo: 'assets/images/branding/logo.svg',
  menuBackgroundChapter: 1,
  /** Public website pages (deploy the /website folder, then update these URLs). */
  links: {
    privacy: 'https://example.com/the-last-signal/privacy/',
    terms: 'https://example.com/the-last-signal/terms/',
    support: 'https://example.com/the-last-signal/support/',
    dataDeletion: 'https://example.com/the-last-signal/data-deletion/',
  },
} as const;
