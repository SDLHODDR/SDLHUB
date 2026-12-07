import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { cleanNumber } from "../item/itemConfig";
import {
  getDespatchCorrection,
  getDespatchCorrectionSetup,
  previewDespatchLine,
  saveDespatchCorrection,
} from "../../services/eppDespatchCorrectionService";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "../grn/eppGrnCorrection.css";
import "./eppDespatchCorrection.css";

const money = (v) => (v === "" || v == null ? "" : Number(v).toFixed(2));
const sameNum = (a, b) => Number(a) === Number(b);

/*
 * EPP > System > Data Process > Despatch (old despatch_correction.php): corrects the rates of a
 * confirmed despatch of the EPP site and year that still has an open receivable.
 * - Tick a line to change its Rate / Clg Rate; on leaving the box its scheme discount, tax and
 *   total are worked out on the server and shown (nothing saved yet).
 * - Save: the changed lines are saved and the invoice posted again (GL, receivable), all
 *   together or not at all.
 */
const EppDespatchCorrection = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState("");
  const [result, setResult] = useState({ key: null, data: null });
  const [ticked, setTicked] = useState({}); // { lineId: true }
  const [drafts, setDrafts] = useState({}); // { lineId: { RATE, RATE_CLG } }
  const [previews, setPreviews] = useState({}); // { lineId: { RATE, RATE_CLG, schemeDisc, taxAmt, total } }
  const [errors, setErrors] = useState({}); // { lineId: { RATE, RATE_CLG } }
  const [working, setWorking] = useState(""); // line being worked out
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getDespatchCorrectionSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the Despatch page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load Despatch page", fallback: "Unable to load the Despatch page." });
        setSetup({ despatches: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    getDespatchCorrection(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the despatch.");
        if (active) setResult({ key: selected, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load despatch", fallback: "Unable to load the despatch." });
        setResult({ key: selected, data: null });
      });
    return () => {
      active = false;
    };
  }, [selected]);

  const resetLines = () => {
    setTicked({});
    setDrafts({});
    setPreviews({});
    setErrors({});
  };

  const open = (id) => {
    setSelected(id);
    resetLines();
  };

  const busy = saving || Boolean(working);
  const pageTitle = entry?.screen.name || "Despatch";
  if (setup === null) return <SDLPageLoader />;

  const loading = Boolean(selected) && result.key !== selected;
  const desp = selected && !loading ? result.data : null;

  // The values a line has now: typed rates, and its worked-out amounts when changed.
  const current = (line) => {
    const d = drafts[line.id] || {};
    const p = previews[line.id];
    const rate = d.RATE ?? line.rate;
    const rateClg = d.RATE_CLG ?? line.rateClg;
    const fresh = p && sameNum(p.RATE, rate) && sameNum(p.RATE_CLG, rateClg);
    return {
      rate,
      rateClg,
      changed: !sameNum(rate, line.rate) || !sameNum(rateClg, line.rateClg),
      fresh,
      schemeDisc: fresh ? p.schemeDisc : line.schemeDisc,
      taxAmt: fresh ? p.taxAmt : line.taxAmt,
      total: fresh ? p.total : line.total,
    };
  };

  const lines = desp?.lines || [];
  const states = Object.fromEntries(lines.map((l) => [l.id, current(l)]));
  const changedLines = lines.filter((l) => states[l.id].changed);
  const stale = changedLines.filter((l) => !states[l.id].fresh);
  const hasErrors = changedLines.some((l) => errors[l.id] && Object.values(errors[l.id]).some(Boolean));
  const sum = (key) => lines.reduce((s, l) => s + Number(states[l.id][key] || 0), 0);
  const gross = Math.round(sum("total") * 100) / 100;
  const rnd = desp?.rounding ? Math.round((Math.round(gross) - gross) * 100) / 100 : 0;
  const net = Math.round((gross + rnd) * 100) / 100;

  /** Works the line out on the server for its typed rates (nothing saved). */
  const workOut = async (line) => {
    const s = current(line);
    if (!s.changed) {
      setPreviews((prev) => ({ ...prev, [line.id]: undefined }));
      setErrors((prev) => ({ ...prev, [line.id]: undefined }));
      return;
    }
    if (s.fresh) return;
    const next = {};
    if (!String(s.rate).trim()) next.RATE = "Please enter the rate.";
    if (!String(s.rateClg).trim()) next.RATE_CLG = "Please enter the clg rate.";
    if (Object.keys(next).length) {
      setErrors((prev) => ({ ...prev, [line.id]: next }));
      return;
    }
    setWorking(line.id);
    try {
      const res = await previewDespatchLine(desp.despId, line.id, s.rate, s.rateClg);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to work out the line."), { data: res });
      setPreviews((prev) => ({ ...prev, [line.id]: { RATE: s.rate, RATE_CLG: s.rateClg, ...res.data } }));
      setErrors((prev) => ({ ...prev, [line.id]: undefined }));
    } catch (error) {
      const fieldErrors = error?.data?.errors;
      if (fieldErrors && Object.keys(fieldErrors).length) setErrors((prev) => ({ ...prev, [line.id]: fieldErrors }));
      else {
        setErrors((prev) => ({ ...prev, [line.id]: { RATE: error?.message || "Unable to work out the tax." } }));
      }
    } finally {
      setWorking("");
    }
  };

  const handleSave = async () => {
    if (busy || !desp) return;
    if (!changedLines.length || stale.length || hasErrors) return;
    const list = changedLines
      .map((l) => {
        const s = states[l.id];
        return `${l.itemCode}: rate ${money(l.rate)} → ${money(s.rate)}, clg ${money(l.rateClg)} → ${money(s.rateClg)}`;
      })
      .join("\n");
    const ok = await confirmAction(
      `Save ${changedLines.length} line${changedLines.length > 1 ? "s" : ""} and post ${desp.despId} again?`,
      `${list}\n\nNet amount ${money(desp.totals.net)} → ${money(net)}. The invoice's GL posting and receivable are updated.`,
    );
    if (!ok) return;
    setSaving(true);
    try {
      const res = await saveDespatchCorrection(
        desp.despId,
        changedLines.map((l) => ({ id: l.id, RATE: states[l.id].rate, RATE_CLG: states[l.id].rateClg })),
      );
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      if (res.data?.closed) {
        setSetup((prev) => ({ ...prev, despatches: prev.despatches.filter((d) => d.value !== desp.despId) }));
        open("");
      } else {
        setResult({ key: selected, data: res.data });
        resetLines();
      }
    } catch (error) {
      const fieldErrors = error?.data?.errors;
      if (fieldErrors && Object.keys(fieldErrors).length) {
        const byLine = {};
        Object.entries(fieldErrors).forEach(([k, msg]) => {
          const [id, field] = k.split(".");
          byLine[id] = { ...byLine[id], [field || "RATE"]: msg };
        });
        setErrors((prev) => ({ ...prev, ...byLine }));
      }
      handleError(error, { context: "Save despatch", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const rateCell = (line, field, saved) => {
    const editable = ticked[line.id] && !busy;
    const value = drafts[line.id]?.[field] ?? saved;
    const error = errors[line.id]?.[field];
    return (
      <td>
        <input
          type="text"
          inputMode="decimal"
          className={`form-control form-control-sm text-end${error ? " is-invalid" : ""}${
            !sameNum(value, saved) ? " is-changed" : ""
          }`}
          value={value}
          readOnly={!editable}
          disabled={!ticked[line.id]}
          onChange={(event) => {
            const v = cleanNumber(event.target.value);
            setDrafts((prev) => ({ ...prev, [line.id]: { ...prev[line.id], [field]: v } }));
            setErrors((prev) => ({ ...prev, [line.id]: { ...prev[line.id], [field]: "" } }));
          }}
          onBlur={() => editable && workOut(line)}
          onKeyDown={(event) => event.key === "Enter" && editable && event.currentTarget.blur()}
          aria-label={`${field === "RATE" ? "Rate" : "Clg rate"} of line ${line.itemCode}`}
        />
        {error && <div className="epp-grn-err">{error}</div>}
      </td>
    );
  };

  const amountCell = (value, label, tone = "", changed = false) => (
    <td>
      <input
        type="text"
        className={`form-control form-control-sm text-end epp-grn-amt ${tone}${changed ? " is-new" : ""}`.trim()}
        value={money(value)}
        readOnly
        tabIndex={-1}
        aria-label={label}
      />
    </td>
  );

  const allTicked = lines.length > 0 && lines.every((l) => ticked[l.id]);

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "System" },
            { text: entry?.menu.name || "Data Process" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {desp ? "Despatch Details" : "Despatch Correction"}
              <span className="epp-mst-count">{setup.despatches.length}</span>
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-vnd-picker epp-dsp-picker">
                <SDLReactSelect
                  value={selected}
                  options={setup.despatches}
                  onChange={(next) => next && next !== selected && open(next)}
                  placeholder={`Select Despatch (${setup.despatches.length})`}
                  isClearable={false}
                  isDisabled={setup.failed || busy}
                />
              </div>
            </div>
          </div>

          {!selected && !setup.failed && (
            <div className="epp-grn-empty">
              <i className="ti ti-file-search" />
              <b>Select a despatch to correct</b>
              <span>
                Confirmed despatches of site {setup.site} in this year with an open receivable ({setup.despatches.length}).
              </span>
            </div>
          )}

          {loading && <SDLPageLoader />}

          {selected && !loading && !desp && (
            <div className="text-center text-muted py-5">Unable to load this despatch.</div>
          )}

          {desp && (
            <>
              <div className="epp-grn-hero">
                <div className="epp-grn-hero-row">
                  <div className="epp-grn-hero-no">
                    <span>Despatch</span>
                    <b>{desp.despId}</b>
                  </div>
                  <div className="epp-grn-hero-field">
                    <span>Date</span>
                    <b>{desp.date}</b>
                  </div>
                  <div className="epp-grn-hero-field">
                    <span>Sale Order</span>
                    <b>{desp.sordNo}</b>
                  </div>
                  <div className="epp-grn-hero-field epp-grn-hero-supp">
                    <span>Customer</span>
                    <b title={`${desp.custName} (${desp.custCode})`}>
                      {desp.custName} <em>({desp.custCode})</em>
                    </b>
                  </div>
                  <span className={`epp-grn-status ${desp.needsProcess ? "is-warn" : "is-ok"}`}>
                    <i className={desp.needsProcess ? "ti ti-alert-triangle" : "ti ti-circle-check"} />
                    {desp.needsProcess ? "GL differs from net" : "GL in sync"}
                  </span>
                </div>
                <div className="epp-grn-kpis">
                  <div className="epp-grn-kpi">
                    <span>Receivable</span>
                    <b>{money(desp.amount)}</b>
                  </div>
                  <div className={`epp-grn-kpi${Number(desp.adjusted) > 0 ? " is-warn" : ""}`}>
                    <span>Adjusted</span>
                    <b>{money(desp.adjusted || 0)}</b>
                  </div>
                  <div className="epp-grn-kpi is-net">
                    <span>Net Amount</span>
                    <b>
                      {money(net)}
                      {changedLines.length > 0 && !sameNum(net, desp.totals.net) && (
                        <small className="epp-dsp-was"> (was {money(desp.totals.net)})</small>
                      )}
                    </b>
                  </div>
                  <div className={`epp-grn-kpi ${desp.needsProcess ? "is-warn" : "is-ok"}`}>
                    <span>GL Posted</span>
                    <b>{desp.glAmount === "" ? "Not posted" : money(desp.glAmount)}</b>
                  </div>
                </div>
              </div>

              {Number(desp.adjusted) > 0 && (
                <div className="epp-dsp-warn">
                  <i className="ti ti-alert-triangle" />
                  Receipts of {money(desp.adjusted)} are already adjusted against this invoice. Saving changes the invoice
                  amount; check the adjustment afterwards.
                </div>
              )}

              <div className="epp-grn-section-head">
                <h6>
                  Items <span className="epp-mst-count">{lines.length}</span>
                </h6>
                <p>Tick a line to change its Rate / Clg Rate; its scheme discount and tax are worked out at once. Save posts the invoice again.</p>
              </div>

              <div className="epp-grn-table-wrap">
                <table className="table epp-grn-table epp-dsp-table">
                  <thead>
                    <tr>
                      <th style={{ width: "36px" }}>
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={allTicked}
                          onChange={(event) => {
                            const on = event.target.checked;
                            setTicked(on ? Object.fromEntries(lines.map((l) => [l.id, true])) : {});
                            if (!on) {
                              setDrafts({});
                              setPreviews({});
                              setErrors({});
                            }
                          }}
                          disabled={busy || !lines.length}
                          aria-label="Tick all lines"
                        />
                      </th>
                      <th style={{ width: "36px" }}>#</th>
                      <th>Item</th>
                      <th style={{ width: "110px" }}>Lot No</th>
                      <th className="text-end" style={{ width: "80px" }}>Qty</th>
                      <th style={{ width: "115px" }}>Rate</th>
                      <th style={{ width: "115px" }}>Clg Rate</th>
                      <th style={{ width: "110px" }}>Scheme Disc</th>
                      <th style={{ width: "110px" }}>Tax Amt</th>
                      <th style={{ width: "125px" }}>Total Amt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, i) => {
                      const s = states[line.id];
                      return (
                        <tr key={line.id} className={`${ticked[line.id] ? "is-on" : ""}${s.changed ? " is-changed" : ""}`}>
                          <td>
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={Boolean(ticked[line.id])}
                              onChange={(event) => {
                                const on = event.target.checked;
                                setTicked((prev) => ({ ...prev, [line.id]: on }));
                                if (!on) {
                                  // Unticking drops the line's change.
                                  setDrafts((prev) => ({ ...prev, [line.id]: undefined }));
                                  setPreviews((prev) => ({ ...prev, [line.id]: undefined }));
                                  setErrors((prev) => ({ ...prev, [line.id]: undefined }));
                                }
                              }}
                              disabled={busy}
                              aria-label={`Tick line ${line.itemCode}`}
                            />
                          </td>
                          <td className="text-muted">{i + 1}</td>
                          <td>
                            <div className="epp-grn-item-code">{line.itemCode}</div>
                            <div className="epp-grn-item-descr">{line.itemDescr}</div>
                            <div className="epp-dsp-saved">
                              Rate {money(line.rate)} · Clg {money(line.rateClg)}
                              {line.hasScheme && <span className="epp-dsp-scheme">Scheme</span>}
                            </div>
                          </td>
                          <td>{line.lotNo && <span className="epp-grn-chip">{line.lotNo}</span>}</td>
                          <td className="text-end">{line.qty}</td>
                          {rateCell(line, "RATE", line.rate)}
                          {rateCell(line, "RATE_CLG", line.rateClg)}
                          {amountCell(s.schemeDisc, "Scheme discount", "", s.changed && s.fresh)}
                          {amountCell(s.taxAmt, "Tax amount", "is-tax", s.changed && s.fresh)}
                          {amountCell(s.total, "Total amount", "is-total", s.changed && s.fresh)}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={7} className="text-end">
                        Total
                      </td>
                      <td className="text-end">{money(sum("schemeDisc"))}</td>
                      <td className="text-end">{money(sum("taxAmt"))}</td>
                      <td className="text-end">{money(gross)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="epp-grn-bottom">
                <div className="epp-grn-actions">
                  <div className="epp-grn-actions-note">
                    <i className="ti ti-info-circle" />
                    <span>
                      Save updates the lines and the invoice, reverses the invoice's GL posting and posts it again, and
                      updates the receivable - in one step: if anything fails, nothing is changed.
                    </span>
                  </div>
                  {working && <div className="epp-dsp-status">Working out the tax...</div>}
                  {!working && stale.length > 0 && (
                    <div className="epp-dsp-status">Leave the rate box to work out the changed line first.</div>
                  )}
                  <div className="epp-grn-actions-btns">
                    <button type="button" className="btn btn-secondary" onClick={() => open("")} disabled={busy}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleSave}
                      disabled={busy || !changedLines.length || stale.length > 0 || hasErrors}
                    >
                      {saving
                        ? "Saving..."
                        : changedLines.length
                          ? `Save (${changedLines.length} line${changedLines.length > 1 ? "s" : ""})`
                          : "Save"}
                    </button>
                  </div>
                </div>

                <div className="epp-grn-taxbox">
                  <div className="epp-grn-taxbox-title">
                    Invoice Summary
                    {changedLines.length > 0 && <span className="epp-dsp-pending">tax breakup updates after saving</span>}
                  </div>
                  {sum("schemeDisc") > 0 && (
                    <div className="epp-grn-taxbox-row">
                      <span>Less: Scheme Discount</span>
                      <b>{money(sum("schemeDisc"))}</b>
                    </div>
                  )}
                  {desp.taxes.map((t, i) => (
                    <div className="epp-grn-taxbox-row" key={`${t.descr}-${i}`} title={t.inTotal ? undefined : "Not counted in the total"}>
                      <span>
                        {t.descr}
                        {!t.inTotal && <em> (not in total)</em>}
                      </span>
                      <b>{money(t.amount)}</b>
                    </div>
                  ))}
                  <div className="epp-grn-taxbox-row epp-dsp-strong">
                    <span>Gross Amount</span>
                    <b>{money(gross)}</b>
                  </div>
                  {desp.creditNotes.length > 0 && (
                    <>
                      {desp.creditNotes.map((c) => (
                        <div className="epp-grn-taxbox-row" key={c.refNo}>
                          <span>
                            Credit Note {c.refNo} <em>(invoice {c.invoice})</em>
                          </span>
                          <b>{money(c.amount)}</b>
                        </div>
                      ))}
                      <div className="epp-grn-taxbox-row epp-dsp-strong">
                        <span>Total Credit Note Amount</span>
                        <b>{money(desp.creditNotes.reduce((s, c) => s + Number(c.amount), 0))}</b>
                      </div>
                    </>
                  )}
                  {desp.rounding && (
                    <div className="epp-grn-taxbox-row">
                      <span>Rounding Amount</span>
                      <b>{money(rnd)}</b>
                    </div>
                  )}
                  <div className="epp-grn-taxbox-net">
                    <span>Net Amount</span>
                    <b>{money(net)}</b>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppDespatchCorrection;
