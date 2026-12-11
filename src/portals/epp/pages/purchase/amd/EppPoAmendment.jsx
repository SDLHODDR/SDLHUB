import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { getPoAmendment, poAmdAction, savePoAmendment } from "../../../services/eppPoAmendmentService";
import { money, qtyText } from "../po/poUtils";
import AmdLineModal from "./AmdLineModal";
import AmdListView from "./AmdListView";
import { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { AMD_STATUS_BADGE, changed } from "./amdUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../eppPurchase.css";

const emptyHeader = (setup) => ({
  amdNo: "",
  amdDate:
    setup?.today && setup.year?.fr && setup.today >= setup.year.fr && setup.today <= setup.year.to
      ? setup.today
      : setup?.year?.to || "",
  poNo: "",
  remarks: "",
});

const headerOf = (a, setup) =>
  a ? { amdNo: a.amdNo, amdDate: a.amdDate, poNo: a.poNo, remarks: a.remarks || "" } : emptyHeader(setup);

/* New value, with the order's value struck out before it when the amendment changes it. */
const OldNew = ({ oldValue, value, show = (v) => v }) =>
  changed(oldValue, value) ? (
    <span className="epp-pam-change">
      <s className="text-muted">{show(oldValue)}</s>
      <b>{show(value) || "-"}</b>
    </span>
  ) : (
    show(value)
  );

/*
 * EPP > Purchase > Transaction > PO Amendment (old purchase_amd.php). Opens on an empty header: Date,
 * Purchase Order (an authorized, open order of the site) and Remarks; saving gives the amendment number. Then
 * Item Details: Add Items picks a line of the order and sets its new quantity / rate / tax environment (the
 * tax worked out again). Send For Authorization raises the "po_amnd" task; authorizing writes the changes
 * onto the order. The picker at the top right opens an amendment of the year; the list button swaps the form
 * for a month's amendments (and back). Cancel goes back to an empty form (no Add New). Opened from the task
 * (`task`): read-only, with Authorize / Reject.
 */
const EppPoAmendment = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getPoAmendment response | { failed }
  const [form, setForm] = useState(emptyHeader(null));
  const [formErrors, setFormErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { line: null (add) | line (edit) }
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  const failedData = {
    failed: true,
    orders: [],
    amendments: [],
    taxEnvs: [],
    sizes: {},
    amendment: null,
    lines: [],
    orderLines: [],
  };

  const show = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.amendment, data));
    setFormErrors({});
  };

  const load = async (amd = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getPoAmendment(amd, taskMode), "Unable to load the amendment.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.amendment, res));
      setFormErrors({});
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "PO Amendment", fallback: "Unable to load the amendment." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getPoAmendment(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the amendment.");
        setData(loaded);
        setForm(headerOf(loaded.amendment, loaded));
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "PO Amendment", fallback: "Unable to load the amendment." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const amd = data?.amendment || null;
  const lines = data?.lines || [];
  const hasLines = lines.length > 0;
  const editable = Boolean(
    data && data.canEdit && !data.failed && !taskMode && (!amd || (amd.status === "N" && amd.poOpen)),
  );

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.amdDate) next.amdDate = "Please enter the amendment date.";
    else if (data.year?.fr && (form.amdDate < data.year.fr || form.amdDate > data.year.to))
      next.amdDate = `The date must be between ${formatDashDate(data.year.fr)} and ${formatDashDate(data.year.to)}.`;
    else if (amd?.ordDate && form.amdDate < amd.ordDate)
      next.amdDate = `The date can't be before the order date (${formatDashDate(amd.ordDate)}).`;
    if (!form.poNo) next.poNo = "Please select the purchase order.";
    const remMax = data.sizes?.remarks || 500;
    if (!form.remarks.trim()) next.remarks = "Please enter the remarks.";
    else if (form.remarks.trim().length > remMax) next.remarks = `Remarks can be at most ${remMax} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await savePoAmendment({ ...form, remarks: form.remarks.trim() });
      const saved = ok(res, "Unable to save the amendment.");
      notifySuccess(res.message);
      if (!form.amdNo) load(saved.amendment.amdNo);
      else show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save PO amendment", fallback: "Unable to save the amendment." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((d) => ({ ...d, amendment: null, lines: [], orderLines: [] }));
    setForm(emptyHeader(data));
    setFormErrors({});
  };

  const run = async (title, text, action, extra = {}) => {
    const yes = await confirmAction(title, text);
    if (!yes) return;
    setBusy(true);
    try {
      const res = await poAmdAction(action, amd.amdNo, extra);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      // Sending changes the pickers' state; reload so they match.
      if (action === "send") load(amd.amdNo);
      else show(next);
    } catch (error) {
      handleError(error, { context: "PO Amendment", fallback: "Unable to save." });
      if (error?.data?.data?.amendment) show(error.data.data);
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "PO Amendment"}` : entry?.screen.name || "PO Amendment";
  if (data === null) return <SDLPageLoader />;

  const lineColumns = [
    { header: "#", body: (l, o) => o.rowIndex + 1, style: { width: "50px" }, className: "text-center" },
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { field: "unit", header: "Unit", style: { width: "70px" }, className: "text-center" },
    {
      header: "Quantity",
      body: (l) => <OldNew oldValue={l.oldQty} value={l.quantity} show={qtyText} />,
      style: { width: "130px" },
      className: "text-end",
    },
    {
      header: "Rate",
      body: (l) => <OldNew oldValue={l.oldRate} value={l.rate} />,
      style: { width: "130px" },
      className: "text-end",
    },
    { header: "Amount", body: (l) => money(l.amount), style: { width: "120px" }, className: "text-end" },
    { header: "Tax Amount", body: (l) => money(l.taxAmt), style: { width: "110px" }, className: "text-end" },
    { header: "Net Amount", body: (l) => money(l.total), style: { width: "120px" }, className: "text-end fw-semibold" },
    {
      header: "Tax Env",
      body: (l) => <OldNew oldValue={l.oldEnv} value={l.taxEnv} />,
      style: { width: "120px" },
      className: "text-center",
    },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "100px" },
            className: "text-center",
            body: (l) => (
              <div className="d-flex gap-1 justify-content-center">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  title="Edit"
                  disabled={busy}
                  onClick={() => setPopup({ line: l })}
                >
                  <i className="ti ti-pencil" />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  title="Delete"
                  disabled={busy}
                  onClick={() => run("Delete item?", `${l.itemCode} - ${l.descr}`, "deleteLine", { id: l.id })}
                >
                  <i className="ti ti-trash" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "PO Amendment" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Purchase" },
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
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{taskMode ? "PO Amendment Details" : "PO Amendment"}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={amd?.amdNo || ""}
                    options={data.amendments || []}
                    onChange={(next) => next && next !== amd?.amdNo && load(next)}
                    placeholder={`Amendments (${(data.amendments || []).length})`}
                    isClearable={false}
                    isDisabled={data.failed || loading || saving}
                  />
                </div>
                <EppViewToggle
                  view={view === "list" ? "table" : "form"}
                  onToggle={() => setView((v) => (v === "list" ? "form" : "list"))}
                  disabled={data.failed || loading}
                />
              </div>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" && !taskMode ? (
            <AmdListView onOpen={(no) => load(no)} canEdit={data.canEdit} />
          ) : (
            <>
              {amd && (
                <div className="epp-enq-info">
                  <span>
                    Amendment No <b>{amd.amdNo}</b>
                  </span>
                  <span>
                    Order Date <b>{formatDashDate(amd.ordDate)}</b>
                  </span>
                  <span>
                    Supplier <b>{amd.suppName}</b>
                  </span>
                  <Badge text={amd.statusText} className={AMD_STATUS_BADGE[amd.status] || "bg-secondary"} />
                  {amd.status === "N" && !amd.poOpen && <Badge text="Order not open" className="bg-danger" />}
                </div>
              )}

              <form
                className="epp-vnd-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (editable) saveHeader();
                }}
              >
                <VendorGrid
                  fields={[
                    ["amdDate", "Date", "date", null, true, "col-lg-3 col-md-6"],
                    [
                      "poNo",
                      "Purchase Order",
                      "select",
                      data.orders,
                      true,
                      "col-lg-5 col-md-6",
                      { disabled: hasLines },
                    ],
                    ["remarks", "Remarks", "text", null, true, "col-lg-4 col-md-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={{ remarks: data.sizes?.remarks || 500 }}
                  idPrefix="epp-pam"
                />
                {editable && hasLines && (
                  <div className="form-text">The purchase order can't change once items are added.</div>
                )}
                {(editable || (amd && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {amd ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {/* Cancel: back to an empty form for a new amendment (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {amd && (
                <>
                  <div className="d-flex align-items-center justify-content-between mt-4 mb-2">
                    <h6 className="mb-0">Item Details</h6>
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        disabled={busy}
                        onClick={() => setPopup({ line: null })}
                      >
                        <i className="ti ti-circle-plus me-1" />
                        Add Items
                      </button>
                    )}
                  </div>
                  <SDLDataTable
                    data={lines}
                    columns={lineColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ minWidth: "1150px" }}
                    emptyMessage={editable ? 'No items yet. Click "Add Items".' : "No items."}
                  />
                  {hasLines && (
                    <div className="epp-po-totals">
                      <span>
                        Amount <b>{money(amd.amount)}</b>
                      </span>
                      <span>
                        Tax Amount <b>{money(amd.taxAmt)}</b>
                      </span>
                      <span>
                        Net Amount <b>{money(amd.total)}</b> {amd.currency}
                      </span>
                    </div>
                  )}

                  {editable && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy || !hasLines}
                        title={!hasLines ? "Add items first" : ""}
                        onClick={() =>
                          run(
                            "Send for authorization?",
                            `Amendment ${amd.amdNo} of PO ${amd.poNo}: ${lines.length} item(s).`,
                            "send",
                          )
                        }
                      >
                        <i className="ti ti-send me-1" />
                        Send For Authorization
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* While a record is open, the month's list shows below it (its row highlighted). */}
              {amd && !taskMode && (
                <>
                  <EppRecordsTitle>PO Amendments</EppRecordsTitle>
                  <AmdListView
                    onOpen={(no) => load(no)}
                    openKey={amd.amdNo}
                    openDate={amd.amdDate}
                    reloadKey={JSON.stringify(amd)}
                    canEdit={data.canEdit}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>

      {popup && amd && (
        <AmdLineModal
          amendment={amd}
          line={popup.line}
          lines={lines}
          orderLines={data.orderLines || []}
          taxEnvs={data.taxEnvs || []}
          onClose={() => setPopup(null)}
          onSaved={(next) => {
            setPopup(null);
            show(next);
          }}
        />
      )}
    </>
  );
};

export default EppPoAmendment;
