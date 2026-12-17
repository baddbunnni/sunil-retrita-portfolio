/** Only allow plain https links from scraped data, never javascript: or data: URLs. */
export const safeUrl = (u?: string | null) => (u && /^https:\/\//i.test(u) ? u : undefined);
