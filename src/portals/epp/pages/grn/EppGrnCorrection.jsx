import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { cleanNumber } from "../item/itemConfig";
import {
  getGrnCorrection,
  getGrnCorrectionSetup,
  processGrnCorrection,
  saveGrnLine,
} from "../../services/eppGrnCorrectionService";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/customer/eppCustomer.css";
import "./eppGrnCorrection.css";

const money = (v) => (v === "" || v == null ? "" : Number(v).toFixed(2));

/*
 * EPP > System > Data Process > GRN (old grn_correction.php): corrects a confirmed GRN of the
 * EPP site and year that isn't vouched yet.
 * - Tick a line to change its quantity / rate; its tax environment can always be changed.
 *   A change is saved at once (tax worked out again, line and GRN totals updated), as before.
 * - "Process Transaction" posts the GRN to the GL again (old posting reversed, new one made).
 * Stock, QC and the purchase order keep the quantity received.
 */
const EppGrnCorrection = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState("");
  const [result, setResult] = useState({ key: null, data: null });
  const [ticked, setTicked] = useState({}); // { lineId: true }
  const [drafts, setDrafts] = useState({}); // { lineId: { QUANTITY, RATE } } typed, not saved yet
  const [errors, setErrors] = useState({}); // { lineId: { FIELD: message } }
  const [savingLine, setSavingLine] = useState("");
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    let active = true;
    getGrnCorrectionSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the GRN page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load GRN page", fallback: "Unable to load the GRN page." });
        setSetup({ grns: [], taxEnvs: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    getGrnCorrection(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the GRN.");
        if (active) setResult({ key: selected, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load GRN", fallback: "Unable to load the GRN." });
        setResult({ key: selected, data: null });
      });
    return () => {
      active = false;
    };
  }, [selected]);

  const taxEnvs = useMemo(() => setup?.taxEnvs || [], [setup]);

  const open = (id) => {
    setSelected(id);
    setTicked({});
    setDrafts({});
    setErrors({});
  };

  const busy = Boolean(savingLine) || processing;

  /** Saves a line with its typed quantity / rate and the given tax environment. */
  const saveLine = async (line, taxEnv) => {
    const draft = drafts[line.id] || {};
    const values = {
      QUANTITY: draft.QUANTITY ?? line.quantity,
      RATE: draft.RATE ?? line.rate,
      TAX_ENV: taxEnv ?? line.taxEnv,
    };
    if (values.QUANTITY === line.quantity && values.RATE === line.rate && values.TAX_ENV === line.taxEnv) {
      setDrafts((prev) => ({ ...prev, [line.id]: undefined }));
      return;
    }
    const next = {};
    if (!String(values.QUANTITY).trim()) next.QUANTITY = "Please enter the quantity.";
    if (!String(values.RATE).trim()) next.RATE = "Please enter the rate.";
    if (Object.keys(next).length) {
      setErrors((prev) => ({ ...prev, [line.id]: next }));
      return;
    }
    setSavingLine(line.id);
    try {
      const res = await saveGrnLine(result.data.tranId, line.id, values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save the line."), { data: res });
      notifySuccess(res.message || "Line saved.");
      setResult({ key: selected, data: res.data });
      setDrafts((prev) => ({ ...prev, [line.id]: undefined }));
      setErrors((prev) => ({ ...prev, [line.id]: undefined }));
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length)
        setErrors((prev) => ({ ...prev, [line.id]: error.data.errors }));
      else handleError(error, { context: "Save GRN line", fallback: "Unable to save the line." });
    } finally {
      setSavingLine("");
    }
  };

  const handleProcess = async () => {
    if (busy) return;
    const grn = result.data;
    const ok = await confirmAction(
      "Process this GRN?",
      `The GL posting of ${grn.tranId} is reversed and made again from its current amounts (net ${money(grn.netAmt)}).`,
    );
    if (!ok) return;
    setProcessing(true);
    try {
      const res = await processGrnCorrection(grn.tranId);
      if (!res?.status) throw new Error(res?.message || "Unable to process the transaction.");
      notifySuccess(res.message || "Transaction processed.");
      setResult({ key: selected, data: res.data });
    } catch (error) {
      handleError(error, { context: "Process GRN", fallback: "Unable to process the transaction." });
    } finally {
      setProcessing(false);
    }
  };

  const pageTitle = entry?.screen.name || "GRN";
  if (setup === null) return <SDLPageLoader />;

  const loading = Boolean(selected) && result.key !== selected;
  const grn = selected && !loading ? result.data : null;

  const numberCell = (line, field, savedValue) => {
    const editable = ticked[line.id] && !busy;
    const value = drafts[line.id]?.[field] ?? savedValue;
    const error = errors[line.id]?.[field];
    return (
      <td>
        <input
          type="text"
          inputMode="decimal"
          className={`form-control form-control-sm text-end${error ? " is-invalid" : ""}`}
          value={value}
          readOnly={!editable}
          disabled={!ticked[line.id]}
          onChange={(event) => {
            const v = cleanNumber(event.target.value);
            setDrafts((prev) => ({ ...prev, [line.id]: { ...prev[line.id], [field]: v } }));
            setErrors((prev) => ({ ...prev, [line.id]: { ...prev[line.id], [field]: "" } }));
          }}
          onBlur={() => editable && saveLine(line)}
          onKeyDown={(event) => event.key === "Enter" && editable && event.currentTarget.blur()}
          aria-label={`${field === "QUANTITY" ? "Quantity" : "Rate"} of line ${line.itemCode}`}
        />
        {error && <div className="epp-grn-err">{error}</div>}
      </td>
    );
  };

  // Worked-out amounts in read-only boxes, as the old page.
  const amountCell = (value, label, tone = "") => (
    <td>
      <input
        type="text"
        className={`form-control form-control-sm text-end epp-grn-amt ${tone}`.trim()}
        value={money(value)}
        readOnly
        tabIndex={-1}
        aria-label={label}
      />
    </td>
  );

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
              {grn ? "GRN Details" : "GRN Correction"}
              <span className="epp-mst-count">{setup.grns.length}</span>
            </h5>
            <div className="epp-mst-actions epp-cust-actions">
              <div className="epp-cust-picker epp-grn-picker">
                <SDLReactSelect
                  value={selected}
                  options={setup.grns}
                  onChange={(next) => next && next !== selected && open(next)}
                  placeholder={`Select GRN (${setup.grns.length})`}
                  isClearable={false}
                  isDisabled={setup.failed || busy}
                />
              </div>
            </div>
          </div>

          {!selected && !setup.failed && (
            <div className="epp-grn-empty">
              <i className="ti ti-file-search" />
              <b>Select a GRN to correct</b>
              <span>
                Confirmed GRNs of site {setup.site} in this year that aren't vouched yet ({setup.grns.length}).
              </span>
            </div>
          )}

          {loading && <SDLPageLoader />}

          {selected && !loading && !grn && <div className="text-center text-muted py-5">Unable to load this GRN.</div>}

          {grn && (
            <>
              <div className="epp-grn-hero">
                <div className="epp-grn-hero-row">
                  <div className="epp-grn-hero-no">
                    <span>GRN</span>
                    <b>{grn.tranId}</b>
                  </div>
                  <div className="epp-grn-hero-field">
                    <span>GRN Date</span>
                    <b>{grn.date}</b>
                  </div>
                  <div className="epp-grn-hero-field">
                    <span>Purchase Order</span>
                    <b>
                      {grn.purcOrder}
                      {grn.poDate && <em> · {grn.poDate}</em>}
                    </b>
                  </div>
                  <div className="epp-grn-hero-field epp-grn-hero-supp">
                    <span>Supplier</span>
                    <b title={`${grn.suppName} (${grn.suppCode})`}>
                      {grn.suppName} <em>({grn.suppCode})</em>
                    </b>
                  </div>
                  <span className={`epp-grn-status ${grn.needsProcess ? "is-warn" : "is-ok"}`}>
                    <i className={grn.needsProcess ? "ti ti-alert-triangle" : "ti ti-circle-check"} />
                    {grn.needsProcess ? "GL needs processing" : "GL in sync"}
                  </span>
                </div>
                <div className="epp-grn-kpis">
                  <div className="epp-grn-kpi">
                    <span>Amount</span>
                    <b>{money(grn.amount)}</b>
                  </div>
                  <div className="epp-grn-kpi">
                    <span>Tax Amount</span>
                    <b>{money(grn.tax)}</b>
                  </div>
                  <div className="epp-grn-kpi is-net">
                    <span>Net Amount</span>
                    <b>{money(grn.netAmt)}</b>
                  </div>
                  <div className={`epp-grn-kpi ${grn.needsProcess ? "is-warn" : "is-ok"}`}>
                    <span>GL Posted</span>
                    <b>
                      {grn.glAmount === "" ? "Not posted" : money(grn.glAmount)}
                      {grn.needsProcess && grn.glAmount !== "" && (
                        <small> (diff {money(Number(grn.netAmt) - Number(grn.glAmount))})</small>
                      )}
                    </b>
                  </div>
                </div>
              </div>

              <div className="epp-grn-section-head">
                <h6>
                  Items <span className="epp-mst-count">{grn.lines.length}</span>
                </h6>
                <p>
                  Tick a line to change its quantity, rate or tax env. Each change is saved at once; then process the
                  transaction to post the GL.
                </p>
              </div>

              <div className="epp-grn-table-wrap">
                <table className="table epp-grn-table">
                  <thead>
                    <tr>
                      <th style={{ width: 44 }} />
                      <th style={{ width: 36 }}>#</th>
                      <th>Item</th>
                      <th style={{ width: 130 }}>Lot No</th>
                      <th style={{ width: 110 }} className="text-end">
                        Quantity
                      </th>
                      <th style={{ width: 110 }} className="text-end">
                        Rate
                      </th>
                      <th style={{ width: 120 }} className="text-end">
                        Amount
                      </th>
                      <th style={{ width: 280 }}>Tax Env</th>
                      <th style={{ width: 110 }} className="text-end">
                        Tax Amt
                      </th>
                      <th style={{ width: 120 }} className="text-end">
                        Total Amt
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {grn.lines.map((line, index) => {
                      const saving = savingLine === line.id;
                      const envError = errors[line.id]?.TAX_ENV;
                      return (
                        <tr key={line.id} className={ticked[line.id] ? "is-on" : undefined}>
                          <td className="text-center">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={Boolean(ticked[line.id])}
                              disabled={busy}
                              onChange={(event) => {
                                const on = event.target.checked;
                                setTicked((prev) => ({ ...prev, [line.id]: on }));
                                if (!on) {
                                  setDrafts((prev) => ({ ...prev, [line.id]: undefined }));
                                  setErrors((prev) => ({ ...prev, [line.id]: undefined }));
                                }
                              }}
                              aria-label={`Change line ${index + 1}`}
                              title="Tick to change quantity / rate"
                            />
                          </td>
                          <td className="text-muted">
                            {saving ? <span className="spinner-border spinner-border-sm text-primary" /> : index + 1}
                          </td>
                          <td>
                            <div className="epp-grn-item-code">{line.itemCode}</div>
                            <div className="epp-grn-item-descr">{line.itemDescr}</div>
                          </td>
                          <td>{line.lotNo && <span className="epp-grn-chip">{line.lotNo}</span>}</td>
                          {numberCell(line, "QUANTITY", line.quantity)}
                          {numberCell(line, "RATE", line.rate)}
                          {amountCell(line.amount, "Amount")}
                          <td>
                            <SDLReactSelect
                              value={line.taxEnv}
                              options={
                                line.taxEnv && !taxEnvs.some((o) => o.value === line.taxEnv)
                                  ? [{ value: line.taxEnv, label: line.taxEnv }, ...taxEnvs]
                                  : taxEnvs
                              }
                              onChange={(next) => next && next !== line.taxEnv && saveLine(line, next)}
                              isClearable={false}
                              isDisabled={busy}
                              hasError={Boolean(envError)}
                            />
                            {envError && <div className="epp-grn-err">{envError}</div>}
                          </td>
                          {amountCell(line.taxAmt, "Tax amount", "is-tax")}
                          {amountCell(line.netAmt, "Total amount", "is-total")}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={8} className="text-end">
                        Total
                      </td>
                      <td className="text-end">{money(grn.totals.tax)}</td>
                      <td className="text-end">{money(grn.totals.net)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="epp-grn-bottom">
                <div className="epp-grn-actions">
                  <div className="epp-grn-actions-note">
                    <i className="ti ti-info-circle" />
                    <span>
                      Process Transaction reverses this GRN's GL posting and posts it again from the current amounts, in
                      one step: if anything fails, nothing is changed.
                    </span>
                  </div>
                  <div className="epp-grn-actions-btns">
                    <button type="button" className="btn btn-secondary" onClick={() => open("")} disabled={busy}>
                      Cancel
                    </button>
                    <button type="button" className="btn btn-primary" onClick={handleProcess} disabled={busy}>
                      {processing ? "Processing..." : "Process Transaction"}
                    </button>
                  </div>
                </div>

                <div className="epp-grn-taxbox">
                  <div className="epp-grn-taxbox-title">Tax Breakup</div>
                  <div className="epp-grn-taxbox-row">
                    <span>Taxable Amount</span>
                    <b>{money(grn.amount)}</b>
                  </div>
                  {grn.taxes.map((t, i) => (
                    <div className="epp-grn-taxbox-row" key={`${t.descr}-${i}`}>
                      <span>
                        {t.descr} <em>on {money(t.taxable)}</em>
                      </span>
                      <b>{money(t.amount)}</b>
                    </div>
                  ))}
                  {!grn.taxes.length && <div className="epp-grn-taxbox-row text-muted">No tax on this GRN.</div>}
                  <div className="epp-grn-taxbox-net">
                    <span>Net Amount</span>
                    <b>{money(grn.totals.net)}</b>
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

export default EppGrnCorrection;
