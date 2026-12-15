import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getPayrollRev, sendPayrollRev } from "../../services/eppPayrollRevService";
import EppTaskApproval from "../tasks/EppTaskApproval";
import { ok } from "../outward/outwardUtils";
import "../vendor/common/vendorMaster.css";
import "../adminTran/eppAdminTran.css";

const money = (v) => Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/*
 * EPP > Admin > Transaction > Payroll Voucher Reversal (old payroll_vouch_rev.php).
 * Pick a confirmed payroll voucher of the last two months: its P-VOUC accounting lines and
 * task log are shown; "Send for Authorization" (while nothing is paid against it) raises the
 * reversal task for 00575. Opened from that task (`task`), the voucher shows read-only with
 * Authorize / Reject on top: authorizing reverses it.
 */
const EppPayrollVoucherRev = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null); // { vouchers, canEdit } | { failed }
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const seq = useRef(0);

  const load = async (id) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const data = ok(await getPayrollRev(id), "Unable to load the payroll voucher.");
      if (mine !== seq.current) return;
      setSetup((prev) => (prev && !id ? { ...prev, ...data } : prev || data));
      setRecord(data.record || null);
    } catch (error) {
      if (mine !== seq.current) return;
      handleError(error, { context: "Payroll Voucher Reversal", fallback: "Unable to load the payroll voucher." });
      setSetup((prev) => prev || { failed: true, vouchers: [] });
      setRecord(null);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(taskMode ? task.tranCode : ""); // eslint-disable-line react-hooks/set-state-in-effect
  }, [taskMode, task?.tranCode]);

  const handleSend = async () => {
    const yes = await confirmAction("Are you sure?", `Send payroll voucher ${record.tranId} for reversal? You won't be able to revert this.`);
    if (!yes) return;
    setSending(true);
    try {
      const res = await sendPayrollRev(record.tranId);
      const next = ok(res, "Unable to send the voucher for authorization.");
      notifySuccess(res.message);
      setRecord(next);
    } catch (error) {
      handleError(error, { context: "Payroll Voucher Reversal", fallback: "Unable to send the voucher for authorization." });
    } finally {
      setSending(false);
    }
  };

  const pageTitle = entry?.screen.name || "Payroll Voucher Reversal";
  if (setup === null) return <SDLPageLoader />;

  const vouchers = setup.vouchers || [];
  const blockedReason = record
    ? record.paid || record.adjusted
      ? "This voucher has been paid or adjusted, so it can't be reversed."
      : record.openTask
        ? "This voucher has been sent for authorization."
        : ""
    : "";

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{taskMode ? `Authorize ${pageTitle}` : pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || pageTitle }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Admin" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            load(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-atr-toolbar">
            <h5 className="epp-atr-title">
              {record ? `Payroll Voucher ${record.tranId}` : "Payroll Voucher"}
              {!taskMode && <span className="epp-atr-count">{vouchers.length} in the last two months</span>}
            </h5>
            {!taskMode && (
              <div className="epp-atr-picker">
                <SDLReactSelect
                  value={record?.tranId || ""}
                  options={vouchers}
                  onChange={(v) => (v ? load(v) : (seq.current++, setRecord(null)))}
                  placeholder="Select a confirmed payroll voucher"
                  isClearable
                  isDisabled={loading || sending || setup.failed}
                />
              </div>
            )}
          </div>

          {loading && !record && <div className="text-center text-muted py-4">Loading...</div>}
          {!loading && !record && !taskMode && (
            <div className="text-center text-muted py-4">Select a payroll voucher to see its accounting entries.</div>
          )}

          {record && (
            <>
              <div className="epp-atr-facts">
                <div>
                  <span>Date</span>
                  <b>{record.date || "-"}</b>
                </div>
                <div>
                  <span>Period Code</span>
                  <b>{record.period || "-"}</b>
                </div>
                <div>
                  <span>Payroll Voucher</span>
                  <b>{record.tranId}</b>
                </div>
              </div>

              <div className="epp-atr-section">Accounting Entries</div>
              <div className="epp-atr-scroll">
                <table className="epp-atr-grid">
                  <thead>
                    <tr>
                      <th className="text-center" style={{ width: "5%" }}>
                        No
                      </th>
                      <th style={{ width: "10%" }}>Ref Series</th>
                      <th style={{ width: "13%" }}>A/c Code</th>
                      <th>Description</th>
                      <th className="num" style={{ width: "15%" }}>
                        Debit Amt
                      </th>
                      <th className="num" style={{ width: "15%" }}>
                        Credit Amt
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {record.lines.map((l) => (
                      <tr key={l.no}>
                        <td className="text-center">{l.no}</td>
                        <td>{l.refSer}</td>
                        <td className="text-center">{l.acct}</td>
                        <td>{l.descr}</td>
                        <td className="num">{money(l.dr)}</td>
                        <td className="num">{money(l.cr)}</td>
                      </tr>
                    ))}
                    {record.lines.length === 0 && (
                      <tr>
                        <td colSpan={6} className="text-center text-muted">
                          No accounting entries found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4} className="text-end">
                        Total
                      </td>
                      <td className="num">{money(record.totalDr)}</td>
                      <td className="num">{money(record.totalCr)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="epp-atr-section">Transaction Log</div>
              <div className="epp-atr-scroll">
                <table className="epp-atr-grid">
                  <thead>
                    <tr>
                      <th style={{ width: "18%" }}>Date &amp; Time</th>
                      <th style={{ width: "22%" }}>Created By</th>
                      <th style={{ width: "22%" }}>Created For</th>
                      <th style={{ width: "12%" }}>Status</th>
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {record.log.map((t, i) => (
                      <tr key={i} className="text-center">
                        <td className="text-nowrap">{t.on}</td>
                        <td>{t.by || "-"}</td>
                        <td>{t.for || "-"}</td>
                        <td>{t.status}</td>
                        <td>{t.remarks}</td>
                      </tr>
                    ))}
                    {record.log.length === 0 && (
                      <tr>
                        <td colSpan={5} className="text-center text-muted">
                          Not sent for reversal yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {!taskMode && (
                <div className="epp-atr-btns">
                  {record.canSend ? (
                    <SaveButton onClick={handleSend} isSubmitting={sending} disabled={loading}>
                      Send for Authorization
                    </SaveButton>
                  ) : (
                    blockedReason && <div className="text-muted">{blockedReason}</div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppPayrollVoucherRev;
