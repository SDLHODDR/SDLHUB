import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import {
  getOtherReceipt,
  getOtherReceiptCctrs,
  getOtherReceiptParties,
  getOtherReceiptTask,
  otherReceiptAction,
} from "../../../services/eppOtherReceiptService";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import { money } from "./receiptUtils";
import "./receipt.css";

const TITLE = "Other Receipt";
const FAILED = {
  failed: true,
  list: [],
  receipt: null,
  lines: { rows: [], total: "0.00" },
  types: [],
  modes: [],
  banks: [],
  analysis: [],
};
const EMPTY = { date: "", type: "", code: "", mode: "", partyBank: "", refNo: "", bank: "", anal: "", remarks: "" };
const NO_LINE = { acct: "", cctr: "", amount: "", remarks: "" };
const LINE_AMOUNT_RE = /^-?\d{0,12}(\.\d{0,2})?$/;
const STATUS_BADGE = { N: "bg-secondary", T: "bg-info", C: "bg-success" };
const formOf = (r) => (r ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k] ?? ""])) : EMPTY);

/*
 * EPP > Accounts > Receipt > Other Receipt (old misc_receipt_other.php): a receipt from a party (not a customer),
 * series RV, whose amount is the total of its lines (Add Details: an account, its cost center, amount, remarks).
 * Save, add the details, then Send For Authorization. Authorizing (and posting) stays in the old EPP; its
 * "other_receipt" task opens this page read-only. The old page has no print.
 */
const EppOtherReceipt = ({ entry, task }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getOtherReceipt response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [parties, setParties] = useState([]);
  const [line, setLine] = useState(null); // Add Details popup: { values, errors, cctrs } | null
  const [busy, setBusy] = useState(""); // "" | load | save | line | delete | send
  const seq = useRef(0);
  const reqs = useRef({});

  const show = (next) => {
    setData(next);
    setForm(formOf(next.receipt));
    setErrors({});
    setParties(next.parties || []);
  };

  useEffect(() => {
    const mine = ++seq.current;
    (taskMode ? getOtherReceiptTask(task.id) : getOtherReceipt())
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the other receipts.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the other receipts." });
        setData(FAILED);
      });
  }, [taskMode, task?.id]);

  const run = async (what, call, fallback, { quiet = false, onError, onDone } = {}) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return false;
      show(next);
      onDone?.();
      if (!quiet) notifySuccess(res.message || "Saved.");
      return true;
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return false;
      const fe = fieldErrors(error);
      if (onError) onError(fe);
      else if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const rcp = data?.receipt || null;
  const lines = data?.lines?.rows || [];
  const editable = !taskMode && Boolean(data?.canEdit) && !data?.failed;

  const open = (id) => {
    if (busy) return;
    run("load", () => getOtherReceipt(id), "Unable to load the other receipt.", { quiet: true }).then(
      (done) => done && id && setView("form"),
    );
  };

  // The latest answer of each lookup wins.
  const latest = (name, call, use) => {
    const mine = (reqs.current[name] || 0) + 1;
    reqs.current[name] = mine;
    call()
      .then((res) => mine === reqs.current[name] && res?.status && use(res.data))
      .catch(() => {});
  };

  const setField = (name, value) => {
    const v = value ?? "";
    const patch = { [name]: v };
    if (name === "type") {
      patch.code = "";
      setParties([]);
      if (v)
        latest(
          "type",
          () => getOtherReceiptParties(v),
          (d) => setParties(d.parties || []),
        );
    }
    setForm((p) => ({ ...p, ...patch }));
    setErrors((p) => ({ ...p, ...Object.fromEntries(Object.keys(patch).map((k) => [k, ""])) }));
  };

  const handleSave = () => {
    if (busy || !editable) return;
    const next = {};
    [
      ["date", "Please enter the receipt date."],
      ["type", "Please select the sundry type."],
      ["code", "Please select the sundry name."],
      ["mode", "Please select the receipt mode."],
      ["bank", "Please select the bank / cash."],
      ["anal", "Please select the A/c analysis."],
      ["remarks", "Please enter the remarks."],
    ].forEach(([k, m]) => {
      if (!form[k]) next[k] = m;
    });
    setErrors(next);
    if (Object.keys(next).length) return;
    run("save", () => otherReceiptAction("save", rcp?.id || "", form), "Unable to save the other receipt.");
  };

  // Add Details popup.
  const setLineField = (name, value) => {
    const v = value ?? "";
    if (name === "amount" && !LINE_AMOUNT_RE.test(v)) return;
    setLine((p) => ({
      ...p,
      values: { ...p.values, [name]: v, ...(name === "acct" ? { cctr: "" } : {}) },
      errors: {},
    }));
    if (name === "acct") {
      setLine((p) => ({ ...p, cctrs: [] }));
      if (v)
        latest(
          "cctrs",
          () => getOtherReceiptCctrs(v),
          (cctrs) =>
            setLine(
              (p) =>
                p && {
                  ...p,
                  cctrs: cctrs || [],
                  values: { ...p.values, cctr: cctrs?.length === 1 ? cctrs[0].value : p.values.cctr },
                },
            ),
        );
    }
  };
  const saveLine = () => {
    if (busy) return;
    const v = line.values;
    const next = {};
    if (!v.acct) next.acct = "Please select the account.";
    if (!v.cctr) next.cctr = "Please select the cost center.";
    if (!Number(v.amount)) next.amount = "Please enter the amount.";
    if (!v.remarks.trim()) next.remarks = "Please enter the remarks.";
    if (Object.keys(next).length) return setLine((p) => ({ ...p, errors: next }));
    run("line", () => otherReceiptAction("line", rcp.id, v), "Unable to add the detail.", {
      onError: (fe) => setLine((p) => p && { ...p, errors: fe }),
      onDone: () => setLine(null),
    });
  };
  const deleteLine = async (row) => {
    if (busy) return;
    if (!(await confirmAction("Delete this detail?", `${row.acct}: ${money(row.amount)}`))) return;
    run("delete", () => otherReceiptAction("deleteLine", rcp.id, { lineId: row.id }), "Unable to delete the detail.");
  };

  const send = async () => {
    if (busy || !rcp) return;
    if (!(await confirmAction("Send for authorization?", `Receipt ${rcp.id} can't be changed after this.`))) return;
    run("send", () => otherReceiptAction("send", rcp.id), "Unable to send the other receipt.");
  };

  if (!data) return <SDLPageLoader />;

  const ro = { disabled: true };
  const q = "col-lg-3 col-md-6";
  const sizes = data.sizes || {};
  const bank = data.banks.find((b) => b.value === form.bank);
  const sameBank = rcp && form.bank === rcp.bank;
  const values = {
    ...form,
    acctBal: bank?.acctText || (sameBank ? rcp.acctBal : ""),
    cctrBal: bank?.cctrText || (sameBank ? rcp.cctrBal : ""),
    curr: rcp?.curr || data.context?.curr || "",
    amount: money(data.lines?.total ?? 0),
  };
  const fields = [
    ["date", "Receipt Date", "date", null, true, q],
    ["type", "Sundry Type", "select", data.types, true, q],
    [
      "code",
      "Sundry Name",
      "select",
      parties,
      true,
      "col-lg-6 col-md-12",
      { placeholder: form.type ? `Please Select (${parties.length})` : "Select the sundry type first" },
    ],
    ["mode", "Receipt Mode", "select", data.modes, true, q],
    ["partyBank", "Sundry Bank", "text", null, false, q],
    ["refNo", "Reference No", "text", null, false, q],
    ["bank", "Bank / Cash", "select", data.banks, true, q],
    ["acctBal", "A/c", "formula", null, false, q, ro],
    ["cctrBal", "Cost Center", "formula", null, false, q, ro],
    ["curr", "Currency Code", "formula", null, false, q, ro],
    ["amount", "Amount", "formula", null, false, q, ro],
    ["anal", "A/c Analysis", "select", data.analysis, true, q],
    ["remarks", "Remarks", "text", null, true, "col-lg-6 col-md-12"],
  ];
  const lineColumns = [
    { field: "acct", header: "A/c Description" },
    { field: "cctr", header: "Cost Center", style: { width: "24%" } },
    {
      field: "amount",
      header: "Amount",
      style: { width: "13%" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.amount),
    },
    { field: "remarks", header: "Remarks", style: { width: "26%" } },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "70px" },
            className: "text-center",
            body: (r) => <DeleteButton onClick={() => deleteLine(r)} disabled={r.busy} />,
          },
        ]
      : []),
  ];
  const recordColumns = [
    { field: "id", header: "Receipt No", style: { width: "13%" } },
    { field: "party", header: "Sundry Name" },
    { field: "type", header: "Sundry Type", style: { width: "12%" } },
    { field: "date", header: "Date", style: { width: "11%" } },
    {
      field: "amount",
      header: "Amount",
      style: { width: "11%" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.amount),
    },
    { field: "statusText", header: "Status", style: { width: "14%" } },
  ];

  const pageTitle = taskMode ? task.name || TITLE : entry?.screen?.name || TITLE;
  const meta = rcp ? (
    <>
      <span>Receipt {rcp.id}</span>
      <Badge text={rcp.statusText} className={`ms-2 ${STATUS_BADGE[rcp.status] || "bg-secondary"}`} />
    </>
  ) : null;
  const note = taskMode
    ? "Other receipts are authorized in the old EPP. Please authorize this one there."
    : rcp && rcp.status === "T"
      ? "Sent for authorization (done in the old EPP)."
      : null;

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle} meta={meta} note={note}>
        {!taskMode && (
          <div className="epp-mst-actions epp-ct-actions">
            <EppChangeLogButton
              screen="misc_receipt_other"
              code={rcp?.id || ""}
              title={rcp?.id || ""}
              disabled={data.failed}
            />
            <div className="epp-ct-picker">
              <SDLReactSelect
                value={rcp?.id || ""}
                options={list.map((r) => ({ value: r.id, label: `${r.id} - ${r.party}` }))}
                onChange={(id) => open(id || "")}
                placeholder={`Other Receipts (${list.length})`}
                isDisabled={Boolean(busy) || data.failed}
                maxShown={200}
              />
            </div>
            <EppViewToggle
              view={view}
              onToggle={() => {
                if (busy) return;
                if (rcp) open("");
                setView(view === "table" ? "form" : "table");
              }}
              disabled={Boolean(busy) || data.failed}
            />
          </div>
        )}
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {view === "table" ? (
            <EppRecordsTable
              rows={list.map((r) => ({ ...r, code: r.id }))}
              columns={recordColumns}
              openCode={rcp?.id ?? null}
              disabled={Boolean(busy)}
              changedWidth="150px"
              onOpen={(id) => open(id)}
              monthBy="date"
              noun="receipt(s)"
            />
          ) : data.failed ? (
            <div className="text-center text-muted py-5">Unable to load the other receipts. Please try again.</div>
          ) : (
            <>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSave();
                }}
              >
                <VendorGrid
                  fields={fields}
                  values={values}
                  setField={setField}
                  errors={errors}
                  disabled={Boolean(busy) || !editable}
                  sizes={{ remarks: sizes.remarks, refNo: sizes.refNo, partyBank: sizes.partyBank }}
                  idPrefix="epp-orc"
                />
                {editable && !rcp && (
                  <p className="text-muted small mt-3 mb-0 text-center">
                    Save the receipt first, then add its details. The amount is their total.
                  </p>
                )}
                <div className="epp-vnd-form-actions">
                  {editable && (
                    <SaveButton
                      type="submit"
                      onClick={undefined}
                      isSubmitting={busy === "save"}
                      disabled={Boolean(busy)}
                    />
                  )}
                  {data.canSend && !taskMode && (
                    <button type="button" className="btn btn-success" onClick={send} disabled={Boolean(busy)}>
                      <i className="ti ti-send me-1" />
                      {busy === "send" ? "Sending..." : "Send For Authorization"}
                    </button>
                  )}
                  {!taskMode && (rcp || editable) && <CancelButton onClick={() => open("")} disabled={Boolean(busy)} />}
                </div>
              </form>
              {rcp && (
                <>
                  <div className="epp-rcp-bar">
                    <h6 className="epp-rcp-head">Details ({lines.length})</h6>
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setLine({ values: NO_LINE, errors: {}, cctrs: [] })}
                        disabled={Boolean(busy)}
                      >
                        <i className="ti ti-plus me-1" />
                        Add Details
                      </button>
                    )}
                  </div>
                  <SDLDataTable
                    data={lines.map((r) => ({ ...r, busy: Boolean(busy) }))}
                    columns={lineColumns}
                    dataKey="id"
                    tableStyle={{ width: "100%", tableLayout: "fixed" }}
                    emptyMessage="No details yet. Add the accounts this receipt is for."
                  />
                  {lines.length > 0 && (
                    <div className="epp-rcp-totals">
                      <span>
                        Total <b>{money(data.lines.total)}</b>
                      </span>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {line && (
        <EppModal
          title="Add Details"
          subtitle={`Receipt ${rcp.id}`}
          size="lg"
          busy={busy === "line"}
          onClose={() => busy !== "line" && setLine(null)}
          onSubmit={saveLine}
          footer={
            <>
              <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "line"} disabled={Boolean(busy)} />
              <CancelButton onClick={() => setLine(null)} disabled={busy === "line"} />
            </>
          }
        >
          <VendorGrid
            fields={[
              ["acct", "A/c", "select", data.lineAccounts || [], true, "col-md-6"],
              ["cctr", "Cost Center", "select", line.cctrs, true, "col-md-6"],
              ["amount", "Amount", "formula", null, true, "col-md-6"],
              ["remarks", "Remarks", "text", null, true, "col-md-6"],
            ]}
            values={line.values}
            setField={setLineField}
            errors={line.errors}
            disabled={busy === "line"}
            sizes={{ remarks: sizes.lineRemarks }}
            idPrefix="epp-orc-line"
          />
        </EppModal>
      )}
    </>
  );
};

export default EppOtherReceipt;
