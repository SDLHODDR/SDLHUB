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
import { getDisInt, getDisIntItems, getDisIntLots, saveDisInt } from "../../../services/eppDisIntService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import { ADI_STATUS_BADGE, amt2, qty3 } from "../adjIssue/adjIssueUtils";
import DinListView from "./DinListView";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = { tranId: "", tranDate: "", itemSer: "", itemCode: "", rcpDate: "", rcpLot: "", rcpQty: "" };
const TITLE = "Dis-Integration";
const LOAD_FAILED = "Unable to load the dis-integration.";
const FAILED_DATA = { failed: true, itemSers: [], recs: [], rec: null, lines: [], sizes: {} };

const headerOf = (rec, newDate = "") =>
  rec
    ? { ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, rec[k] || ""])), rcpQty: qty3(rec.rcpQty) }
    : { ...EMPTY, tranDate: newDate };

/** The quantities of the record's own lots: key -> quantity. */
const pickedOf = (lines) => Object.fromEntries(lines.filter((l) => l.quantity).map((l) => [l.key, qty3(l.quantity)]));

const withOwn = (options, value, label) =>
  value && !options.some((o) => o.value === value) ? [{ value, label }, ...options] : options;

const num = (header, body, width = "120px") => ({
  header,
  body,
  style: { width },
  className: "text-end",
  alignHeader: "right",
});

/*
 * EPP > Stores > Transaction > Dis-Integration (menu edit_dis_integration.php; the old page's code isn't available, see the
 * backend's disIntCommon.php for what is assumed). Lots of one item are broken down and received back as one new lot of
 * the same item. Opens on an empty form: pick the item series and one of its items with approved stock, tick its lots with approved stock and enter the
 * quantities used. The receipt (date, new lot, quantity received) can be entered then or later, but is needed to send;
 * the new lot's rate is the value used over the quantity received. Send For Authorization saves, allocates the lots and
 * raises the "dis_int_rcp" task; authorizing issues them and receives the new lot, rejecting releases them.
 * The picker at the top right opens an earlier one of the year; the toggle beside it swaps the form for a month's list.
 * Opened from the task (`task`): that record, read-only, with Authorize / Reject.
 */
const EppDisInt = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getDisInt response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [items, setItems] = useState({ ser: "", options: [], loading: false });
  const [picked, setPicked] = useState({}); // ticked lots: key -> quantity text
  const [errors, setErrors] = useState({}); // field or lot_<key> -> message
  const [loading, setLoading] = useState(false);
  const [loadingLots, setLoadingLots] = useState(false);
  const [saving, setSaving] = useState(""); // "" | save | send
  const [search, setSearch] = useState("");
  const [tickedOnly, setTickedOnly] = useState(false);
  const [view, setView] = useState("form"); // form | list (a month's records in place of the form)
  const seq = useRef(0); // the record / lots on screen
  const itemSeq = useRef(0);

  const show = (res, newDate = "") => {
    setForm(headerOf(res.rec, newDate));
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
      const res = ok(await getDisInt(id, taskMode), LOAD_FAILED);
      if (mine !== seq.current) return;
      setData(res);
      show(res, res.newDate);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: LOAD_FAILED });
      setData((prev) => prev || FAILED_DATA);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getDisInt(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, LOAD_FAILED);
        setData(loaded);
        show(loaded, loaded.newDate);
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: LOAD_FAILED });
        setData(FAILED_DATA);
      });
  }, [taskMode, task?.tranCode]);

  const rec = data?.rec || null;
  const lines = data?.lines || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!rec || rec.status === "N"));
  const sizes = data?.sizes || {};
  const busy = Boolean(saving);

  /* ---------- form ---------- */
  const clearLots = () => {
    seq.current++;
    setData((p) => ({ ...p, lines: [] }));
    setPicked({});
    setSearch("");
    setTickedOnly(false);
    setLoadingLots(false);
  };

  // The series' items with approved stock on the date. On a new date the chosen item stays, also without stock.
  const loadItems = async (ser, date, chosen = "") => {
    const mine = ++itemSeq.current;
    const own = items.options.filter((o) => chosen && o.value === chosen);
    const wanted = Boolean(ser && date);
    setItems({ ser, options: own, loading: wanted, done: false });
    if (!wanted) return;
    try {
      const options = ok(await getDisIntItems(ser, date), "Unable to load the items.");
      if (mine !== itemSeq.current) return;
      const missing = own.filter((o) => !options.some((x) => x.value === o.value));
      setItems({ ser, options: [...missing, ...options], loading: false, done: true });
    } catch (error) {
      if (mine !== itemSeq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the items." });
      setItems({ ser: "", options: [], loading: false });
      if (!chosen) setForm((p) => ({ ...p, itemSer: "" }));
    }
  };

  // The item's lots; on a new date only the stock is read again, so the ticked quantities stay.
  const loadLots = async (ser, item, date, keep = false) => {
    if (!keep) clearLots();
    if (!ser || !item || !date) return;
    const mine = ++seq.current;
    setLoadingLots(true);
    try {
      const res = ok(await getDisIntLots(ser, item, date), "Unable to load the item's lots.");
      if (mine !== seq.current) return;
      const left = new Set(res.lines.map((l) => l.key));
      // A ticked lot without stock on the new date stays, to be unticked.
      setData((p) => ({
        ...p,
        unit: res.unit,
        lines: [
          ...res.lines,
          ...(keep
            ? p.lines.filter((l) => l.key in picked && !left.has(l.key)).map((l) => ({ ...l, balance: "0" }))
            : []),
        ],
      }));
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the item's lots." });
      if (!keep) setForm((p) => ({ ...p, itemCode: "" }));
    } finally {
      if (mine === seq.current) setLoadingLots(false);
    }
  };

  const setField = (name, raw) => {
    const value = raw || "";
    if (value === form[name]) return;
    setForm((p) => ({ ...p, [name]: value, ...(name === "itemSer" ? { itemCode: "" } : {}) }));
    setErrors((p) => ({ ...p, [name]: "", ...(name === "itemSer" || name === "itemCode" ? { lots: "" } : {}) }));
    if (name === "itemSer") {
      clearLots();
      loadItems(value, form.tranDate);
    } else if (name === "itemCode") {
      loadLots(form.itemSer, value, form.tranDate);
    } else if (name === "tranDate" && value) {
      // Without a date the items and lots stay as they are; saving asks for it.
      if (!rec && form.itemSer) loadItems(form.itemSer, value, form.itemCode);
      if (form.itemCode) loadLots(form.itemSer, form.itemCode, value, lines.length > 0);
    }
  };

  const startNew = () => {
    seq.current++;
    itemSeq.current++;
    setItems({ ser: "", options: [], loading: false });
    setData((p) => ({ ...p, rec: null, lines: [] }));
    show({ rec: null, lines: [] }, data?.newDate);
  };

  /* ---------- lots ---------- */
  const toggle = (line, on) => {
    setPicked((p) => {
      const next = { ...p };
      if (on) next[line.key] = "";
      else delete next[line.key];
      return next;
    });
    setErrors((p) => ({ ...p, [`lot_${line.key}`]: "", lots: "", rcpQty: "" }));
  };

  const setQty = (line, value) => {
    setPicked((p) => ({ ...p, [line.key]: value }));
    setErrors((p) => ({ ...p, [`lot_${line.key}`]: "", lots: "", rcpQty: "" }));
  };

  const quantityOf = (l) => Number(editable ? picked[l.key] : l.quantity) || 0;
  const usedQty = lines.reduce((s, l) => s + quantityOf(l), 0);
  const usedValue = lines.reduce((s, l) => s + quantityOf(l) * (Number(l.rate) || 0), 0);
  const rcpQty = Number(form.rcpQty) || 0;
  const available = lines.reduce((s, l) => s + (Number(l.balance) || 0), 0);
  const unit = rec?.unit || data?.unit || "";

  /* ---------- save, send ---------- */
  const check = (send) => {
    const next = {};
    if (!form.tranDate) next.tranDate = "Please enter the date.";
    else if (data.minDate && form.tranDate < data.minDate) next.tranDate = "The date must be in the chosen year.";
    else if (data.maxDate && form.tranDate > data.maxDate)
      next.tranDate = "The date can't be in the future or after the chosen year.";
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    if (!form.itemCode) next.itemCode = "Please select the item.";
    const ticked = lines.filter((l) => l.key in picked);
    if (form.itemCode && !lines.length) {
      // Nothing to tick and no receipt to check.
      next.itemCode = "This item has no approved stock on the date. Please select another item.";
      return next;
    }
    if (form.itemCode && !ticked.length) next.lots = "Please tick the lots to use.";
    ticked.forEach((l) => {
      const e = qtyError(picked[l.key]);
      if (e) next[`lot_${l.key}`] = e;
      else if (Number(picked[l.key]) > Number(l.balance)) next[`lot_${l.key}`] = `Only ${l.balance} is in stock.`;
    });
    // The receipt: needed to send, else checked only where given.
    if (form.rcpDate) {
      if (form.tranDate && form.rcpDate < form.tranDate) next.rcpDate = "The receipt date can't be before the date.";
      else if (data.maxDate && form.rcpDate > data.maxDate)
        next.rcpDate = "The receipt date can't be in the future or after the chosen year.";
    } else if (send) next.rcpDate = "Please enter the receipt date.";
    const lot = form.rcpLot.trim();
    if (!lot) {
      if (send) next.rcpLot = "Please enter the new lot number.";
    } else if (lot.includes(",")) next.rcpLot = "The new lot number can't have a comma.";
    if (form.rcpQty.trim()) {
      const e = qtyError(form.rcpQty);
      if (e) next.rcpQty = e;
      // While no quantity is used yet, the lots' own message is enough.
      else if (usedQty > 0 && rcpQty > usedQty + 0.0005)
        next.rcpQty = `The quantity received can't be above the quantity used (${qty3(usedQty)}).`;
    } else if (send) next.rcpQty = "Please enter the quantity received.";
    return next;
  };

  // The lots with errors may be on another page or filtered out: show the ticked ones.
  const showErrors = (next) => {
    setErrors(next);
    if (lines.some((l) => next[`lot_${l.key}`])) {
      setSearch("");
      setTickedOnly(true);
    }
  };

  const save = async (send = false) => {
    if (busy || loadingLots) return;
    const next = check(send);
    showErrors(next);
    if (Object.keys(next).length) return;
    if (send) {
      const yes = await confirmAction(
        "Send for authorization?",
        `${TITLE} ${rec.tranId}: ${qty3(usedQty)} ${rec.unit} used, ${qty3(rcpQty)} ${rec.unit} received as lot ${form.rcpLot.trim()}. The lots are allocated now; the stock changes when it is authorized.`,
      );
      if (!yes) return;
    }
    setSaving(send ? "send" : "save");
    try {
      const res = await saveDisInt({
        ...form,
        rcpLot: form.rcpLot.trim(),
        rcpQty: form.rcpQty.trim(),
        lots: lines.filter((l) => l.key in picked).map((l) => ({ key: l.key, quantity: String(picked[l.key]).trim() })),
        ...(send ? { send: true } : {}),
      });
      const saved = ok(res, "Unable to save the dis-integration.");
      notifySuccess(res.message);
      const isNew = !form.tranId;
      setData((p) => ({ ...p, ...saved }));
      show(saved);
      // A new number goes into the picker.
      if (isNew) load(saved.rec.tranId);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) showErrors(fe);
      else handleError(error, { context: `Save ${TITLE}`, fallback: "Unable to save the dis-integration." });
    } finally {
      setSaving("");
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || TITLE}` : entry?.screen.name || TITLE;
  if (data === null) return <SDLPageLoader />;

  /* ---------- the lots table (each row carries its own state) ---------- */
  const query = search.trim().toLowerCase();
  const rows = lines
    .map((l) => ({ ...l, on: l.key in picked, qty: picked[l.key] ?? "", err: errors[`lot_${l.key}`] || "", busy }))
    .filter((r) => !tickedOnly || r.on)
    .filter((r) => !query || [r.lot, r.bins].some((v) => v.toLowerCase().includes(query)))
    // The saved lots first.
    .sort((a, b) => Number(Boolean(b.quantity)) - Number(Boolean(a.quantity)));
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
                aria-label={`Use lot ${r.lot}`}
                checked={r.on}
                disabled={r.busy}
                onChange={(e) => toggle(r, e.target.checked)}
              />
            ),
          },
        ]
      : []),
    { field: "lot", header: "Lot No", sortable: true, className: "fw-semibold" },
    ...(editable
      ? [
          { field: "bins", header: "Bin No" },
          {
            field: "expDate",
            header: "Expiry Date",
            sortable: true,
            body: (r) => formatDashDate(r.expDate),
            style: { width: "125px" },
            className: "text-nowrap",
          },
          num("Balance", (r) => qty3(r.balance)),
        ]
      : []),
    num("Rate", (r) => amt2(r.rate), "110px"),
    num(
      "Quantity",
      (r) =>
        editable ? (
          <>
            <input
              type="text"
              inputMode="decimal"
              className={`form-control text-end${r.err ? " is-invalid" : ""}`}
              aria-label={`Quantity of lot ${r.lot}`}
              placeholder={r.on ? `Max ${r.balance}` : ""}
              value={r.qty}
              disabled={r.busy || !r.on}
              onChange={(e) => setQty(r, e.target.value)}
            />
            {r.err && <div className="invalid-feedback d-block text-start">{r.err}</div>}
          </>
        ) : (
          <b>{qty3(r.quantity)}</b>
        ),
      "180px",
    ),
    num("Value", (r) => amt2(quantityOf(r) * (Number(r.rate) || 0)), "130px"),
  ];

  const newRate = editable ? (rcpQty > 0 ? usedValue / rcpQty : "") : rec?.rcpRate;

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
            <h5 className="epp-mst-title">{taskMode ? "Dis-Integration Details" : TITLE}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={rec?.tranId || ""}
                    options={data.recs || []}
                    onChange={(next) => next && next !== rec?.tranId && load(next)}
                    placeholder={`Dis-Integrations (${(data.recs || []).length})`}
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
            <DinListView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : (
            <>
              {rec && (
                <div className="epp-enq-info">
                  <span>
                    Tran No <b>{rec.tranId}</b>
                  </span>
                  {rec.madeBy && (
                    <span>
                      Made By <b>{rec.madeBy}</b>
                    </span>
                  )}
                  <Badge text={rec.statusText} className={ADI_STATUS_BADGE[rec.status] || "bg-secondary"} />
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
                    ["tranDate", "Date", "date", null, true, "col-lg-2 col-md-4"],
                    [
                      "itemSer",
                      "Item Series",
                      "select",
                      withOwn(data.itemSers || [], rec?.itemSer, rec?.itemSerName),
                      true,
                      "col-lg-4 col-md-8",
                      { disabled: Boolean(rec) },
                    ],
                    [
                      "itemCode",
                      "Item Description",
                      "select",
                      withOwn(items.ser === form.itemSer ? items.options : [], rec?.itemCode, rec?.itemName),
                      true,
                      "col-lg-6 col-md-12",
                      { disabled: Boolean(rec) || !form.itemSer, loading: items.loading },
                    ],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={!editable || busy}
                  sizes={sizes}
                  idPrefix="epp-din"
                />

                {editable && !rec && !form.itemCode && items.done && !items.options.length && (
                  <div className="alert alert-warning py-2 mt-3 mb-0">
                    No item of this series has approved stock on the date. Please select another item series.
                  </div>
                )}
                {editable && form.itemCode && !loadingLots && !lines.length && (
                  <div className="alert alert-warning py-2 mt-3 mb-0">
                    This item has no approved stock on the date. Please select another item.
                  </div>
                )}

                {form.itemCode && (loadingLots || lines.length > 0) && (
                  <>
                    <div className="epp-enq-section">
                      <h6>
                        <i className="ti ti-list-details" /> Lots Used
                        <span className="epp-mst-count">{lines.length}</span>
                      </h6>
                      {editable && lines.length > 0 && (
                        <div className="d-flex align-items-center gap-3">
                          <div className="form-check mb-0">
                            <input
                              id="epp-din-ticked"
                              type="checkbox"
                              className="form-check-input"
                              checked={tickedOnly}
                              onChange={(e) => setTickedOnly(e.target.checked)}
                            />
                            <label className="form-check-label" htmlFor="epp-din-ticked">
                              Ticked only ({tickedCount})
                            </label>
                          </div>
                          <SDLSearch
                            value={search}
                            onChange={setSearch}
                            placeholder="Search lot, bin..."
                            className="mb-0"
                          />
                        </div>
                      )}
                    </div>
                    {errors.lots && <div className="text-danger small mb-2">{errors.lots}</div>}
                    {loadingLots ? (
                      <SDLPageLoader />
                    ) : (
                      <SDLDataTable
                        data={rows}
                        columns={columns}
                        dataKey="key"
                        tableStyle={{ minWidth: editable ? "900px" : "600px" }}
                        emptyMessage="No lots match."
                      />
                    )}
                    {!loadingLots && (
                      <div className="text-end small text-muted mt-2">
                        {editable && (
                          <>
                            Available{" "}
                            <b>
                              {qty3(available)} {unit}
                            </b>{" "}
                            ·{" "}
                          </>
                        )}
                        Quantity Used{" "}
                        <b>
                          {qty3(usedQty)} {unit}
                        </b>{" "}
                        · Value <b>{amt2(usedValue)}</b>
                      </div>
                    )}

                    <div className="epp-enq-section">
                      <h6>
                        <i className="ti ti-package-import" /> Receipt
                      </h6>
                    </div>
                    <VendorGrid
                      fields={[
                        ["rcpDate", "Receipt Date", "date", null, false, "col-lg-3 col-md-4"],
                        ["rcpLot", "New Lot No", "text", null, false, "col-lg-3 col-md-4"],
                        ["rcpQty", "Quantity Received", "text", null, false, "col-lg-3 col-md-4"],
                      ]}
                      values={form}
                      setField={setField}
                      errors={errors}
                      disabled={!editable || busy}
                      sizes={sizes}
                      idPrefix="epp-din"
                    />
                    {rcpQty > 0 && usedQty > 0 && (
                      <div className="small text-muted mt-2">
                        Loss <b>{qty3(Math.max(0, usedQty - rcpQty))}</b> · New Lot Rate <b>{amt2(newRate)}</b>
                      </div>
                    )}
                    {editable && (
                      <div className="form-text">
                        The quantity received can be up to the quantity used above. The receipt can be entered later,
                        but is needed to send for authorization. The new lot goes into the bin most of the stock is
                        taken from.
                      </div>
                    )}
                  </>
                )}

                {(editable || (rec && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton
                        onClick={() => save()}
                        isSubmitting={saving === "save"}
                        disabled={busy || loadingLots}
                      >
                        {rec ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {editable && rec && (
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy || loadingLots}
                        onClick={() => save(true)}
                      >
                        <i className="ti ti-send me-1" />
                        Send For Authorization
                      </button>
                    )}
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

export default EppDisInt;
