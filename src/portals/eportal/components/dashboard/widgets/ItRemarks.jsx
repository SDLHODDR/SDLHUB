import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";

/*
 * IT declaration remark from the accounts department (EPP Income Tax Verify): a popup on
 * the dashboard with the remark, who sent it and a button to the IT Return page. Shown
 * until accounts verify the declaration; once per remark in a browser session, so it does
 * not come back every time the employee returns to the dashboard.
 */

const SEEN_KEY = "eportal.dashboard.itRemarkSeen";

// The remark is typed by a person: show it as text, never as HTML.
const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const ITRemarksAlert = ({ data }) => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!data || !data.remarks) return;

    const seenId = `${data.fy || ""}|${data.remarks}`;
    try {
      if (window.sessionStorage.getItem(SEEN_KEY) === seenId) return;
      window.sessionStorage.setItem(SEEN_KEY, seenId);
    } catch {
      // Storage blocked: show it each time.
    }

    Swal.fire({
      width: 440,
      icon: "error",
      title: "<small>IT Declaration: remark from Accounts</small>",
      html: `
        <div style="font-size:14px">
          <div style="margin-bottom:10px;white-space:pre-wrap;">
            <strong>&ldquo;${escapeHtml(data.remarks)}&rdquo;</strong>
          </div>
          <div style="font-size:12px;color:#666;">
            By <i>${escapeHtml(data.by)}</i>${data.fy ? ` &middot; FY ${escapeHtml(data.fy)}` : ""}
          </div>
          <div style="font-size:12px;color:#666;margin-top:8px;">
            Please look into this as soon as possible.
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: "Go to Declaration",
      cancelButtonText: "Close",
      focusConfirm: false,
    }).then((result) => {
      if (result.isConfirmed) {
        navigate("/eportal/it-return");
      }
    });
  }, [data, navigate]);

  return null;
};

export default ITRemarksAlert;
