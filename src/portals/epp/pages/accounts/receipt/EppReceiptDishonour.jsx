import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { getRcpDishnr, getRcpDishnrTask, rcpDishnrAction } from "../../../services/eppRcpDishnrService";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import { RcpLinesTable } from "./RcpBillTable";
import { money } from "./receiptUtils";
import "./receipt.css";

const TITLE = "Receipt Dishonour";
const NO_LINES = { rows: [], dr: "0.00", cr: "0.00", advance: "" };
const FAILED = { failed: true, list: [], dishonour: null, lines: NO_LINES, receipts: [] };
const EMPTY = { date: "", receiptNo: "", remarks: "" };
const STATUS_BADGE = { N: "bg-secondary", T: "bg-info", Y: "bg-success" };
const formOf = (r) => (r ? { date: r.date, receiptNo: r.receiptNo, remarks: r.remarks } : EMPTY);

/*
 * EPP > Accounts > Receipt > Receipt Dishonour (old receipt_dishnr.php): a bounced receipt. Pick an authorized
 * receipt (customer, misc or other receipt of the site, not on another dishonour); its mode, amount and bank are
 * copied. Save, check the bills it reverses, then Send For Authorization. Authorizing (the reversal posting) stays in
 * the old EPP; its "recp_dishnr" task opens this page read-only. The old page has no print.
 */
const EppReceiptDishonour = ({ entry, task }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getRcpDishnr response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | load | save | send
  const seq = useRef(0);

  const show = (next) => {
    setData(next);
    setForm(formOf(next.dishonour));
    setErrors({});
  };

  useEffect(() => {
    const mine = ++seq.current;
    (taskMode ? getRcpDishnrTask(task.id) : getRcpDishnr())
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the receipt dishonours.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the receipt dishonours." });
        setData(FAILED);
      });
  }, [taskMode, task?.id]);

  const run = async (what, call, fallback, { quiet = false } = {}) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return false;
      show(next);
      if (!quiet) notifySuccess(res.message || "Saved.");
      return true;
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return false;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const rdh = data?.dishonour || null;
  const lines = data?.lines || NO_LINES;
  const editable = !taskMode && Boolean(data?.canEdit) && !data?.failed;

  const open = (id) => {
    if (busy) return;
    run("load", () => getRcpDishnr(id), "Unable to load the receipt dishonour.", { quiet: true }).then(
      (done) => done && id && setView("form"),
    );
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value ?? "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const handleSave = () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.date) next.date = "Please enter the dishonour date.";
    if (!form.receiptNo) next.receiptNo = "Please select the receipt.";
    if (!form.remarks.trim()) next.remarks = "Please enter the remark.";
    setErrors(next);
    if (Object.keys(next).length) return;
    run("save", () => rcpDishnrAction("save", rdh?.id || "", form), "Unable to save the receipt dishonour.");
  };

  const send = async () => {
    if (busy || !rdh) return;
    if (!(await confirmAction("Send for authorization?", `Dishonour ${rdh.id} can't be changed after this.`))) return;
    run("send", () => rcpDishnrAction("send", rdh.id), "Unable to send the receipt dishonour.");
  };

  if (!data) return <SDLPageLoader />;

  const ro = { disabled: true };
  const q = "col-lg-3 col-md-6";
  const receipts = editable
    ? data.receipts || []
    : rdh
      ? [{ value: rdh.receiptNo, label: `${rdh.receiptNo} - ${rdh.party}` }]
      : [];
  const picked = receipts.find((r) => r.value === form.receiptNo);
  const same = rdh && form.receiptNo === rdh.receiptNo;
  const values = {
    ...form,
    modeText: picked?.modeText ?? (same ? rdh.modeText : ""),
    amount: picked?.amount != null ? money(picked.amount) : same ? money(rdh.amount) : "",
    bankText: picked?.bankText ?? (same ? rdh.bankText : ""),
  };
  const fields = [
    ["date", "Date", "date", null, true, q],
    [
      "receiptNo",
      "Receipt No",
      "select",
      receipts,
      true,
      "col-lg-6 col-md-12",
      { placeholder: `Please Select (${receipts.length})` },
    ],
    ["modeText", "Receipt Mode", "formula", null, false, q, ro],
    ["amount", "Amount", "formula", null, false, q, ro],
    ["bankText", "Bank", "formula", null, false, q, ro],
    ["remarks", "Remark", "text", null, true, "col-lg-6 col-md-12"],
  ];
  const recordColumns = [
    { field: "id", header: "Dishonour No", style: { width: "13%" } },
    { field: "receiptNo", header: "Receipt No", style: { width: "13%" } },
    { field: "party", header: "Party" },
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
  const meta = rdh ? (
    <>
      <span>Dishonour {rdh.id}</span>
      <Badge text={rdh.statusText} className={`ms-2 ${STATUS_BADGE[rdh.status] || "bg-secondary"}`} />
    </>
  ) : null;
  const note = taskMode
    ? "Receipt dishonours are authorized in the old EPP. Please authorize this one there."
    : rdh && rdh.status === "T"
      ? "Sent for authorization (done in the old EPP)."
      : null;

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle} meta={meta} note={note}>
        {!taskMode && (
          <div className="epp-mst-actions epp-ct-actions">
            <EppChangeLogButton
              screen="receipt_dishnr"
              code={rdh?.id || ""}
              title={rdh?.id || ""}
              disabled={data.failed}
            />
            <div className="epp-ct-picker">
              <SDLReactSelect
                value={rdh?.id || ""}
                options={list.map((r) => ({ value: r.id, label: `${r.id} - ${r.receiptNo} - ${r.party}` }))}
                onChange={(id) => open(id || "")}
                placeholder={`Dishonours (${list.length})`}
                isDisabled={Boolean(busy) || data.failed}
                maxShown={200}
              />
            </div>
            <EppViewToggle
              view={view}
              onToggle={() => {
                if (busy) return;
                if (rdh) open("");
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
              openCode={rdh?.id ?? null}
              disabled={Boolean(busy)}
              changedWidth="150px"
              onOpen={(id) => open(id)}
              monthBy="date"
              noun="dishonour(s)"
            />
          ) : data.failed ? (
            <div className="text-center text-muted py-5">Unable to load the receipt dishonours. Please try again.</div>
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
                  sizes={{ remarks: data.sizes?.remarks }}
                  idPrefix="epp-rdh"
                />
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
                  {!taskMode && (rdh || editable) && <CancelButton onClick={() => open("")} disabled={Boolean(busy)} />}
                </div>
              </form>
              {rdh && (
                <>
                  <h6 className="epp-rcp-head">Details ({lines.rows.length})</h6>
                  <RcpLinesTable lines={lines} emptyMessage="This receipt has no bills to reverse." />
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppReceiptDishonour;
