import { useState } from "react";
import { Link } from "react-router-dom";

/*
 * Alert strips at the top of the dashboard (dashboardAlerts.php):
 *   danger  - accounts: IT declaration not done for the current year
 *   info    - a confirmed conference meeting starting within the hour
 *   warning - month end: check that leave / outdoor duty requests are approved
 * The close button hides a strip until the page is opened again.
 */

const DashboardAlerts = ({ alerts = [] }) => {
  const [hidden, setHidden] = useState([]);

  if (!alerts.length) return null;

  const handleClose = (index) => {
    setHidden((prev) => [...prev, index]);
  };

  return (
    <div className="dashboard-alerts">
      {alerts.map((a, i) => {
        if (hidden.includes(i)) return null;

        return (
          <div key={i} className={`alert-box ${a.type}`} role={a.type === "danger" ? "alert" : "status"}>

            {/* Left Indicator */}
            <div className="alert-indicator" />

            {/* Content */}
            <div className="alert-content">
              <div className="alert-message">
                {a.message}
              </div>
            </div>

            {/* Action */}
            <div className="d-flex align-items-center gap-2">
              {a.actionUrl && (
                <Link to={a.actionUrl} className="alert-action">
                  {a.actionText} →
                </Link>
              )}

              {/* Close Button */}
              <button
                type="button"
                className="alert-close"
                onClick={() => handleClose(i)}
                aria-label="Close alert"
              >
                ✕
              </button>
            </div>
          </div>
        );
      })}

      {/* Styles */}
      <style>{`
        .dashboard-alerts {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-bottom: 10px;
        }

        .alert-box {
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-radius: 8px;
          padding: 6px 12px;
          background: #fff;
          box-shadow: 0 2px 6px rgba(0,0,0,0.05);
          position: relative;
          transition: all 0.2s ease;
        }

        .alert-box:hover {
          transform: translateY(-1px);
        }

        .alert-indicator {
          width: 4px;
          height: 100%;
          border-radius: 4px;
          margin-right: 12px;
        }

        .alert-content {
          flex: 1;
        }

        .alert-message {
          font-size: 13px;
          font-weight: 500;
          color: #333;
        }

        .alert-action {
          font-size: 13px;
          font-weight: 600;
          text-decoration: none;
          white-space: nowrap;
          transition: 0.2s;
        }

        .alert-action:hover {
          text-decoration: underline;
        }

        .alert-close {
          background: transparent;
          border: none;
          padding: 0 2px;
          line-height: 1;
          font-size: 14px;
          cursor: pointer;
          color: #888;
        }

        .alert-close:hover {
          color: #000;
        }

        /* Danger */
        .alert-box.danger {
          background: #fff5f5;
        }

        .alert-box.danger .alert-indicator {
          background: #ff4d4f;
        }

        .alert-box.danger .alert-action {
          color: #d9363e;
        }

        /* Info */
        .alert-box.info {
          background: #eef5ff;
        }

        .alert-box.info .alert-indicator {
          background: #1677ff;
        }

        .alert-box.info .alert-action {
          color: #0958d9;
        }

        /* Warning */
        .alert-box.warning {
          background: #fffbe6;
        }

        .alert-box.warning .alert-indicator {
          background: #faad14;
        }

        .alert-box.warning .alert-action {
          color: #d48806;
        }
      `}</style>
    </div>
  );
};

export default DashboardAlerts;
