export type MdFeatures = {
  gfm: boolean;
  math: boolean;
  breaks: boolean;
  emoji: boolean;
  slugs: boolean;
  autolink: boolean;
  runnable: boolean;
  /** Kept for stored-settings compatibility. Raw HTML is always
   *  shown as text now: a shared link must never run script in the
   *  reader's browser, so there is no switch that re-enables it. */
  html: boolean;
  highlight: boolean;
  mermaid: boolean;
};

export const DEFAULT_FEATURES: MdFeatures = {
  gfm: true,
  math: true,
  breaks: true,
  emoji: true,
  slugs: true,
  autolink: true,
  runnable: true,
  html: false,
  highlight: true,
  mermaid: true,
};
