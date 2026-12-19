/** Filled in by vite.config.ts from the VERSION file. */
declare const __APP_VERSION__: string;

/** A file's text, bundled in (Vite's ?raw import): the start screen's drawing. */
declare module '*.svg?raw' {
  const text: string;
  export default text;
}
