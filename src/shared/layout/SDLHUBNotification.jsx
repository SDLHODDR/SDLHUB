import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation } from "react-router-dom";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../store/notificationSlice";
import { getPortalFromPath } from "../config/portalConfig";
import { formatDate } from "../utils/commonUtils";
import { isRequestDecision } from "../utils/notificationText";
import { NotificationMessage, renderDescription } from "./notificationMessage";


const SDLHUBNotification = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const activePortal = getPortalFromPath(location.pathname).key;
  const wrapperRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("unread");
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [selectedPortal, setSelectedPortal] = useState(null);
  const [markError, setMarkError] = useState(null); // { id, message }, shown inside that popup
  const { items, unreadCount, status, error, markingReadIds, markingAll } = useSelector(
    (state) => state.notifications,
  );

  useEffect(() => {
    dispatch(getNotifications(activePortal));
  }, [activePortal, dispatch]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        if (selectedNotification) {
          setSelectedNotification(null);
        } else {
          setIsOpen(false);
        }
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen, selectedNotification]);

  const unreadItems = useMemo(
    () => items.filter((item) => !(item.VIEWED_ON ?? item.viewed_on)),
    [items],
  );
  const archivedItems = useMemo(
    () => items.filter((item) => Boolean(item.VIEWED_ON ?? item.viewed_on)),
    [items],
  );
  const visibleItems = activeTab === "unread" ? unreadItems : archivedItems;

  // Moves the notification to the Archived tab and lowers the bell count.
  const markRead = async (id) => {
    setMarkError(null);
    const result = await dispatch(markNotificationRead({ id, portal: activePortal }));
    if (markNotificationRead.fulfilled.match(result)) return true;
    if (!result.meta?.condition) {
      setMarkError({ id, message: result.payload || "Unable to mark the notification as read." });
    }
    return false;
  };

  const handleOpenNotification = (item) => {
    setMarkError(null);
    setSelectedNotification(item);
    setSelectedPortal(activePortal);

    // A decision on a request needs no action here: opening it is reading it.
    const id = item.ID ?? item.id;
    const isUnread = !(item.VIEWED_ON ?? item.viewed_on);
    if (id != null && isUnread && isRequestDecision(item.ATTN_TYPE ?? item.attn_type)) markRead(id);
  };

  const handleMarkSelectedRead = async () => {
    const id = selectedNotification?.ID ?? selectedNotification?.id;
    if (id == null) return;

    if (await markRead(id)) setSelectedNotification(null);
  };

  const handleRetry = () => dispatch(getNotifications(activePortal));

  // Unread notifications move to Archived, where they can still be opened.
  const handleMarkAllRead = () => dispatch(markAllNotificationsRead({ portal: activePortal }));

  return (
    <div className="sdlhub-notification" ref={wrapperRef}>
      <button
        type="button"
        className="sdlhub-notification__trigger"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => setIsOpen((open) => !open)}
      >
        <i className="ti ti-bell fs-22" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="sdlhub-notification__count">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <section
          className="sdlhub-notification__panel notifications"
          role="dialog"
          aria-label="Notifications"
        >
          <header className="sdlhub-notification__header">
            <h2 className="notification-title">Notifications</h2>
            <button
              type="button"
              className="sdlhub-notification__close"
              aria-label="Close notifications"
              onClick={() => setIsOpen(false)}
            >
              <i className="ti ti-x" aria-hidden="true" />
            </button>
          </header>

          <div className="sdlhub-notification__tabs" role="tablist" aria-label="Notification status">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "unread"}
              className={activeTab === "unread" ? "is-active" : ""}
              onClick={() => setActiveTab("unread")}
            >
              Unread <span>{unreadItems.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "archived"}
              className={activeTab === "archived" ? "is-active" : ""}
              onClick={() => setActiveTab("archived")}
            >
              Archived <span>{archivedItems.length}</span>
            </button>
          </div>

          {activeTab === "unread" && unreadItems.length > 0 && (
            <div className="sdlhub-notification__bulk">
              <button
                type="button"
                className="sdlhub-notification__mark-all"
                disabled={markingAll}
                onClick={handleMarkAllRead}
              >
                <i className="ti ti-checks" aria-hidden="true" />
                {markingAll ? "Marking as read..." : "Mark all as read"}
              </button>
            </div>
          )}

          <div className="sdlhub-notification__content" role="tabpanel">
            {error && items.length > 0 && (
              <p className="sdlhub-notification__error" role="alert">{error}</p>
            )}
            {status === "loading" && items.length === 0 ? (
              <p className="sdlhub-notification__state">Loading notifications...</p>
            ) : error && items.length === 0 ? (
              <div className="sdlhub-notification__state" role="alert">
                <p>{error}</p>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={handleRetry}>
                  Retry
                </button>
              </div>
            ) : visibleItems.length === 0 ? (
              <p className="sdlhub-notification__state">
                {activeTab === "unread" ? "No unread notifications found" : "No archived notifications this month."}
              </p>
            ) : (
              <ul className="notification-list">
                {visibleItems.map((item, index) => {
                  const id = item.ID ?? item.id ?? `${item.EMP_CODE}-${item.ASON_DATE}-${index}`;
                  const isMarkingRead = markingReadIds.includes(`${activePortal}:${id}`);
                  const publishedDate = item.ASON_DATE_date ?? item.ASON_DATE ?? item.ason_date;
                  const viewedDate = item.VIEWED_ON ?? item.viewed_on;
                  return (
                    <li className="notification-message" key={id}>
                      <button
                        type="button"
                        className={`sdlhub-notification__item ${activeTab === "unread" ? "is-unread" : ""}`}
                        disabled={isMarkingRead}
                        onClick={() => handleOpenNotification(item)}
                      >
                        <span className="sdlhub-notification__type" aria-hidden="true">
                          <i className="ti ti-bell" />
                        </span>
                        <span className="sdlhub-notification__message">
                          <div className="sdlhub-notification__description">
                            {renderDescription(item.DESCR ?? item.descr)}
                          </div>
                          <span className="sdlhub-notification__meta">
                            {activeTab === "unread" ? (
                              <span>Published On : {publishedDate && formatDate(publishedDate)}</span>
                            ) : (
                              <>
                                <span>Viewed On : {viewedDate && formatDate(viewedDate)}</span>
                                <span>Published On : {publishedDate && formatDate(publishedDate)}</span>
                              </>
                            )}
                          </span>
                        </span>
                        {isMarkingRead && <span className="sdlhub-notification__spinner" aria-label="Archiving" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {activeTab === "archived" && (
            <footer className="sdlhub-notification__history">
              <span>Archived keeps this month&apos;s notifications.</span>
              <Link to={`/${activePortal}/notification-history`} onClick={() => setIsOpen(false)}>
                View older notifications <i className="ti ti-arrow-right" aria-hidden="true" />
              </Link>
            </footer>
          )}
        </section>
      )}

      {isOpen && selectedNotification && selectedPortal === activePortal && (() => {
        const isSelectedUnread = !(selectedNotification.VIEWED_ON ?? selectedNotification.viewed_on);
        const selectedId = selectedNotification.ID ?? selectedNotification.id;
        const selectedReadKey = `${activePortal}:${selectedId}`;
        const isMarkingSelectedRead = markingReadIds.includes(selectedReadKey);
        const selectedError = markError?.id === selectedId ? markError.message : "";
        // A decision is marked as read on opening; the button is only for a retry.
        const showMarkRead = isSelectedUnread
          && (!isRequestDecision(selectedNotification.ATTN_TYPE ?? selectedNotification.attn_type) || selectedError);
        const selectedDate = isSelectedUnread
          ? selectedNotification.ASON_DATE_date ?? selectedNotification.ASON_DATE ?? selectedNotification.ason_date
          : selectedNotification.VIEWED_ON ?? selectedNotification.viewed_on;

        return (
          <div
            className="sdlhub-notification__modal-backdrop"
            onClick={() => setSelectedNotification(null)}
          >
            <section
              className="sdlhub-notification__modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="sdlhub-notification-modal-title"
              onClick={(event) => event.stopPropagation()}
            >
              <header className="sdlhub-notification__modal-header">
                <h2 id="sdlhub-notification-modal-title">Notification 
                ({selectedDate && formatDate(selectedDate)})
                </h2>
                <button
                  type="button"
                  className="sdlhub-notification__close"
                  aria-label="Close notification"
                  onClick={() => setSelectedNotification(null)}
                >
                  <i className="ti ti-x" aria-hidden="true" />
                </button>
              </header>
              {/* <div className="sdlhub-notification__modal-meta"> */}
                {/* {selectedNotification.ATTN_TYPE ?? selectedNotification.attn_type ?? "Notification"} */}
                {/* {isSelectedUnread ? "Published on : " : "Viewed on : "}
                {selectedDate && formatDate(selectedDate)} */}
              {/* </div> */}
              <div className="sdlhub-notification__modal-message">
                <NotificationMessage item={selectedNotification} />
              </div>
              {selectedError && (
                <p className="sdlhub-notification__error" role="alert">{selectedError}</p>
              )}
              <footer className="sdlhub-notification__modal-actions">
                {showMarkRead && (
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={isMarkingSelectedRead}
                    onClick={handleMarkSelectedRead}
                  >
                    {isMarkingSelectedRead ? "Marking as read..." : "Mark as Read"}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSelectedNotification(null)}
                >
                  {showMarkRead ? "Cancel" : "Close"}
                </button>
              </footer>
            </section>
          </div>
        );
      })()}
    </div>
  );
};

export default SDLHUBNotification;