import { useEffect, useMemo, useRef, useState } from "react";
import moment from "moment";
import { authLRData, rejectLRData, getLeaveAuthInsights } from "../services/leavesService";
import { notifyError, notifySuccess } from "../../../shared/services/alertService";
import SDLAuthorizationActionButtons from "../../../shared/components/buttons/SDLAuthorizationActionButtons";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";
import { handleError } from "../../../shared/services/errorHandler";
import "../assets/css/leaveAuthorization.css";

const HISTORY_RANGES = [
  { days: 90, label: "90 days before this request" },
  { days: 180, label: "6 months before this request" },
  { days: 365, label: "1 year before this request" },
];

const DAY_PART = { B: "Beginning of the day", M: "Middle of the day", E: "End of the day" };

const fmtDays = (value) => {
  const number = Number(value || 0);
  return Number.isInteger(number) ? String(number) : number.toFixed(1).replace(/\.0$/, "");
};
const plural = (value, word) => `${fmtDays(value)} ${word}${Number(value) === 1 ? "" : "s"}`;
const fmtDate = (iso, format = "ddd, DD MMM YYYY") => (iso ? moment(iso, "YYYY-MM-DD").format(format) : "-");
const fmtRange = (fromIso, toIso) =>
  fromIso === toIso
    ? fmtDate(fromIso, "DD MMM YYYY")
    : `${fmtDate(fromIso, "DD")}–${fmtDate(toIso, "DD MMM YYYY")}`;
const initials = (name) =>
  String(name || "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

/*
 * Leave request popup (Leaves Authorization): the request, its checks (balance, applied
 * date, teammates on leave), the employee's balances and recent approved leave, and the
 * team's leave on the same dates (lr_auth_insights.php with detail). Approve / Reject use
 * lr_auth.php as before.
 */
const LeavesAuthorizationModal = ({ leaves, isOpen, onClose, onSuccess }) => {
  const [historyDays, setHistoryDays] = useState(90);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [remarksError, setRemarksError] = useState("");
  const remarksRef = useRef(null);

  const details = leaves?.DETAILS || {};
  const requestId = String(leaves?.TRAN_CODE || "");

  // Request checks with balances, history (for the chosen range) and team leave.
  useEffect(() => {
    if (!requestId) return undefined;
    let active = true;
    setLoading(true); // eslint-disable-line react-hooks/set-state-in-effect
    getLeaveAuthInsights({ ids: [requestId], detail: true, history_days: historyDays })
      .then((response) => {
        if (!active) return;
        if (!response?.status) throw new Error(response?.message);
        setDetail(response?.data?.items?.[0] || null);
      })
      .catch((error) => {
        if (active) handleError(error, { context: "Load leave request details", fallback: "Unable to load the leave request details." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestId, historyDays]);

  const remarksBytes = new TextEncoder().encode(remarks).length;
  const handleRemarks = (event) => {
    let value = event.target.value;
    while (new TextEncoder().encode(value).length > 200) value = value.slice(0, -1);
    setRemarks(value);
    if (value.trim()) setRemarksError("");
  };

  const submit = async (flag) => {
    // The employee is told why the leave was rejected.
    if (flag === "R" && !remarks.trim()) {
      setRemarksError("Enter the reason for rejection.");
      remarksRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ID: leaves.TRAN_CODE,
        TASK_ID: leaves.ID,
        TRAN_CODE: leaves.TRAN_CODE,
        EMP_CODE: details.EMP_CODE,
        AUTH_REMARKS: remarks,
        authForm: true,
        flag,
      };
      const response = flag === "A" ? await authLRData(payload) : await rejectLRData(payload);
      if (!response?.status) {
        notifyError(response?.message || "Error Occurred!");
        return; // keep the popup open so the user can retry
      }
      onClose?.();
      notifySuccess(flag === "A" ? "Request authorized successfully" : "Request rejected successfully");
      onSuccess?.(); // only refetch on actual success
    } catch (error) {
      handleError(error, {
        context: flag === "A" ? "Approve leave request" : "Reject leave request",
        fallback: flag === "A" ? "Unable to approve the request." : "Unable to reject the request.",
      });
    } finally {
      setSaving(false);
    }
  };

  const historySummary = useMemo(() => {
    const rows = detail?.history || [];
    const byType = {};
    rows.forEach((row) => {
      byType[row.type] = (byType[row.type] || 0) + Number(row.days || 0);
    });
    const late = rows.filter((row) => row.retroactive).length;
    const lateMarks = rows.filter((row) => row.lateMark).length;
    const types = Object.entries(byType).map(([type, days]) => `${type} ${plural(days, "day")}`);
    const lateMarkText = lateMarks ? ` ${plural(lateMarks, "late-mark deduction")}.` : "";
    return rows.length
      ? `${types.join(" · ")}. ${late} applied on or after the leave date.${lateMarkText}`
      : "No approved leave in this period.";
  }, [detail]);

  if (!isOpen) return null;

  const name = detail?.name || leaves?.REQUEST_FOR || "";
  const leaveCode = detail?.leaveCode || String(details.LVE_CODE || "").trim();
  const balance = detail?.balance;
  const team = detail?.team;
  const exceptions = detail?.exceptions || [];
  const passed = detail
    ? [
        balance?.checked && !exceptions.some((e) => e.type === "balance") && "Balance sufficient",
        !balance?.checked && `No balance check for ${leaveCode}`,
        !detail.retroactive && "Applied before the leave date",
        !exceptions.some((e) => e.type === "coverage") && "No teammate on approved leave",
      ].filter(Boolean)
    : [];

  return (
    <div
      className="modal fade show d-block la-modal"
      tabIndex="-1"
      role="dialog"
      style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
    >
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl">
        <div className="modal-content">
          <div className="modal-header">
            <h4 className="modal-title">Leave Authorization</h4>
            <button type="button" className="btn-close custom-btn-close p-0" onClick={onClose} aria-label="Close">
              <i className="ti ti-x" />
            </button>
          </div>

          <div className="modal-body">
            {loading && !detail && <SDLPageLoader />}
            <div className="row g-3">
              {/* ===== Left: request, then history ===== */}
              <div className="col-lg-7">
                <div className="la-panel">
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div className="la-person">
                      <div className="la-avatar">{initials(name)}</div>
                      <div>
                        <div className="la-person-name">{name}</div>
                        <div className="la-person-sub">
                          {detail?.leaveDesc || leaveCode} ({leaveCode})
                        </div>
                      </div>
                    </div>
                    <span className="la-pill la-pill-warn">Pending approval</span>
                  </div>

                  <div className="la-facts">
                    <div className="la-fact">
                      <div className="la-fact-label">From</div>
                      <div className="la-fact-value">{detail ? fmtDate(detail.fromIso) : details.LVE_DATE_FR}</div>
                      <div className="la-note">{DAY_PART[details.LVE_START_ON] || ""}</div>
                    </div>
                    <div className="la-fact">
                      <div className="la-fact-label">To</div>
                      <div className="la-fact-value">{detail ? fmtDate(detail.toIso) : details.LVE_DATE_TO}</div>
                      <div className="la-note">{DAY_PART[details.LVE_END_ON] || ""}</div>
                    </div>
                    <div className="la-fact">
                      <div className="la-fact-label">Leave deduction</div>
                      <div className="la-fact-value">{plural(details.TOTAL_DAYS, "day")}</div>
                    </div>
                    <div className="la-fact">
                      <div className="la-fact-label">Holidays and weekly offs in these dates</div>
                      <div className="la-fact-value">{detail ? plural(detail.offDaysInRange, "day") : "-"}</div>
                    </div>
                    <div className="la-fact">
                      <div className="la-fact-label">Applied on</div>
                      <div className="la-fact-value">{detail?.appliedOn || "-"}</div>
                    </div>
                    <div className="la-fact">
                      <div className="la-fact-label">Reason</div>
                      <div className="la-fact-value">{details.REASON || "-"}</div>
                    </div>
                  </div>

                  <div className="la-tiles">
                    <div className={`la-tile ${exceptions.some((e) => e.type === "balance") ? "la-tile-danger" : ""}`}>
                      <div className="la-tile-label">{leaveCode} after approval</div>
                      <div className="la-tile-value">
                        {!balance ? "-" : !balance.checked ? "No balance" : balance.afterApproval === null ? "No balance" : plural(balance.afterApproval, "day")}
                      </div>
                    </div>
                    <div className={`la-tile ${detail?.retroactive ? "la-tile-warn" : ""}`}>
                      <div className="la-tile-label">Notice given</div>
                      <div className="la-tile-value">
                        {!detail ? "-" : detail.retroactive ? "None (applied late)" : plural(detail.noticeDays, "working day")}
                      </div>
                    </div>
                    <div className={`la-tile ${team?.onLeave ? "la-tile-warn" : ""}`}>
                      <div className="la-tile-label">Team availability if approved</div>
                      <div className="la-tile-value">{team ? `${team.availableIfApproved} of ${team.size}` : "-"}</div>
                    </div>
                    <div className={`la-tile ${exceptions.length ? "la-tile-warn" : ""}`}>
                      <div className="la-tile-label">Policy exceptions</div>
                      <div className="la-tile-value">{detail ? exceptions.length : "-"}</div>
                    </div>
                  </div>

                  <label className="form-label mb-1" htmlFor="leave-auth-remarks">
                    Authorization remarks{" "}
                    <small className="text-muted">
                      (required to reject<span className="text-danger">*</span>, sent to the employee as the reason)
                    </small>
                  </label>
                  <textarea
                    id="leave-auth-remarks"
                    ref={remarksRef}
                    className={`form-control ${remarksError ? "is-invalid" : ""}`}
                    rows={2}
                    value={remarks}
                    onChange={handleRemarks}
                  />
                  {remarksError && <div className="invalid-feedback d-block">{remarksError}</div>}
                  <div className="text-end small mt-1" style={{ color: remarksBytes > 180 ? "red" : "#666" }}>
                    {remarksBytes} / 200
                  </div>

                  <div className="mt-2">
                    <SDLAuthorizationActionButtons
                      onAuthorize={() => submit("A")}
                      onReject={() => submit("R")}
                      authorizeLabel={saving ? "Processing..." : "Approve"}
                      loading={saving}
                    />
                  </div>
                </div>

                <div className="la-panel">
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                    <h6 className="mb-0">Recent leave history</h6>
                    <select
                      className="form-select form-select-sm"
                      style={{ width: "auto" }}
                      value={historyDays}
                      onChange={(event) => setHistoryDays(Number(event.target.value))}
                    >
                      {HISTORY_RANGES.map((range) => (
                        <option key={range.days} value={range.days}>
                          {range.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="la-note mb-2">{loading ? "Loading..." : historySummary}</p>
                  {(detail?.history || []).length > 0 && (
                    <table className="la-mini-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Days</th>
                          <th>Notice</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.history.map((row, index) => (
                          <tr key={`${row.fromIso}-${row.type}-${index}`}>
                            <td>{fmtRange(row.fromIso, row.toIso)}</td>
                            <td>{row.type}</td>
                            <td>{fmtDays(row.days)}</td>
                            <td>{row.notice}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <div className="la-note mt-2">Approved leave, including late-mark deductions and leave entered by HR. Pending requests are counted in Leave balances.</div>
                </div>
              </div>

              {/* ===== Right: checks, balances, team ===== */}
              <div className="col-lg-5">
                <div className="la-panel">
                  <h6>Policy checks</h6>
                  {!detail ? (
                    <p className="la-note mb-0">{loading ? "Loading..." : "-"}</p>
                  ) : (
                    <>
                      {!exceptions.some((exception) => exception.blocksBulk) && (
                        <div className="la-check la-check-ok">
                          <strong>{exceptions.length ? "Can be approved in bulk" : "No exceptions"}</strong>
                          This request can also be approved in bulk from the list.
                        </div>
                      )}
                      {exceptions.map((exception) => (
                        <div
                          key={exception.type}
                          className={`la-check ${exception.type === "balance" ? "la-check-danger" : "la-check-warn"}`}
                        >
                          <strong>
                            {exception.type === "balance"
                              ? "Insufficient balance"
                              : exception.type === "retro"
                                ? "Applied late"
                                : "Teammate on leave"}
                          </strong>
                          {exception.text}.
                          {exception.blocksBulk && " Approve it here with a remark if it is acceptable."}
                        </div>
                      ))}
                      {passed.length > 0 && <div className="la-note">{passed.join(" · ")}</div>}
                    </>
                  )}
                </div>

                <div className="la-panel">
                  <h6 className="mb-1">Leave balances</h6>
                  <div className="la-note mb-2">Days · Pending includes this request</div>
                  {(detail?.balances || []).length === 0 ? (
                    <p className="la-note mb-0">{loading ? "Loading..." : "No balance found for these dates."}</p>
                  ) : (
                    <table className="la-mini-table">
                      <thead>
                        <tr>
                          <th>Type</th>
                          <th>Entitled</th>
                          <th>Used</th>
                          <th>Pending</th>
                          <th>Available now</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.balances.map((row) => (
                          <tr key={row.type}>
                            <td>{row.type}</td>
                            <td>{fmtDays(row.entitled)}</td>
                            <td>{fmtDays(row.used)}</td>
                            <td>{fmtDays(row.pending)}</td>
                            <td>{fmtDays(row.available)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="la-panel">
                  <h6>Team coverage</h6>
                  {!team ? (
                    <p className="la-note mb-0">{loading ? "Loading..." : "-"}</p>
                  ) : (
                    <>
                      <div className="la-team-row">
                        Team of {team.size} (same reporting manager) · {team.onLeave} on approved leave,{" "}
                        {team.pending} with a pending request on these dates
                      </div>
                      {(detail.teamLeave || []).map((row, index) => (
                        <div className="la-team-row d-flex justify-content-between" key={`${row.name}-${index}`}>
                          <span>
                            {row.name} · {row.leaveCode} · {row.dates}
                          </span>
                          <span className={`la-pill ${row.status === "On leave" ? "la-pill-warn" : "la-pill-muted"}`}>
                            {row.status}
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LeavesAuthorizationModal;
