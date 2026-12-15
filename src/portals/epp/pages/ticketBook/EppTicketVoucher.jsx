import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import ModalPortal from "../../../../shared/components/ModalPortal";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import {
  deleteTicketDoc,
  getVoucherBill,
  getVoucherSetup,
  getVoucherTax,
  openTicketDoc,
  postVoucher,
  saveVoucherDocs,
  saveVoucherHead,
  saveVoucherLines,
} from "../../services/eppTicketService";
import { DateField, FieldError, SelectField } from "../attendance/AttendanceFields";
import { fieldErrors } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import { TextField } from "./ticketBookFields";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppTicketBook.css";

const emptyHead = (today) => ({
  TRAN_DATE: today,
  SUPP_CODE: "",
  REF_NO: "",
  REF_DATE: "",
  TRAN_TYPE: "I",
  REMARKS: "",
  PERS_BOOK: "N",
});
const n = (v) => {
  const x = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(x) ? x : 0;
};
const money = (v) => n(v).toFixed(2);
const isAmount = (v) => /^\d{0,13}(\.\d{0,2})?$/.test(String(v ?? "").trim());

// Lines as the page edits them: { ticketId: { on, values, tax, gross } }
const toLines = (bill) =>
  Object.fromEntries(
    (bill?.lines || []).map((l) => [
      l.ticketId,
      { on: l.on, values: { ...l.values }, tax: n(l.values.TAX_AMT), gross: n(l.values.SERV_AMT) + n(l.values.TAX_AMT) },
    ]),
  );

/*
 * EPP > Admin > Transaction > Ticket Booking Voucher (old ticket_voucher.php): a supplier's bill
 * (invoice or credit note) for the site's tickets.
 *   1. Enter the bill (date, supplier, bill no / date, type) and Save.
 *   2. Tick its tickets, enter the basic amount and service charges with their accounts (the tax
 *      on service charges is worked out from the tax environment), the rounding, and Save.
 *   3. "Create Voucher" (invoice) / "Create Debit Note" (credit note) posts it and raises the
 *      voucher's task; a personal booking is only confirmed. A posted bill is read-only.
 * Documents can be attached to each ticket of the bill. The picker on top opens a bill of the
 * EPP year.
 */
const EppTicketVoucher = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [bill, setBill] = useState(null); // the open bill, null = new
  const [head, setHead] = useState(null);
  const [headErrors, setHeadErrors] = useState({});
  const [lines, setLines] = useState({});
  const [lineErrors, setLineErrors] = useState({});
  const [rnd, setRnd] = useState({ amt: "0.00", acct: "" });
  const [busy, setBusy] = useState(""); // "", "open", "head", "lines", "post"
  const [taxing, setTaxing] = useState({});
  const [docModal, setDocModal] = useState(null); // line
  const headRef = useRef(null);
  const linesRef = useRef(null);

  useEffect(() => {
    let active = true;
    getVoucherSetup()
      .then((res) => {
        if (!active) return;
        const data = ok(res, "Unable to load the page.");
        setSetup(data);
        setHead(emptyHead(data.today));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Ticket Booking Voucher", fallback: "Unable to load the page." });
        setSetup({ failed: true, bills: [], options: {} });
        setHead(emptyHead(""));
      });
    return () => {
      active = false;
    };
  }, []);

  const show = (b) => {
    setBill(b);
    setHead(b ? { ...b.values } : emptyHead(setup?.today || ""));
    setHeadErrors({});
    setLines(toLines(b));
    setLineErrors({});
    setRnd({ amt: money(b?.totals?.RND_AMT), acct: b?.rndAcct || "" });
  };

  const openBill = async (id) => {
    if (!id) {
      show(null);
      return;
    }
    setBusy("open");
    try {
      show(ok(await getVoucherBill(id), "Unable to load the bill."));
    } catch (error) {
      handleError(error, { context: "Open bill", fallback: "Unable to load the bill." });
    } finally {
      setBusy("");
    }
  };

  const setHeadField = (name, value) => {
    setHead((p) => ({ ...p, [name]: value }));
    setHeadErrors((p) => ({ ...p, [name]: "" }));
  };

  const saveHead = async () => {
    const e = {};
    if (!head.TRAN_DATE) e.TRAN_DATE = "Please select the tran date.";
    if (!head.SUPP_CODE) e.SUPP_CODE = "Please select the supplier.";
    if (!head.REF_NO.trim()) e.REF_NO = "Please enter the bill no.";
    if (!head.REF_DATE) e.REF_DATE = "Please select the bill date.";
    if (!head.TRAN_TYPE) e.TRAN_TYPE = "Please select the type.";
    setHeadErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(headRef.current);
      return;
    }
    if (bill && bill.lineCount > 0) {
      const v = bill.values;
      const dropping = v.SUPP_CODE !== head.SUPP_CODE || v.TRAN_TYPE !== head.TRAN_TYPE || v.PERS_BOOK !== head.PERS_BOOK;
      if (dropping) {
        const yes = await confirmAction(
          "Change the supplier / type?",
          "The bill's ticked tickets will be removed, as they were for the old supplier / type.",
        );
        if (!yes) return;
      }
    }
    setBusy("head");
    try {
      const res = await saveVoucherHead(bill?.code || "", head);
      const data = ok(res, "Unable to save the bill.");
      notifySuccess(res.message);
      setSetup((p) => ({ ...p, bills: data.bills }));
      show(data.bill);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setHeadErrors(fe);
        setTimeout(() => focusFirstInvalid(headRef.current));
      } else handleError(error, { context: "Save bill", fallback: "Unable to save the bill." });
    } finally {
      setBusy("");
    }
  };

  const setLine = (tid, patch) =>
    setLines((p) => ({ ...p, [tid]: { ...p[tid], ...patch, values: { ...p[tid].values, ...(patch.values || {}) } } }));

  const setLineField = (tid, name, value) => {
    setLine(tid, { values: { [name]: value } });
    setLineErrors((p) => ({ ...p, [`${tid}.${name}`]: "" }));
    if (name === "ACCT_CODE") setLine(tid, { values: { CCTR_CODE: "", ANAL_CODE: "" } });
    if (name === "ACCT_CODE_SERV") setLine(tid, { values: { CCTR_CODE_SERV: "", ANAL_CODE_SERV: "" } });
  };

  // Service charges' tax, from the tax environment (nothing is saved).
  const refreshTax = async (tid, servAmt, env) => {
    const amt = n(servAmt);
    if (amt <= 0 || !env) {
      setLine(tid, { tax: 0, gross: amt });
      return;
    }
    setTaxing((p) => ({ ...p, [tid]: true }));
    try {
      const res = ok(await getVoucherTax(bill.code, env, money(amt)), "Unable to work out the tax.");
      setLine(tid, { tax: n(res.tax), gross: n(res.total) });
    } catch (error) {
      handleError(error, { context: "Tax", fallback: "Unable to work out the tax." });
    } finally {
      setTaxing((p) => ({ ...p, [tid]: false }));
    }
  };

  const saveLines = async () => {
    const e = {};
    const out = {};
    Object.entries(lines).forEach(([tid, l]) => {
      if (!l.on) return;
      const v = l.values;
      ["AMOUNT", "SERV_AMT"].forEach((k) => {
        if (!isAmount(v[k])) e[`${tid}.${k}`] = "Amount, 2 decimals.";
      });
      if (!bill.persBook) {
        if (n(v.AMOUNT) > 0) {
          if (!v.ACCT_CODE) e[`${tid}.ACCT_CODE`] = "Please select the A/c.";
          else if (!v.CCTR_CODE) e[`${tid}.CCTR_CODE`] = "Please select the cost centre.";
        }
        if (n(v.SERV_AMT) > 0) {
          if (!v.ACCT_CODE_SERV) e[`${tid}.ACCT_CODE_SERV`] = "Please select the A/c.";
          else if (!v.CCTR_CODE_SERV) e[`${tid}.CCTR_CODE_SERV`] = "Please select the cost centre.";
        }
      }
      out[tid] = { ...v, AMOUNT: money(v.AMOUNT), SERV_AMT: money(v.SERV_AMT) };
    });
    if (!/^-?\d{0,13}(\.\d{0,2})?$/.test(String(rnd.amt).trim())) e.rndAmt = "Rounding amount, 2 decimals.";
    if (n(rnd.amt) !== 0 && !rnd.acct) e.rndAcct = "Please select the rounding A/c.";
    setLineErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(linesRef.current);
      return;
    }
    setBusy("lines");
    try {
      const res = await saveVoucherLines(bill.code, out, money(rnd.amt), rnd.acct);
      const data = ok(res, "Unable to save the lines.");
      notifySuccess(res.message);
      show(data.bill);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setLineErrors(fe);
        setTimeout(() => focusFirstInvalid(linesRef.current));
      } else handleError(error, { context: "Save lines", fallback: "Unable to save the lines." });
    } finally {
      setBusy("");
    }
  };

  const post = async () => {
    const what = bill.persBook ? "Confirm this bill?" : bill.values.TRAN_TYPE === "I" ? "Create the voucher?" : "Create the debit note?";
    const yes = await confirmAction(what, "The saved lines are used. A posted bill can't be changed.");
    if (!yes) return;
    setBusy("post");
    try {
      const res = await postVoucher(bill.code);
      const data = ok(res, "Unable to post the bill.");
      notifySuccess(res.message);
      setSetup((p) => ({ ...p, bills: data.bills }));
      show(data.bill);
    } catch (error) {
      handleError(error, { context: "Post bill", fallback: "Unable to post the bill." });
    } finally {
      setBusy("");
    }
  };

  const pageTitle = entry?.screen.name || "Ticket Booking Voucher";
  if (setup === null || head === null) return <SDLPageLoader />;

  const o = setup.options || {};
  const bo = bill?.options || {};
  const locked = Boolean(bill?.locked);
  const working = Boolean(busy) || setup.failed;
  const isCredit = (bill?.values.TRAN_TYPE || head.TRAN_TYPE) === "C";
  const lineList = bill?.lines || [];
  const dirtyHead = bill && JSON.stringify(head) !== JSON.stringify(bill.values);

  // Totals of the ticked lines (as the old page's calAmt).
  const tot = Object.values(lines).reduce(
    (a, l) => (l.on ? { amt: a.amt + n(l.values.AMOUNT), serv: a.serv + n(l.values.SERV_AMT), tax: a.tax + n(l.tax) } : a),
    { amt: 0, serv: 0, tax: 0 },
  );
  const total = bill ? (isCredit ? tot.amt - (tot.serv + tot.tax) : tot.amt + tot.serv + tot.tax) : 0;
  const net = total + n(rnd.amt);
  const suppliers =
    head.SUPP_CODE && !(o.suppliers || []).some((s) => s.value === head.SUPP_CODE)
      ? [{ value: head.SUPP_CODE, label: head.SUPP_CODE }, ...(o.suppliers || [])]
      : o.suppliers || [];

  const acctSelect = (tid, l, name, options) => (
    <div className={lineErrors[`${tid}.${name}`] ? "is-invalid" : ""}>
      <SDLReactSelect
        value={l.values[name]}
        options={options}
        onChange={(v) => setLineField(tid, name, v || "")}
        isDisabled={!l.on || locked || working}
        hasError={Boolean(lineErrors[`${tid}.${name}`])}
        placeholder="Select"
      />
      <FieldError error={lineErrors[`${tid}.${name}`]} />
    </div>
  );
  const amountInput = (tid, l, name, onBlur) => (
    <>
      <input
        type="text"
        inputMode="decimal"
        className={`form-control amt${lineErrors[`${tid}.${name}`] ? " is-invalid" : ""}`}
        value={l.values[name]}
        onChange={(e) => setLineField(tid, name, e.target.value)}
        onBlur={onBlur}
        readOnly={!l.on || locked}
        disabled={working}
      />
      <FieldError error={lineErrors[`${tid}.${name}`]} />
    </>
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
            { text: entry?.module.name || "Admin" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body" ref={headRef}>
          <div className="epp-tkv-toolbar">
            <h5 className="epp-tkv-title">
              {bill ? "Bill Details" : "New Bill"}
              <span className="epp-tkv-count">{(setup.bills || []).length} bills this year</span>
            </h5>
            <div className="epp-tkv-picker">
              <SDLReactSelect
                value={bill?.code || ""}
                options={setup.bills || []}
                onChange={(v) => openBill(v)}
                placeholder={`Open a bill of this EPP year (${(setup.bills || []).length})`}
                isDisabled={working}
              />
            </div>
          </div>

          {busy === "open" && <SDLPageLoader />}

          {bill?.posted && !bill.persBook && (
            <div className="epp-tkv-refno">
              <i className="ti ti-file-check" />
              {bill.postedLabel} : {bill.posted}
            </div>
          )}
          {locked && (
            <div className="epp-vnd-note">
              <i className="ti ti-lock" />
              <span>This bill is {bill.persBook ? "confirmed" : "posted"} and can't be changed. Documents can still be attached.</span>
            </div>
          )}

          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!locked) saveHead();
            }}
          >
            <div className="row g-3">
              <div className="col-xl-3 col-md-4 col-sm-6">
                <DateField
                  label="Tran Date"
                  required
                  value={head.TRAN_DATE}
                  onChange={(v) => setHeadField("TRAN_DATE", v)}
                  error={headErrors.TRAN_DATE}
                  disabled={locked || working}
                  minDate={setup.frDate}
                  maxDate={setup.toDate}
                />
              </div>
              <div className="col-xl-3 col-md-4 col-sm-6">
                <SelectField label="Supplier" required value={head.SUPP_CODE} options={suppliers} onChange={(v) => setHeadField("SUPP_CODE", v)} error={headErrors.SUPP_CODE} disabled={locked || working} />
              </div>
              <div className="col-xl-3 col-md-4 col-sm-6">
                <TextField id="tkv-ref" label="Bill No" required value={head.REF_NO} onChange={(v) => setHeadField("REF_NO", v)} error={headErrors.REF_NO} disabled={locked || working} maxLength={15} />
              </div>
              <div className="col-xl-3 col-md-4 col-sm-6">
                <DateField label="Bill Date" required value={head.REF_DATE} onChange={(v) => setHeadField("REF_DATE", v)} error={headErrors.REF_DATE} disabled={locked || working} />
              </div>
              <div className="col-xl-3 col-md-4 col-sm-6">
                <SelectField label="Type" required value={head.TRAN_TYPE} options={o.types || []} onChange={(v) => setHeadField("TRAN_TYPE", v)} error={headErrors.TRAN_TYPE} disabled={locked || working} />
              </div>
              <div className="col-xl-6 col-md-8">
                <TextField id="tkv-rem" label="Remarks" value={head.REMARKS} onChange={(v) => setHeadField("REMARKS", v)} error={headErrors.REMARKS} disabled={locked || working} maxLength={100} />
              </div>
              <div className="col-xl-3 col-md-4">
                <div className="form-check" style={{ paddingTop: 34 }}>
                  <input
                    id="tkv-pers"
                    type="checkbox"
                    className="form-check-input"
                    checked={head.PERS_BOOK === "Y"}
                    onChange={(e) => setHeadField("PERS_BOOK", e.target.checked ? "Y" : "N")}
                    disabled={locked || working}
                  />
                  <label className="form-check-label" htmlFor="tkv-pers">
                    Personal Booking
                  </label>
                </div>
              </div>
            </div>
            <div className="row g-3 mt-0 epp-tkv-totals">
              {[
                ["Bill Amount", tot.amt],
                ["Service Charges", tot.serv],
                ["Tax Amount", tot.tax],
                ["Total Amount", total],
              ].map(([label, value]) => (
                <div className="col-xl-3 col-md-3 col-sm-6" key={label}>
                  <label className="form-label">{label}</label>
                  <input type="text" className="form-control" value={money(value)} readOnly />
                </div>
              ))}
            </div>
            {!locked && (
              <div className="epp-tkt-btns">
                <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "head"} isEditing={Boolean(bill)} disabled={working && busy !== "head"} />
                <CancelButton onClick={() => show(null)} disabled={working} />
              </div>
            )}
          </form>
        </div>
      </div>

      {bill && (
        <div className="card">
          <div className="card-body" ref={linesRef}>
            <h6 className="epp-ct-list-title mb-2">
              {isCredit ? "Cancelled tickets" : "Booked tickets"} of the supplier ({lineList.length})
              {dirtyHead && <span className="text-danger ms-2 small">Save the bill above first.</span>}
            </h6>
            <div className="epp-tkv-lines">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: "3%" }} />
                    <th style={{ width: "9%" }}>Particulars</th>
                    <th style={{ width: "10%" }}>Amount</th>
                    <th style={{ width: "15%" }}>A/c</th>
                    <th style={{ width: "15%" }}>Cost Center</th>
                    <th style={{ width: "15%" }}>Analysis Code</th>
                    <th style={{ width: "14%" }}>Tax Env</th>
                    <th style={{ width: "9%" }}>Tax</th>
                    <th style={{ width: "10%" }}>Net Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {lineList.length === 0 && (
                    <tr>
                      <td colSpan={9} className="text-center text-muted py-3">
                        No data found
                      </td>
                    </tr>
                  )}
                  {lineList.map((t) => {
                    const l = lines[t.ticketId];
                    if (!l) return null;
                    const lists = bo.acctLists || {};
                    const cc = (a) => lists[a]?.cctrs || [];
                    const an = (a) => lists[a]?.anals || [];
                    const showAcct = !bill.persBook;
                    return [
                      <tr key={`${t.ticketId}-h`} className={`epp-tkv-head${l.on ? " on" : ""}`}>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={l.on}
                            onChange={(e) => setLine(t.ticketId, { on: e.target.checked })}
                            disabled={locked || working}
                            aria-label={`Tick ${t.person}`}
                          />
                        </td>
                        <td colSpan={2} className="fw-semibold">
                          {t.person}
                        </td>
                        <td colSpan={2}>Place : {t.place}</td>
                        <td colSpan={2}>Travelling Date : {t.travelDate}</td>
                        <td colSpan={2}>
                          <div className="d-flex justify-content-between align-items-center">
                            <span>PNR : {t.pnr}</span>
                            <button type="button" className="epp-tkt-icon-btn text-primary" title="Documents" onClick={() => setDocModal(t)}>
                              <i className="ti ti-paperclip" />
                              {t.docs.length > 0 && <small className="ms-1">{t.docs.length}</small>}
                            </button>
                          </div>
                        </td>
                      </tr>,
                      <tr key={`${t.ticketId}-b`}>
                        <td colSpan={2} className="lbl">
                          Basic
                        </td>
                        <td className="amt">{amountInput(t.ticketId, l, "AMOUNT")}</td>
                        <td>{showAcct && acctSelect(t.ticketId, l, "ACCT_CODE", bo.accounts || [])}</td>
                        <td>{showAcct && acctSelect(t.ticketId, l, "CCTR_CODE", cc(l.values.ACCT_CODE))}</td>
                        <td>{showAcct && acctSelect(t.ticketId, l, "ANAL_CODE", an(l.values.ACCT_CODE))}</td>
                        <td colSpan={2}>
                          <input
                            type="text"
                            className="form-control epp-ct-upper"
                            placeholder="HSN NO"
                            maxLength={50}
                            value={l.values.HSN_NO}
                            onChange={(e) => setLineField(t.ticketId, "HSN_NO", e.target.value)}
                            readOnly={!l.on || locked}
                            disabled={working}
                          />
                        </td>
                        <td className="amt">{money(l.values.AMOUNT)}</td>
                      </tr>,
                      <tr key={`${t.ticketId}-s`}>
                        <td colSpan={2} className="lbl">
                          Service Charges
                        </td>
                        <td className="amt">
                          {amountInput(t.ticketId, l, "SERV_AMT", () => refreshTax(t.ticketId, l.values.SERV_AMT, l.values.TAX_ENV_SERV))}
                        </td>
                        <td>{showAcct && acctSelect(t.ticketId, l, "ACCT_CODE_SERV", bo.accounts || [])}</td>
                        <td>{showAcct && acctSelect(t.ticketId, l, "CCTR_CODE_SERV", cc(l.values.ACCT_CODE_SERV))}</td>
                        <td>{showAcct && acctSelect(t.ticketId, l, "ANAL_CODE_SERV", an(l.values.ACCT_CODE_SERV))}</td>
                        <td>
                          <div className={lineErrors[`${t.ticketId}.TAX_ENV_SERV`] ? "is-invalid" : ""}>
                            <SDLReactSelect
                              value={l.values.TAX_ENV_SERV}
                              options={bo.taxEnvs || []}
                              onChange={(v) => {
                                setLineField(t.ticketId, "TAX_ENV_SERV", v || "");
                                refreshTax(t.ticketId, l.values.SERV_AMT, v || "");
                              }}
                              isDisabled={!l.on || locked || working}
                              placeholder="Select"
                            />
                            <FieldError error={lineErrors[`${t.ticketId}.TAX_ENV_SERV`]} />
                          </div>
                        </td>
                        <td className="amt">{taxing[t.ticketId] ? <span className="spinner-border spinner-border-sm" /> : money(l.tax)}</td>
                        <td className="amt">{money(n(l.values.SERV_AMT) > 0 ? l.gross : 0)}</td>
                      </tr>,
                    ];
                  })}
                </tbody>
              </table>
            </div>

            <div className="row g-3 mt-2 epp-tkv-totals">
              <div className="col-xl-3 col-md-4 col-sm-6">
                <label className="form-label" htmlFor="tkv-rnd">
                  Rounding Amount
                </label>
                <input
                  id="tkv-rnd"
                  type="text"
                  inputMode="decimal"
                  className={`form-control text-end${lineErrors.rndAmt ? " is-invalid" : ""}`}
                  value={rnd.amt}
                  onChange={(e) => {
                    setRnd((p) => ({ ...p, amt: e.target.value }));
                    setLineErrors((p) => ({ ...p, rndAmt: "" }));
                  }}
                  readOnly={locked}
                  disabled={working}
                />
                <FieldError error={lineErrors.rndAmt} />
              </div>
              <div className="col-xl-4 col-md-5 col-sm-6">
                <SelectField
                  label="Rounding A/c"
                  value={rnd.acct}
                  options={o.rndAccounts || []}
                  onChange={(v) => {
                    setRnd((p) => ({ ...p, acct: v }));
                    setLineErrors((p) => ({ ...p, rndAcct: "" }));
                  }}
                  error={lineErrors.rndAcct}
                  disabled={locked || working}
                />
              </div>
              <div className="col-xl-3 col-md-3 col-sm-6">
                <label className="form-label">Net Amount</label>
                <input type="text" className="form-control" value={money(net)} readOnly />
              </div>
            </div>

            {!locked && lineList.length > 0 && (
              <div className="epp-tkt-btns">
                <SaveButton onClick={saveLines} isSubmitting={busy === "lines"} disabled={(working && busy !== "lines") || dirtyHead}>
                  Save
                </SaveButton>
                {bill.lineCount > 0 && (
                  <SaveButton onClick={post} isSubmitting={busy === "post"} disabled={(working && busy !== "post") || dirtyHead} className="btn-success">
                    {bill.persBook ? "Confirm" : bill.values.TRAN_TYPE === "I" ? "Create Voucher" : "Create Debit Note"}
                  </SaveButton>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {docModal && bill && (
        <TicketDocsModal
          billId={bill.code}
          line={docModal}
          onClose={() => setDocModal(null)}
          onDocs={(docs) => {
            setBill((p) => ({ ...p, lines: p.lines.map((x) => (x.ticketId === docModal.ticketId ? { ...x, docs } : x)) }));
            setDocModal((p) => ({ ...p, docs }));
          }}
        />
      )}
    </>
  );
};

/* Documents of a ticket of the bill (old ticket_voucher_det.php). */
const TicketDocsModal = ({ billId, line, onClose, onDocs }) => {
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const save = async () => {
    if (!files.length) {
      setError("Please choose the documents.");
      return;
    }
    if (files.some((f) => f.size > 2 * 1024 * 1024)) {
      setError("A file must not be larger than 2 MB.");
      return;
    }
    setSaving(true);
    try {
      const res = await saveVoucherDocs(billId, line.ticketId, files);
      const data = ok(res, "Unable to attach the documents.");
      notifySuccess(res.message);
      onDocs(data.docs);
      setFiles([]);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      const fe = fieldErrors(err);
      if (fe.DOC_PATH) setError(fe.DOC_PATH);
      else handleError(err, { context: "Attach documents", fallback: "Unable to attach the documents." });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (doc) => {
    const yes = await confirmAction("Delete this document?", `${doc.name} - you won't be able to revert this.`);
    if (!yes) return;
    try {
      const res = await deleteTicketDoc(doc.id);
      const data = ok(res, "Unable to delete the document.");
      notifySuccess(res.message);
      onDocs(data.docs);
    } catch (err) {
      handleError(err, { context: "Delete document", fallback: "Unable to delete the document." });
    }
  };

  return (
    <ModalPortal>
      <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">Ticket Documents - {line.person}</h5>
              <button type="button" className="btn-close" onClick={onClose} aria-label="Close" disabled={saving} />
            </div>
            <div className="modal-body">
              <div className="text-muted small mb-2">
                {line.place} · {line.travelDate} · PNR {line.pnr}
              </div>
              <label className="form-label" htmlFor="tkv-docs">
                Documents
              </label>
              <input
                id="tkv-docs"
                ref={fileRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                className={`form-control${error ? " is-invalid" : ""}`}
                onChange={(e) => {
                  setFiles(Array.from(e.target.files || []));
                  setError("");
                }}
                disabled={saving}
              />
              {error ? <FieldError error={error} /> : <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB each.</div>}
              <div className="epp-tkt-docs mt-3">
                {line.docs.length === 0 && <span className="text-muted">No documents yet.</span>}
                {line.docs.map((d) => (
                  <span className="epp-tkt-doc" key={d.id}>
                    <button
                      type="button"
                      className="open"
                      onClick={() =>
                        openTicketDoc(d.id).catch((err) =>
                          handleError(err, { context: "Open document", fallback: "Unable to open the document." }),
                        )
                      }
                    >
                      <i className="ti ti-download me-1" />
                      {d.name}
                    </button>
                    <button type="button" className="del" onClick={() => remove(d)} title="Delete" disabled={saving}>
                      <i className="ti ti-trash" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
            <div className="modal-footer justify-content-center">
              <SaveButton onClick={save} isSubmitting={saving}>
                Save
              </SaveButton>
              <CancelButton onClick={onClose} disabled={saving} />
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default EppTicketVoucher;
