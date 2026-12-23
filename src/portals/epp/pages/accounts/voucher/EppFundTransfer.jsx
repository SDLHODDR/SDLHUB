import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import Badge from "../../../../../shared/components/Badge";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getFund, getFundAcct, getFundBank, openFundPrint, saveFund, sendFund } from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Fund Transfer";
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", C: "bg-success" };
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;

/** Data from the server for a key (a bank's details, an account's cost centres). */
const useRemote = (key, load, pick, context) => {
  const [state, setState] = useState({ key: "", data: null });
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    load(key)
      .then((res) => active && setState({ key, data: pick(ok(res, `Unable to load the ${context}.`)) }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: `Unable to load the ${context}.` });
        setState({ key, data: pick({}) });
      });
    return () => {
      active = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- load / pick are fixed per use
  if (!key) return { data: pick({}), loading: false, ready: false };
  return { data: state.key === key ? state.data : pick({}), loading: state.key !== key, ready: state.key === key };
};

/** Options with the record's own value added when it isn't listed (e.g. no longer active). */
const withKept = (options, value, label) =>
  value && !options.some((o) => o.value === value) ? [...options, { value, label: label || value }] : options;

/** "222022 - STATE BANK OF INDIA" of a bank's balance account / cost centre. */
const codeName = (code, name) => (code ? `${code}${name ? ` - ${name}` : ""}` : "");

/** The transfer's form. `transfer` null = a new one. */
const FundForm = ({ page, transfer, readOnly, onSaved, onNew, onPrint }) => {
  const ctx = page.context;
  const t = transfer;
  const [f, bindForm] = useCoaForm(
    t
      ? {
          date: t.date, mode: t.mode, bankFrom: t.bankFrom, siteFrom: t.siteFrom, bankTo: t.bankTo, siteTo: t.siteTo, refNo: t.refNo,
          refDate: t.refDate, amount: amountInput(t.amount), acctBc: t.acctBc, cctrBc: t.cctrBc, bankCharges: amountInput(t.bankCharges),
          anal: t.anal, remarks: t.remarks,
        }
      : {
          date: ctx.today, mode: "", bankFrom: "", siteFrom: "", bankTo: "", siteTo: "", refNo: "", refDate: "", amount: "", acctBc: "",
          cctrBc: "", bankCharges: "", anal: "", remarks: "",
        },
    (v) => {
      const e = {
        ...requireFields(v, {
          date: "Please enter the transfer date.",
          mode: "Please select the transfer mode.",
          bankFrom: "Please select the bank from.",
          siteFrom: "Please select the site from.",
          bankTo: "Please select the bank to.",
          siteTo: "Please select the site to.",
          amount: "Please enter the amount.",
        }),
        ...amountErrors(v, { amount: "amount", bankCharges: "bank charges" }),
      };
      if (!e.amount && v.amount && num(v.amount) <= 0) e.amount = "The amount must be more than zero.";
      if (v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)) {
        e.date = `The transfer date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`;
      }
      if (!e.bankTo && v.bankFrom && v.bankFrom === v.bankTo && v.siteFrom && v.siteFrom === v.siteTo) e.bankTo = "Both banks must be different.";
      if (!e.bankCharges && num(v.bankCharges) > 0) {
        if (!v.acctBc) e.acctBc = "Please select the bank charges account.";
        if (!v.cctrBc) e.cctrBc = "Please select the bank charges cost centre.";
      }
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const pickBank = (d) => d.bank || null;
  const from = useRemote(v.bankFrom, getFundBank, pickBank, "bank's details");
  const to = useRemote(v.bankTo, getFundBank, pickBank, "bank's details");
  const bc = useRemote(v.acctBc, getFundAcct, (d) => d.cctrs || [], "cost centres");

  // A bank picked here: its site (the only one, or this site for Bank From) and, for Bank From,
  // its bank charges account are filled in once its details arrive (as the old page).
  const fill = useRef({ From: false, To: false });
  useEffect(() => {
    if (!from.ready || !fill.current.From) return;
    fill.current.From = false;
    const sites = from.data?.sites || [];
    const site = sites.some((s) => s.value === ctx.site) ? ctx.site : sites.length === 1 ? sites[0].value : "";
    f.setField("siteFrom", site);
    if (from.data?.acctBc) {
      f.setField("acctBc", from.data.acctBc);
      f.setField("cctrBc", from.data.cctrBc || "");
    }
  }, [from.ready, v.bankFrom]); // eslint-disable-line react-hooks/exhaustive-deps -- f.setField is stable enough here
  useEffect(() => {
    if (!to.ready || !fill.current.To) return;
    fill.current.To = false;
    const sites = to.data?.sites || [];
    f.setField("siteTo", sites.length === 1 ? sites[0].value : "");
  }, [to.ready, v.bankTo]); // eslint-disable-line react-hooks/exhaustive-deps -- f.setField is stable enough here

  const names = page.names || {};
  const side = (bank, info, own) => {
    if (info) return { acct: codeName(info.acct, info.acctName), cctr: codeName(info.cctr, info.cctrName), sites: info.sites || [] };
    if (t && own) return { acct: names.acct?.[own.acct] || own.acct, cctr: names.cctr?.[own.cctr] || own.cctr, sites: own.sites };
    return { acct: "", cctr: "", sites: [] };
  };
  const sFrom = side(v.bankFrom, from.data, t && v.bankFrom === t.bankFrom ? { acct: t.acctFrom, cctr: t.cctrFrom, sites: t.sitesFrom } : null);
  const sTo = side(v.bankTo, to.data, t && v.bankTo === t.bankTo ? { acct: t.acctTo, cctr: t.cctrTo, sites: t.sitesTo } : null);
  const sitesFrom = t && v.bankFrom === t.bankFrom ? withKept(sFrom.sites, t.siteFrom) : sFrom.sites;
  const sitesTo = t && v.bankTo === t.bankTo ? withKept(sTo.sites, t.siteTo) : sTo.sites;
  const bcCctrs = t && v.acctBc === t.acctBc ? withKept(bc.ready ? bc.data : page.bcCctrs || [], t.cctrBc, names.cctr?.[t.cctrBc]) : bc.data;
  const net = num(v.amount) + num(v.bankCharges);

  const setField = (name, value) => {
    if (["bankFrom", "bankTo", "acctBc"].includes(name) && value === v[name]) return;
    f.setField(name, value);
    if (name === "bankFrom") {
      f.setField("siteFrom", t && value === t.bankFrom ? t.siteFrom : "");
      fill.current.From = Boolean(value) && !(t && value === t.bankFrom);
    }
    if (name === "bankTo") {
      f.setField("siteTo", t && value === t.bankTo ? t.siteTo : "");
      fill.current.To = Boolean(value) && !(t && value === t.bankTo);
    }
    if (name === "acctBc") f.setField("cctrBc", t && value === t.acctBc ? t.cctrBc : "");
  };

  const shown = { ...v, acctFrom: sFrom.acct, cctrFrom: sFrom.cctr, acctTo: sTo.acct, cctrTo: sTo.cctr };
  const needBc = num(v.bankCharges) > 0;
  const grid = (fields) => (
    <VendorGrid
      idPrefix="epp-ft"
      fields={fields}
      values={shown}
      setField={setField}
      errors={f.errors}
      disabled={disabled}
      sizes={{ refNo: 20, amount: 15, bankCharges: 15, remarks: 60 }}
    />
  );
  const col = "col-lg-3 col-md-6";

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => saveFund({ ...values, id: t?.id || "" }), onSaved);
      }}
    >
      {grid([
        ["date", "Date", "date", null, true, col],
        ["mode", "Transfer Mode", "select", page.modes, true, col],
      ])}
      <h6 className="epp-ft-side">From</h6>
      {grid([
        ["bankFrom", "Bank From", "select", pickable(page.banksFrom, t?.bankFrom), true, col],
        ["siteFrom", "Site From", "select", sitesFrom, true, col, { loading: from.loading, disabled: !v.bankFrom }],
        ["acctFrom", "A/c Description", "text", null, false, col, { disabled: true }],
        ["cctrFrom", "Cost Center", "text", null, false, col, { disabled: true }],
      ])}
      <h6 className="epp-ft-side">To</h6>
      {grid([
        ["bankTo", "Bank To", "select", pickable(page.banksTo, t?.bankTo), true, col],
        ["siteTo", "Site To", "select", sitesTo, true, col, { loading: to.loading, disabled: !v.bankTo }],
        ["acctTo", "A/c Description", "text", null, false, col, { disabled: true }],
        ["cctrTo", "Cost Center", "text", null, false, col, { disabled: true }],
      ])}
      <h6 className="epp-ft-side">Amount</h6>
      {grid([
        ["refNo", "Reference No", "text", null, false, col],
        ["refDate", "Reference Date", "date", null, false, col],
        ["amount", "Amount", "number", null, true, col],
        ["bankCharges", "Bank Charges", "number", null, false, col],
        ["acctBc", "A/c Bank Charges", "select", pickable(page.bcAccounts, t?.acctBc), needBc, "col-lg-6"],
        ["cctrBc", "Cost Center", "select", bcCctrs, needBc, col, { loading: bc.loading, disabled: !v.acctBc }],
        ["anal", "A/c Analysis", "select", pickable(page.analyses, t?.anal), false, col],
        ["remarks", "Remarks", "text", null, false, "col-12"],
      ])}
      <div className="epp-mv-facts mt-3">
        <div>
          <span className="text-muted">Amount</span>
          <strong>{money(v.amount)}</strong>
        </div>
        <div>
          <span className="text-muted">Bank Charges</span>
          <strong>{money(v.bankCharges)}</strong>
        </div>
        <div>
          <span className="text-muted">Net Amount (from {v.bankFrom || "bank"})</span>
          <strong>{money(net)}</strong>
        </div>
      </div>
      {/* As the old page: Save, Print (authorized) and Cancel (back to a new transfer) in one row. */}
      {(!readOnly || onPrint || (t && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(t)} />}
          {onPrint && (
            <button type="button" className="btn btn-outline-primary" onClick={onPrint} disabled={f.saving}>
              <i className="ti ti-printer me-1" />
              Print
            </button>
          )}
          {t && onNew && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const FundBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getFund's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getFund(id), "Unable to load the fund transfers.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((n) => n + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the fund transfers." });
      setPage((p) => p || { failed: true });
    } finally {
      if (mine === seq.current) setLoadingId("");
    }
  };

  useEffect(() => {
    load(task?.tranCode || ""); // eslint-disable-line react-hooks/set-state-in-effect
  }, [task?.tranCode]);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} menu="Voucher" />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the fund transfers. Please reload the page.</div>
        </div>
      </>
    );
  }

  const t = page.transfer || null;
  const readOnly = Boolean(task) || (t ? !t.editable : page.access !== "edit");

  const onSaved = (data) => {
    setPage(data);
    setFormKey((n) => n + 1);
  };

  const send = async () => {
    if (busy) return;
    const sure = await confirmAction("Send for authorization?", `Fund transfer ${t.id} (${money(t.net)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (!sure) return;
    setBusy(true);
    try {
      const res = await sendFund(t.id);
      const data = ok(res, "Unable to send the transfer for authorization.");
      notifySuccess(res.message || "Sent.");
      onSaved(data);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to send the transfer for authorization." });
    } finally {
      setBusy(false);
    }
  };

  const print = () => openFundPrint(t.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to make the print." }));

  return (
    <>
      {task ? (
        <div className="page-header">
          <div className="page-title">
            <h4>{TITLE}</h4>
          </div>
          <BreadcrumbNav items={[{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || TITLE }]} />
        </div>
      ) : (
        <SetupHeader entry={entry} title={TITLE} menu="Voucher" />
      )}
      {task && (
        <div className="alert alert-info d-flex gap-2 align-items-start">
          <i className="ti ti-info-circle mt-1" />
          <div>Fund transfers are authorized and posted in the old EPP for now. Please authorize this one there.</div>
        </div>
      )}
      <div className="card">
        <div className="card-body">
          <div className="d-flex flex-wrap gap-2 align-items-start justify-content-between mb-3">
            <h5 className="mb-0">
              {t ? `Voucher ${t.id}` : "New Fund Transfer"}
              <span className="text-muted fw-normal ms-2 small">
                {page.context.year} · Site {page.context.site}
              </span>
              {t && <Badge text={t.statusText} className={`ms-2 ${STATUS_BADGE[t.status] || "bg-secondary"}`} />}
            </h5>
            {!task && (
              <div className="d-flex flex-wrap gap-2 align-items-end epp-jv-pick">
                <div className="flex-grow-1">
                  <VendorGrid
                    idPrefix="epp-ft-pick"
                    fields={[["id", "Open a transfer", "select", page.transfers, false, "col-12", { loading: Boolean(loadingId) }]]}
                    values={{ id: t?.id || "" }}
                    setField={(_n, value) => load(value || "")}
                    errors={{}}
                    disabled={busy}
                  />
                </div>
              </div>
            )}
          </div>
          {t?.confirmed && <p className="text-muted small mb-3">Authorized. It can&apos;t be changed any more.</p>}
          {t && t.status === "T" && !readOnly && (
            <p className="text-muted small mb-3">Awaiting authorization. Changing it takes it back to New; send it again afterwards.</p>
          )}
          {t && !t.editable && !t.confirmed && !task && page.access === "edit" && (
            <p className="text-muted small mb-3">This transfer is of another year; it can&apos;t be changed here.</p>
          )}
          {!t && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a transfer to see it.</p>
          ) : (
            <FundForm
              key={`${t?.id || "new"}/${formKey}`}
              page={page}
              transfer={t}
              readOnly={readOnly}
              onSaved={onSaved}
              onNew={task ? null : () => load("")}
              onPrint={t?.confirmed ? print : null}
            />
          )}
          {t && !readOnly && t.status === "N" && (
            <div className="d-flex flex-column align-items-center gap-1 mt-3">
              <button type="button" className="btn btn-warning" onClick={send} disabled={busy || !t.canSend}>
                {busy ? "Processing..." : "Send for Authorization"}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

/*
 * EPP > Accounts > Voucher > Fund Transfer (old fund_transfer.php): money moved from one of the
 * site's banks to another bank (maybe at another site), with bank charges. Save it, then Send for
 * Authorization. Authorizing and posting are done in the old EPP; opened from its task, the
 * transfer shows read-only.
 */
const EppFundTransfer = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <FundBody key={version} entry={entry} task={task} />;
};

export default EppFundTransfer;
