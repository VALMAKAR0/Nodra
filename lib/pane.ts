/** Zweite Seite im geteilten Bild: läuft in einem eigenen Fenster unter /pane/ und teilt sich nur die Datenbank */
export const isPane = () => typeof window !== "undefined" && /^\/pane\/?$/.test(window.location.pathname);

export const paneUrl = (id: string) => `/pane/?id=${encodeURIComponent(id)}`;
