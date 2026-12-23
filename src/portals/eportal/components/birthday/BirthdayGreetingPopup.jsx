import { useEffect, useState } from "react";
import {
  getMyBirthdayGreeting,
  thankBirthdayGreeting,
} from "../../services/birthdayGreetingService";
import { notifyError } from "../../../../shared/services/alertService";
import { sanitizeHtml } from "../../../../shared/utils/safeHtml";
import { OPEN_BIRTHDAY_WISHES_EVENT } from "./ReceivedWishes";
import "./birthdayGreeting.css";

/*
 * "Happy Birthday" / "Happy Work Anniversary" popup (text from Maintenance > Birthday &
 * Anniversary Greetings). Loaded once when ePortal opens (MainLayout), above the broadcast popup;
 * both on the same day: the birthday first. "Thank you!" records it, so it is not shown again
 * for that occasion; the close button only hides it until the next login.
 */

const CONFETTI = 18;

/* The card itself; also the admin page's preview (preview: no confetti fall delay, no wishes). */
export const BirthdayGreetingCard = ({
  greeting,
  onThanks,
  onClose,
  saving = false,
  preview = false,
}) => (
  <div
    className={`modal fade show d-block bdg-popup ${greeting.type === "W" ? "bdg-type-W" : ""}`}
    tabIndex="-1"
    role="dialog"
    aria-modal="true"
    aria-labelledby="bdg-title"
  >
    <div className="modal-dialog modal-dialog-centered" role="document">
      <div className="modal-content">
        <div className="bdg-hero">
          <div className="bdg-confetti" aria-hidden="true">
            {Array.from({ length: CONFETTI }, (_, i) => (
              <span key={i} style={{ "--i": i }} />
            ))}
          </div>
          <button
            type="button"
            className="bdg-close"
            onClick={onClose}
            disabled={saving}
            aria-label={
              preview ? "Close preview" : "Close (show again next time)"
            }
            title={preview ? "Close preview" : "Close (show again next time)"}
          >
            <i className="ti ti-x" />
          </button>
          <span className="bdg-cake" aria-hidden="true">
            <i
              className={`ti ${greeting.type === "W" ? "ti-award" : "ti-cake"}`}
            />
          </span>
          {greeting.type === "W" && greeting.years > 0 && (
            <div className="bdg-years">
              {greeting.years} year{greeting.years === 1 ? "" : "s"} with us
            </div>
          )}
          <h4 className="bdg-title" id="bdg-title">
            {greeting.title}
          </h4>
        </div>

        <div className="bdg-body">
          {/* Cleaned on save (gpCleanHtml) and again here */}
          <div
            className="bdg-text"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(greeting.message) }}
          />
          {greeting.signedBy && (
            <div className="bdg-sign">— {greeting.signedBy}</div>
          )}
        </div>

        <div className="bdg-foot">
          {greeting.wishCount > 0 ? (
            <button
              type="button"
              className="btn btn-link bdg-wishes p-0"
              onClick={() => {
                onThanks?.(false);
                window.dispatchEvent(new Event(OPEN_BIRTHDAY_WISHES_EVENT));
              }}
              disabled={saving}
            >
              <i className="ti ti-heart me-1" aria-hidden="true" />
              {greeting.wishCount} colleague
              {greeting.wishCount === 1 ? " has" : "s have"} wished you
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            className="btn btn-primary bdg-thanks"
            onClick={() => onThanks?.(true)}
            disabled={saving}
          >
            {saving ? "Saving..." : "Thank you! 🎉"}
          </button>
        </div>
      </div>
    </div>
  </div>
);

const BirthdayGreetingPopup = () => {
  const [greetings, setGreetings] = useState([]); // birthday first, then work anniversary
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getMyBirthdayGreeting()
      .then((res) => {
        if (!alive || !res?.status) return;
        const d = res.data;
        // Older backend: one birthday greeting, or null
        setGreetings(
          Array.isArray(d?.greetings)
            ? d.greetings
            : d?.title
              ? [{ ...d, type: "B" }]
              : [],
        );
      })
      .catch(() => {}); // a greeting that cannot load must not disturb the page
    return () => {
      alive = false;
    };
  }, []);

  if (!greetings.length) return null;
  const greeting = greetings[0];
  const next = () => setGreetings((list) => list.slice(1));

  // "Thank you!" or "N colleagues have wished you" (then the wishes open): both record it.
  const thank = async (showError) => {
    setSaving(true);
    try {
      const res = await thankBirthdayGreeting(greeting.type || "B");
      if (!res?.status && showError) {
        notifyError(res?.message || "Unable to save. Please try again.");
        return;
      }
      next();
    } catch (error) {
      if (showError)
        notifyError(error?.message || "Unable to save. Please try again.");
      else next();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BirthdayGreetingCard
      key={greeting.type}
      greeting={greeting}
      onThanks={thank}
      onClose={next}
      saving={saving}
    />
  );
};

export default BirthdayGreetingPopup;
