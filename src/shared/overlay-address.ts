/** Split a chat or alerts overlay URL into the combined page and the two older pages. */
export function overlayLinks(pageUrl: string): { combined: string; alerts: string; chat: string } {
  const base = pageUrl.replace(/\/overlay(?:\/(?:alerts|chat))?\/?$/, "");
  if (!base || base === pageUrl) return { combined: pageUrl, alerts: pageUrl, chat: pageUrl };
  return {
    combined: `${base}/overlay`,
    alerts: `${base}/overlay/alerts`,
    chat: `${base}/overlay/chat`,
  };
}
