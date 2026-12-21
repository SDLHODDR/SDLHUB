import { useEffect, useRef, useState } from "react";
import { getMyBroadcasts, markBroadcastRead } from "../../services/broadcastService";
import { notifyError } from "../../../../shared/services/alertService";
import { broadcastHtml } from "./broadcastHtml";
import "./broadcast.css";

/*
 * Broadcast messages for the logged-in employee (written in Maintenance > Broadcast Messages).
 * Loaded when ePortal opens (MainLayout) and checked every few seconds (see CHECK_MS); the unread ones
 * are shown one after another, the first broadcast first. "OK, got it" records the read, so it is not shown again; the close button
 * only hides it until the next login / page reload.
 */

const ICON = { I: "ti-info-circle", A: "ti-alert-triangle", U: "ti-alert-octagon" };

// New messages for someone already logged in, without a refresh:
//  - every CHECK_MS "anything new since <stamp>?" (answered from a small file on the server,
//    no database query) and, when something changed, the messages themselves;
//  - every FULL_MS a full load anyway (a message whose From date has just started);
//  - at once when they come back to the tab.
// Only while the tab is visible. Requests do not count as activity: an idle session still ends.
const CHECK_MS = 15 * 1000;
const FULL_MS = 5 * 60 * 1000;

const BroadcastPopup = () => {
  const [messages, setMessages] = useState([]);
  const [saving, setSaving] = useState(false);
  // Closed with X or acknowledged in this page: not added back by the next check
  const doneIds = useRef(new Set());

  useEffect(() => {
    let alive = true;
    let stamp = "";
    let lastFull = 0;
    let busy = false;

    const load = async (full) => {
      if (busy) return;
      busy = true;
      try {
        const res = await getMyBroadcasts(full ? undefined : stamp);
        const d = res?.status ? res.data : null;
        if (!alive || !d) return;
        // Older backend: a plain list
        const list = Array.isArray(d) ? d : d.unchanged ? null : d.messages;
        if (!Array.isArray(d) && d.stamp) stamp = String(d.stamp);
        if (!list) return;
        if (full) lastFull = Date.now();
        // The server's list as it is (one the admin closed goes too), minus the ones done here
        setMessages(list.filter((m) => !doneIds.current.has(String(m.id))));
      } catch {
        // a popup that cannot load must not disturb the page
      } finally {
        busy = false;
      }
    };

    load(true);
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      load(Date.now() - lastFull >= FULL_MS);
    };
    const timer = setInterval(tick, CHECK_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  if (!messages.length) return null;
  const msg = messages[0];
  const type = ICON[msg.msgType] ? msg.msgType : "I";
  const next = () => {
    doneIds.current.add(String(msg.id));
    setMessages((list) => list.slice(1));
  };

  const acknowledge = async () => {
    setSaving(true);
    try {
      const res = await markBroadcastRead(msg.id);
      if (!res?.status) {
        notifyError(res?.message || "Unable to save. Please try again.");
        return;
      }
      next();
    } catch (error) {
      notifyError(error?.message || "Unable to save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const sender = msg.by || "ePortal Admin";
  const initials = sender
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  return (
    <div
      className={`modal fade show d-block bc-popup bc-type-${type}`}
      tabIndex="-1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bc-popup-title"
    >
      <div className="modal-dialog modal-dialog-centered" role="document">
        <div className="modal-content" key={msg.id}>
          <div className="bc-hero">
            <button
              type="button"
              className="bc-hero-close"
              onClick={next}
              disabled={saving}
              aria-label="Close (show again next time)"
              title="Close (show again next time)"
            >
              <i className="ti ti-x" />
            </button>
            <div className="bc-hero-row">
              <span className="bc-hero-icon" aria-hidden="true">
                <i className={`ti ${ICON[type]}`} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="bc-hero-eyebrow">
                  <i className="ti ti-speakerphone" aria-hidden="true" /> Announcement · {msg.typeLabel || "Information"}
                </div>
                <h5 className="bc-hero-title" id="bc-popup-title">
                  {msg.title}
                </h5>
              </div>
            </div>
          </div>

          <div className="bc-body">
            {/* Cleaned on save (gpCleanHtml) and again here (sanitizeHtml) */}
            <div className="bc-text bc-rich" dangerouslySetInnerHTML={{ __html: broadcastHtml(msg.message) }} />
          </div>

          <div className="bc-foot">
            <div className="bc-sender">
              <span className="bc-avatar" aria-hidden="true">
                {initials || "A"}
              </span>
              <span>
                <span className="bc-sender-name">{sender}</span>
                {msg.sentAt && <span className="bc-sender-date">{msg.sentAt}</span>}
              </span>
            </div>
            <div className="d-flex align-items-center gap-3">
              {messages.length > 1 && (
                <span className="bc-steps" title={`${messages.length} messages`}>
                  {messages.slice(0, 5).map((m, i) => (
                    <span key={m.id} className={i === 0 ? "is-current" : ""} />
                  ))}
                  {messages.length > 5 && <small>+{messages.length - 5}</small>}
                </span>
              )}
              <button type="button" className="btn btn-primary bc-ok" onClick={acknowledge} disabled={saving}>
                {saving ? (
                  "Saving..."
                ) : (
                  <>
                    <i className="ti ti-check me-1" aria-hidden="true" />
                    {messages.length > 1 ? "OK, next" : "OK, got it"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BroadcastPopup;
