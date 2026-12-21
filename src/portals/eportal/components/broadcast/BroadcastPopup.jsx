import { useEffect, useState } from "react";
import { getMyBroadcasts, markBroadcastRead } from "../../services/broadcastService";
import { notifyError } from "../../../../shared/services/alertService";
import { broadcastHtml } from "./broadcastHtml";
import "./broadcast.css";

/*
 * Broadcast messages for the logged-in employee (written in Maintenance > Broadcast Messages).
 * Loaded once when ePortal opens (MainLayout); the unread ones are shown one after another,
 * urgent first. "OK, got it" records the read, so it is not shown again; the close button
 * only hides it until the next login / page reload.
 */

const ICON = { I: "ti-info-circle", A: "ti-alert-triangle", U: "ti-alert-octagon" };

const BroadcastPopup = () => {
  const [messages, setMessages] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getMyBroadcasts()
      .then((res) => {
        if (alive && res?.status && Array.isArray(res.data)) setMessages(res.data);
      })
      .catch(() => {}); // a popup that cannot load must not disturb the page
    return () => {
      alive = false;
    };
  }, []);

  if (!messages.length) return null;
  const msg = messages[0];
  const type = ICON[msg.msgType] ? msg.msgType : "I";
  const next = () => setMessages((list) => list.slice(1));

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
                {msg.showFrom && <span className="bc-sender-date">{msg.showFrom}</span>}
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
