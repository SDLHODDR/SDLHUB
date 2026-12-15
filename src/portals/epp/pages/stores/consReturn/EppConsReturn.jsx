import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getConsReturn, getConsReturnLots, saveConsReturn } from "../../../services/eppConsReturnService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import { ADI_STATUS_BADGE, amt2, qty3 } from "../adjIssue/adjIssueUtils";
import CrtListView from "./CrtListView";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = { tranId: "", itemCode: "", tranDate: "", remarks: "" };
const TITLE = "Consumption Return";

const headerOf = (ret, newDate = "") =>
  ret
    ? { tranId: ret.tranId, itemCode: ret.itemCode, tranDate: ret.tranDate, remarks: ret.remarks }
    : { ...EMPTY, tranDate: newDate };

/** The quantities of the return's own lots: key -> quantity. */
const pickedOf = (lines) => Object.fromEntries(lines.filter((l) => l.quantity).map((l) => [l.key, qty3(l.quantity)]));

const num = (header, body, width = "115px", extra = {}) => ({
  header,
  body,
  style: { width },
  className: "text-end",
  alignHeader: "right",
  ...extra,
});

/*
 * EPP > Stores > Transaction > Consumption Return (menu edit_cons_order_return.php). Opens on an empty form: pick the item,
 * Date (today) and Remarks; its lots issued for consumption are listed by order, lot and bin. Tick the lots of one order
 * and enter
 * the quantity returned (at most the issued quantity less other returns). Save gives the number; Send For
 * Authorization saves and raises the "co_isret_conf" task; authorizing posts the accounts and puts the stock back,
 * rejecting sets it back to New. The picker at the top right opens an earlier return of the year; the toggle beside it
 * swaps the form for a month's returns. Cancel goes back to an empty form.
 * Opened from the task (`task`): that return, read-only, with Authorize / Reject.
 */
const EppConsReturn = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getConsReturn response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [picked, setPicked] = useState({}); // ticked lots: key -> quantity text
  const [errors, setErrors] = useState({}); // field or lot key -> message
  const [loading, setLoading] = useState(false);
  const [loadingLots, setLoadingLots] = useState(false);
  const [saving, setSaving] = useState(""); // "" | save | send
  const [search, setSearch] = useState("");
  const [tickedOnly, setTickedOnly] = useState(false);
  const [view, setView] = useState("form"); // form | list (a month's returns in place of the form)
  const seq = useRef(0);

  const failedData = { failed: true, items: [], returns: [], ret: null, lines: [], sizes: {} };

  const show = (res, newDate = "") => {
    setForm(headerOf(res.ret, newDate));
    setPicked(pickedOf(res.lines || []));
    setErrors({});
    setSearch("");
    setTickedOnly(false);
    setLoadingLots(false);
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getConsReturn(id, taskMode), "Unable to load the consumption return.");
      if (mine !== seq.current) return;
      setData(res);
      show(res, res.newDate);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the consumption return." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getConsReturn(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the consumption return.");
        setData(loaded);
        show(loaded, loaded.newDate);
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the consumption return." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const ret = data?.ret || null;
  const lines = data?.lines || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!ret || ret.status === "N"));
  const remarksMax = data?.sizes?.remarks || 60;
  const busy = Boolean(saving);

  /* ---------- form ---------- */
  const chooseItem = async (item) => {
    const mine = ++seq.current;
    setData((p) => ({ ...p, lines: [] }));
    setPicked({});
    setErrors({});
    setSearch("");
    setTickedOnly(false);
    setLoadingLots(Boolean(item));
    if (!item) return;
    try {
      const res = ok(await getConsReturnLots(item), "Unable to load the item's issued lots.");
      if (mine !== seq.current) return;
      setData((p) => ({ ...p, lines: res.lines }));
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the item's issued lots." });
      setForm((p) => ({ ...p, itemCode: "" }));
    } finally {
      if (mine === seq.current) setLoadingLots(false);
    }
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
    if (name === "itemCode" && value !== form.itemCode) chooseItem(value);
  };

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, ret: null, lines: [] }));
    show({ ret: null, lines: [] }, data?.newDate);
  };

  /* ---------- lots ---------- */
  const toggle = (line, on) => {
    setPicked((p) => {
      const next = { ...p };
      if (on) next[line.key] = "";
      else delete next[line.key];
      return next;
    });
    setErrors((p) => ({ ...p, [line.key]: "", lots: "" }));
  };

  const setQty = (line, value) => {
    setPicked((p) => ({ ...p, [line.key]: value }));
    setErrors((p) => ({ ...p, [line.key]: "", lots: "" }));
  };

  /* ---------- save, send ---------- */
  const check = () => {
    const next = {};
    if (!form.itemCode) next.itemCode = "Please select the item.";
    if (!form.tranDate) next.tranDate = "Please enter the date.";
    else if (data.minDate && form.tranDate < data.minDate) next.tranDate = "The date must be in the chosen year.";
    else if (data.maxDate && form.tranDate > data.maxDate)
      next.tranDate = "The date can't be in the future or after the chosen year.";
    const remarks = form.remarks.trim();
    if (!remarks) next.remarks = "Please enter the remarks.";
    else if (remarks.length > remarksMax) next.remarks = `Remarks can be at most ${remarksMax} characters.`;
    const ticked = lines.filter((l) => l.key in picked);
    if (form.itemCode && !ticked.length) next.lots = "Please tick the lots to return.";
    ticked.forEach((l) => {
      const e = qtyError(picked[l.key]);
      if (e) next[l.key] = e;
      else if (Number(picked[l.key]) > Number(l.maxReturn)) next[l.key] = `At most ${l.maxReturn} can be returned.`;
      else if (form.tranDate && form.tranDate < l.issuedOn)
        next[l.key] = `Issued on ${formatDashDate(l.issuedOn)}, after the return's date.`;
    });
    return next;
  };

  // The lots with errors may be on another page or filtered out: show the ticked ones.
  const showErrors = (next) => {
    setErrors(next);
    if (lines.some((l) => next[l.key])) {
      setSearch("");
      setTickedOnly(true);
    }
  };

  const save = async (send = false) => {
    if (busy || loadingLots) return;
    const next = check();
    showErrors(next);
    if (Object.keys(next).length) return;
    if (send) {
      const yes = await confirmAction(
        "Send for authorization?",
        `${TITLE} ${ret.tranId}: ${Object.keys(picked).length} lot(s). The stock is put back when it is authorized.`,
      );
      if (!yes) return;
    }
    setSaving(send ? "send" : "save");
    try {
      const res = await saveConsReturn({
        ...form,
        remarks: form.remarks.trim(),
        lots: lines.filter((l) => l.key in picked).map((l) => ({ key: l.key, quantity: String(picked[l.key]).trim() })),
        ...(send ? { send: true } : {}),
      });
      const saved = ok(res, "Unable to save the consumption return.");
      notifySuccess(res.message);
      const isNew = !form.tranId;
      setData((p) => ({ ...p, ...saved }));
      show(saved);
      // A new number goes into the picker.
      if (isNew) load(saved.ret.tranId);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) showErrors(fe);
      else handleError(error, { context: `Save ${TITLE}`, fallback: "Unable to save the consumption return." });
    } finally {
      setSaving("");
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || TITLE}` : entry?.screen.name || TITLE;
  if (data === null) return <SDLPageLoader />;

  /* ---------- the lots table (each row carries its own state) ---------- */
  // A return is for one consumption order: once a lot is ticked, only that order's lots can be.
  const order = lines.find((l) => l.key in picked)?.consOrder || "";
  const query = search.trim().toLowerCase();
  const rows = lines
    .map((l) => ({
      ...l,
      on: l.key in picked,
      qty: picked[l.key] ?? "",
      err: errors[l.key] || "",
      blocked:
        Number(l.maxReturn) <= 0
          ? "Nothing left to return"
          : order && l.consOrder !== order
            ? `A return is for one order (now ${order})`
            : "",
      busy,
    }))
    .filter((r) => !tickedOnly || r.on)
    .filter((r) => !query || [r.consOrder, r.lot, r.bin].some((v) => String(v).toLowerCase().includes(query)))
    // The return's saved lots first.
    .sort((a, b) => Number(Boolean(b.quantity)) - Number(Boolean(a.quantity)));

  const quantityOf = (l) => Number(editable ? picked[l.key] : l.quantity) || 0;
  const totalQty = lines.reduce((s, l) => s + quantityOf(l), 0);
  const totalAmt = lines.reduce((s, l) => s + quantityOf(l) * (Number(l.rate) || 0), 0);
  const tickedCount = Object.keys(picked).length;

  const columns = [
    ...(editable
      ? [
          {
            key: "tick",
            header: "",
            style: { width: "44px" },
            className: "text-center",
            body: (r) => (
              <input
                type="checkbox"
                className="form-check-input"
                aria-label={`Return lot ${r.lot} of ${r.consOrder}`}
                title={(!r.on && r.blocked) || undefined}
                checked={r.on}
                disabled={r.busy || Boolean(!r.on && r.blocked)}
                onChange={(e) => toggle(r, e.target.checked)}
              />
            ),
          },
        ]
      : []),
    { field: "consOrder", header: "Order No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
    {
      field: "orderDate",
      header: "Order Date",
      sortable: true,
      body: (r) => formatDashDate(r.orderDate),
      style: { width: "120px" },
      className: "text-nowrap",
    },
    { field: "lot", header: "Lot No", sortable: true, style: { width: "130px" } },
    { field: "bin", header: "Bin No", style: { width: "90px" } },
    num("Rate", (r) => amt2(r.rate), "95px"),
    num("Issued Qty", (r) => qty3(r.issued)),
    num("Old Return", (r) => qty3(r.oldReturn)),
    num(
      "Return Qty",
      (r) =>
        editable ? (
          <>
            <input
              type="text"
              inputMode="decimal"
              className={`form-control text-end${r.err ? " is-invalid" : ""}`}
              aria-label={`Return quantity of lot ${r.lot}`}
              placeholder={r.on ? `Max ${r.maxReturn}` : ""}
              value={r.qty}
              disabled={r.busy || !r.on}
              onChange={(e) => setQty(r, e.target.value)}
            />
            {r.err && <div className="invalid-feedback d-block text-start">{r.err}</div>}
          </>
        ) : (
          <b>{qty3(r.quantity)}</b>
        ),
      "170px",
    ),
  ];

  const itemOptions =
    ret && !(data.items || []).some((o) => o.value === ret.itemCode)
      ? [{ value: ret.itemCode, label: ret.itemName }, ...(data.items || [])]
      : data.items || [];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || TITLE }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Stores" },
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
            <h5 className="epp-mst-title">{taskMode ? "Return Details" : TITLE}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={ret?.tranId || ""}
                    options={data.returns || []}
                    onChange={(next) => next && next !== ret?.tranId && load(next)}
                    placeholder={`Returns (${(data.returns || []).length})`}
                    isClearable={false}
                    isDisabled={data.failed || loading || busy}
                  />
                </div>
                <EppViewToggle
                  view={view === "list" ? "table" : "form"}
                  onToggle={() => setView((v) => (v === "list" ? "form" : "list"))}
                  disabled={data.failed || loading || busy}
                />
              </div>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" && !taskMode ? (
            <CrtListView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : (
            <>
              {ret && (
                <div className="epp-enq-info">
                  <span>
                    Return No <b>{ret.tranId}</b>
                  </span>
                  {ret.consOrder && (
                    <span>
                      Order No <b>{ret.consOrder}</b>
                    </span>
                  )}
                  {ret.madeBy && (
                    <span>
                      Made By <b>{ret.madeBy}</b>
                    </span>
                  )}
                  <Badge text={ret.statusText} className={ADI_STATUS_BADGE[ret.status] || "bg-secondary"} />
                </div>
              )}

              <form
                className="epp-vnd-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (editable) save();
                }}
              >
                <VendorGrid
                  fields={[
                    [
                      "itemCode",
                      "Item Description",
                      "select",
                      itemOptions,
                      true,
                      "col-lg-5 col-md-8",
                      { disabled: Boolean(ret) },
                    ],
                    ["tranDate", "Date", "date", null, true, "col-lg-2 col-md-4"],
                    ["remarks", "Remarks", "text", null, true, "col-lg-5 col-md-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={!editable || busy}
                  sizes={{ remarks: remarksMax }}
                  idPrefix="epp-crt"
                />

                {form.itemCode && (
                  <>
                    <div className="epp-enq-section">
                      <h6>
                        <i className="ti ti-list-details" /> Item Details
                        <span className="epp-mst-count">{lines.length}</span>
                      </h6>
                      {editable && lines.length > 0 && (
                        <div className="d-flex align-items-center gap-3">
                          <div className="form-check mb-0">
                            <input
                              id="epp-crt-ticked"
                              type="checkbox"
                              className="form-check-input"
                              checked={tickedOnly}
                              onChange={(e) => setTickedOnly(e.target.checked)}
                            />
                            <label className="form-check-label" htmlFor="epp-crt-ticked">
                              Ticked only ({tickedCount})
                            </label>
                          </div>
                          <SDLSearch
                            value={search}
                            onChange={setSearch}
                            placeholder="Search order, lot, bin..."
                            className="mb-0"
                          />
                        </div>
                      )}
                    </div>
                    {editable && lines.length > 0 && (
                      <div className="form-text mb-2">
                        A return is for one consumption order: tick the lots of the same Order No.
                      </div>
                    )}
                    {errors.lots && <div className="text-danger small mb-2">{errors.lots}</div>}
                    {loadingLots ? (
                      <SDLPageLoader />
                    ) : (
                      <SDLDataTable
                        data={rows}
                        columns={columns}
                        dataKey="key"
                        tableStyle={{ minWidth: "1000px" }}
                        emptyMessage={
                          lines.length ? "No lots match." : "No issued lots of this item for the chosen company."
                        }
                      />
                    )}
                    {totalQty > 0 && (
                      <div className="text-end small text-muted mt-2">
                        Return Quantity <b>{qty3(totalQty)}</b> · Value <b>{amt2(totalAmt)}</b>
                      </div>
                    )}
                  </>
                )}

                {(editable || (ret && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton
                        onClick={() => save()}
                        isSubmitting={saving === "save"}
                        disabled={busy || loadingLots}
                      >
                        {ret ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {editable && ret && (
                      <button type="button" className="btn btn-warning" disabled={busy} onClick={() => save(true)}>
                        <i className="ti ti-send me-1" />
                        Send For Authorization
                      </button>
                    )}
                    {/* Cancel: back to an empty form for a new return (as the old page). */}
                    <CancelButton onClick={startNew} disabled={busy} />
                  </div>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppConsReturn;
