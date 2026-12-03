import { useEffect, useState } from "react";

const CHANNEL = "sdlhub-epp-tabs";
const PING_MS = 4000; // each EPP tab says "I'm here" this often
const STALE_MS = 10000; // a tab not heard from for this long is gone (closed / crashed)
// One id per browser tab (the header mounts the switcher twice: desktop and mobile).
const TAB_ID = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/*
 * How many other browser tabs have EPP open (same browser, same site). The EPP site lives
 * in the server session shared by all tabs, so switching it in one tab would silently
 * change it under the others; the switcher uses this to allow switching only when EPP is
 * open in this tab alone.
 *
 * Tabs talk over a BroadcastChannel: "hello" on open (others answer "here"), "here" every
 * few seconds, "bye" on close. Returns 0 when BroadcastChannel isn't available.
 */
export const useEppOtherTabs = () => {
  const [others, setOthers] = useState(0);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return undefined;

    const id = TAB_ID;
    const channel = new BroadcastChannel(CHANNEL);
    const seen = new Map(); // tab id -> last heard (ms)

    const refresh = () => {
      const now = Date.now();
      seen.forEach((at, tab) => now - at > STALE_MS && seen.delete(tab));
      setOthers(seen.size);
    };
    const send = (type) => channel.postMessage({ type, id });

    channel.onmessage = ({ data }) => {
      if (!data || data.id === id) return;
      if (data.type === "bye") seen.delete(data.id);
      else {
        seen.set(data.id, Date.now());
        if (data.type === "hello") send("here"); // let the new tab know about this one
      }
      refresh();
    };

    send("hello");
    const timer = setInterval(() => {
      send("here");
      refresh();
    }, PING_MS);
    const bye = () => send("bye");
    window.addEventListener("pagehide", bye);

    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", bye);
      bye();
      channel.close();
    };
  }, []);

  return others;
};
