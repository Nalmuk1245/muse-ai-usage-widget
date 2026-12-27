// Neutral monograms, drawn for this project. They are not the services' logos.
const mono = (path) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><rect x="1" y="1" width="22" height="22" rx="7" fill="var(--c)"/><path d="${path}" stroke="var(--on)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const ICONS = {
  muse: mono("M7 16.5V8l5 5.2L17 8v8.5"),
  gpt: mono("M16.6 9.2A5 5 0 1 0 17 13h-4"),
  claude: mono("M16.4 8.6a5 5 0 1 0 0 6.8"),
};
