import { useEffect, useRef, useState } from "react";
import { getBirthdayWishes, markWishesRead, reactToBirthdayWish } from "../../services/dashboardService";
import { STOREIMAGES } from "../../../../shared/assets/assets";
import { handleError } from "../../../../shared/services/errorHandler";
import CancelButton from "../../../../shared/components/buttons/CancelButton";

const DEFAULT_AVATAR = STOREIMAGES.PROFILE.AVATAR_1;

// REPLY_MSG is NVARCHAR2(500): 500 characters (birthdayWishReact.php)
const REPLY_MAX = 500;
const QUICK_REPLIES = ["Thank you! 😊", "Thank you so much for the wishes!", "Thanks a lot! 🙏"];

/*
 * Like and "Say thanks" under one wish. The colleague who sent it is notified of the
 * first like and of the reply (bell icon). One reply per wish; a like can be taken back.
 */
const WishActions = ({ wish, onChange }) => {
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const send = async (action, message = "") => {
    if (action === "thank" && !message.trim()) {
      setError("Please write your reply.");
      return;
    }
    setBusy(action);
    setError("");
    try {
      const res = await reactToBirthdayWish(wish.id, action, message.trim());
      if (!res?.status) {
        setError(res?.message || "Unable to save. Please try again.");
        return;
      }
      onChange({ liked: res.data?.liked ?? wish.liked, reply: res.data?.reply ?? wish.reply });
      if (action === "thank") setWriting(false);
    } catch (err) {
      handleError(err, {
        context: "Birthday wish reaction",
        fallback: "Unable to save. Please try again.",
        notify: false,
        onError: setError,
      });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="bw-actions">
      <div className="bw-actions-row">
        <button
          type="button"
          className={`bw-action ${wish.liked ? "is-liked" : ""}`}
          aria-pressed={wish.liked}
          title={wish.liked ? "Unlike" : `Like ${wish.from_name}'s wish`}
          disabled={Boolean(busy)}
          onClick={() => send(wish.liked ? "unlike" : "like")}
        >
          <i className={`ti ${wish.liked ? "ti-heart-filled" : "ti-heart"}`} aria-hidden="true" />
          {wish.liked ? "Liked" : "Like"}
        </button>
        {!wish.reply && !writing && (
          <button type="button" className="bw-action" disabled={Boolean(busy)} onClick={() => setWriting(true)}>
            <i className="ti ti-message-reply" aria-hidden="true" />
            Say thanks
          </button>
        )}
      </div>

      {wish.reply && (
        <div className="bw-reply">
          <span className="bw-reply-label">
            <i className="ti ti-arrow-back-up me-1" aria-hidden="true" />
            You replied{wish.reply_on ? ` · ${wish.reply_on}` : ""}
          </span>
          <p className="mb-0">{wish.reply}</p>
        </div>
      )}

      {writing && !wish.reply && (
        <div className="bw-compose">
          <div className="bw-quick">
            {QUICK_REPLIES.map((q) => (
              <button key={q} type="button" className="bw-chip" onClick={() => { setText(q); setError(""); }}>
                {q}
              </button>
            ))}
          </div>
          <textarea
            className={`form-control form-control-sm ${error ? "is-invalid" : ""}`}
            rows={2}
            maxLength={REPLY_MAX}
            placeholder={`Write a thank-you note to ${wish.from_name}`}
            value={text}
            onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) setError(""); }}
            autoFocus
          />
          {error && <div className="invalid-feedback d-block">{error}</div>}
          <div className="bw-compose-foot">
            <small className="text-muted">{text.length} / {REPLY_MAX}</small>
            <div className="d-flex gap-2">
              <CancelButton className="btn-sm" disabled={busy === "thank"} onClick={() => { setWriting(false); setError(""); }} />
              <button type="button" className="btn btn-sm btn-primary" disabled={busy === "thank"} onClick={() => send("thank", text)}>
                <i className="ti ti-send me-1" aria-hidden="true" />
                {busy === "thank" ? "Sending..." : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
      {error && !writing && <div className="text-danger small mt-1">{error}</div>}
    </div>
  );
};

/**
 * Header cake icon + "You have received birthday wishes" popup
 * (old ePortal: myspace/inc/ui.php).
 * The icon shows for 30 days from the birthday (while wishes exist). The red badge is
 * the number of UNREAD wishes (EPT_USER_MESSAGES.READ_ON is null). Opening the popup
 * marks them read in the database, so the badge is 0 on every browser; a new wish
 * brings it back. Each wish can be liked and answered with a thank-you note.
 */
/* Other components (the birthday greeting popup) open the wishes with this event. */
export const OPEN_BIRTHDAY_WISHES_EVENT = "eportal:open-birthday-wishes";

const ReceivedWishes = () => {
  const iconRef = useRef(null);
  const [wishes, setWishes] = useState([]);
  const [reactions, setReactions] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    getBirthdayWishes()
      .then((res) => {
        if (alive && res?.status) {
          setWishes(res.data?.wishes || []);
          setReactions(res.data?.reactions === true);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const unread = wishes.filter((w) => !w.read).length;

  const openWishes = () => {
    setOpen(true);
    if (unread === 0) return;
    markWishesRead()
      .then((res) => {
        if (res?.status) setWishes((list) => list.map((w) => ({ ...w, read: true })));
      })
      .catch(() => {}); // badge just stays until the next try
  };

  // The header has this icon twice (desktop and mobile bar): only the visible one opens.
  const openRef = useRef(openWishes);
  useEffect(() => {
    openRef.current = openWishes;
  });
  useEffect(() => {
    const onOpen = () => iconRef.current?.offsetParent && openRef.current();
    window.addEventListener(OPEN_BIRTHDAY_WISHES_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_BIRTHDAY_WISHES_EVENT, onOpen);
  }, []);

  if (wishes.length === 0) return null;

  return (
    <>
      <a
        ref={iconRef}
        href="#"
        role="button"
        className="nav-link btn btn-link p-0 position-relative me-3"
        title={unread ? `${unread} new birthday wish${unread > 1 ? "es" : ""}` : "Birthday wishes"}
        onClick={(e) => {
          e.preventDefault();
          openWishes();
        }}
      >
        <i className="ti ti-cake fs-22" />
        {unread > 0 && (
        <span
          className="badge rounded-pill bg-danger position-absolute"
          style={{
            top: "-10px",
            right: "-12px",
            fontSize: "10px",
            minWidth: "18px",
            height: "18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 4px",
            lineHeight: 1,
          }}
        >
          {unread}
        </span>
        )}
      </a>

      {open && (
        <>
          <div className="modal fade show d-block" role="dialog" aria-modal="true" onClick={() => setOpen(false)}>
            <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" onClick={(e) => e.stopPropagation()}>
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title fw-bold">
                    🎉 You have received birthday wishes from your colleagues! 🎂
                  </h5>
                  <button
                    type="button"
                    className="btn-close custom-btn-close p-0"
                    onClick={() => setOpen(false)}
                    aria-label="Close"
                  >
                    <i className="ti ti-x" />
                  </button>
                </div>

                <div className="modal-body">
                  {wishes.map((w, i) => (
                    <div
                      key={`${w.from_code}-${i}`}
                      className={`d-flex gap-3 py-3 ${i < wishes.length - 1 ? "border-bottom" : ""}`}
                    >
                      <img
                        src={w.profile_image || DEFAULT_AVATAR}
                        alt={w.from_name}
                        width={48}
                        height={48}
                        className="rounded-circle flex-shrink-0"
                        style={{ width: 48, height: 48, objectFit: "cover", alignSelf: "flex-start" }}
                        onError={(e) => {
                          if (e.currentTarget.src !== DEFAULT_AVATAR) {
                            e.currentTarget.src = DEFAULT_AVATAR;
                          }
                        }}
                      />
                      <div className="flex-grow-1" style={{ minWidth: 0 }}>
                        <div className="d-flex justify-content-between gap-2 flex-wrap">
                          <span className="fw-semibold">{w.from_name}</span>
                          <small className="text-muted">{w.sent_on}</small>
                        </div>
                        <p className="mb-0 mt-1" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {w.message}
                        </p>
                        {reactions && (
                          <WishActions
                            wish={w}
                            onChange={(patch) =>
                              setWishes((list) => list.map((x) => (x.id === w.id ? { ...x, ...patch } : x)))
                            }
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}
    </>
  );
};

export default ReceivedWishes;
