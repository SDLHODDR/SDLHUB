/*
 * The old EPP and SFM portals send their "Forgot password?" link to this app's
 * /forgot-password page. After the reset the user goes back to the login they came from.
 *
 * The portal is known from the page that linked here (document.referrer), or from
 * ?from=epp / ?from=sfm in the link. Only the portals listed here are ever opened.
 */
const OLD_PORTALS = {
  epp: { name: "EPP", loginUrl: "https://epp.sdlindia.com/", hosts: ["epp.sdlindia.com"] },
  sfm: { name: "SFM", loginUrl: "https://teamsdl.in/", hosts: ["teamsdl.in", "www.teamsdl.in"] },
};

/** The old portal the user came from, or null for SDL Hub's own login. */
export const getReturnPortal = () => {
  const from = new URLSearchParams(window.location.search).get("from")?.toLowerCase();
  if (Object.keys(OLD_PORTALS).includes(from)) return OLD_PORTALS[from];

  try {
    const host = new URL(document.referrer).hostname;
    return Object.values(OLD_PORTALS).find((portal) => portal.hosts.includes(host)) || null;
  } catch {
    return null; // opened directly: no referrer
  }
};
