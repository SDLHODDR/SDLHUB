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
import { getMatGpass, getMatGpassLots, printMatGpass, saveMatGpass } from "../../../services/eppMatGpassService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import { qty3 } from "../adjIssue/adjIssueUtils";
import MgpListView from "./MgpListView";
import { MGP_STATUS_BADGE } from "./matGpassUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = {
  mpassNo: "",
  date: "",
  suppCode: "",
  transName: "",
  boxes: "",
  lrNo: "",
  lrDate: "",
  lorryNo: "",
  remarks: "",
};
const TITLE = "Material Gatepass (Purchase Return)";

/** Required text fields: [field, label, the name in its message]. */
const TEXTS = [
  ["transName", "Transporter name", "transporter name"],
  ["lrNo", "LR no", "LR no"],
  ["lorryNo", "Lorry no", "lorry no"],
  ["remarks", "Remarks", "remarks"],
];

const headerOf = (pass, newDate = "") =>
  pass ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, pass[k] || ""])) : { ...EMPTY, date: newDate };

/** The quantities of the gatepass's own lots: key -> quantity. */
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
 * EPP > Stores > Transaction > Material Gatepass (P-Ret) (old material_gpass.php). Opens on an empty form: pick the
 * supplier and its returned lots still to send back are listed, with the stock at the rejected location as on the date.
 * Tick the lots and enter the quantities, with the transport details. Save gives the number; Send For Authorization
 * saves, allocates the stock and raises the "mat_gpass" task; authorizing issues the stock, rejecting releases it and
 * sets the gatepass back to New. An authorized one can be printed. The picker at the top right opens an earlier gatepass
 * of the year; the toggle beside it swaps the form for a month's gatepasses. Cancel goes back to an empty form.
 * Opened from the task (`task`): that gatepass, read-only, with Authorize / Reject.
 */
const EppMatGpass = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getMatGpass response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [picked, setPicked] = useState({}); // ticked lots: key -> quantity text
  const [errors, setErrors] = useState({}); // field or lot key -> message
  const [loading, setLoading] = useState(false);
  const [loadingLots, setLoadingLots] = useState(false);
  const [saving, setSaving] = useState(""); // "" | save | send | print
  const [search, setSearch] = useState("");
  const [tickedOnly, setTickedOnly] = useState(false);
  const [view, setView] = useState("form"); // form | list (a month's gatepasses in place of the form)
  const seq = useRef(0);

  const failedData = { failed: true, suppliers: [], passes: [], pass: null, lines: [], sizes: {} };

  const show = (res, newDate = "") => {
    setForm(headerOf(res.pass, newDate));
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
      const res = ok(await getMatGpass(id, taskMode), "Unable to load the gatepass.");
      if (mine !== seq.current) return;
      setData(res);
      show(res, res.newDate);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the gatepass." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getMatGpass(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the gatepass.");
        setData(loaded);
        show(loaded, loaded.newDate);
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the gatepass." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const pass = data?.pass || null;
  const lines = data?.lines || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!pass || pass.status === "N"));
  const sizes = data?.sizes || {};
  const busy = Boolean(saving);

  /* ---------- form ---------- */
  // The supplier's lots; on a new date only the stock is read again, so the ticked quantities stay.
  const loadLots = async (suppCode, date, keep = false) => {
    const mine = ++seq.current;
    if (!keep) {
      setData((p) => ({ ...p, lines: [] }));
      setPicked({});
      setErrors({});
      setSearch("");
      setTickedOnly(false);
    }
    const wanted = Boolean(suppCode && date);
    setLoadingLots(wanted);
    if (!wanted) return;
    try {
      const res = ok(await getMatGpassLots(suppCode, date, form.mpassNo), "Unable to load the supplier's lots.");
      if (mine !== seq.current) return;
      setData((p) => ({ ...p, lines: res.lines }));
      if (keep) {
        const left = new Set(res.lines.map((l) => l.key));
        setPicked((p) => Object.fromEntries(Object.entries(p).filter(([key]) => left.has(key))));
      }
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the supplier's lots." });
      if (!keep) setForm((p) => ({ ...p, suppCode: "" }));
    } finally {
      if (mine === seq.current) setLoadingLots(false);
    }
  };

  const setField = (name, raw) => {
    const value = raw || "";
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
    if (value === form[name]) return;
    if (name === "suppCode") loadLots(value, form.date);
    // Without a date the lots stay as they are; saving asks for it.
    else if (name === "date" && value && form.suppCode) loadLots(form.suppCode, value, true);
  };

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, pass: null, lines: [] }));
    show({ pass: null, lines: [] }, data?.newDate);
  };

  /* ---------- lots ---------- */
  /** What a lot's other ticked lines (the same lot on another return) take from its stock. */
  const takenElsewhere = (line, from) =>
    lines
      .filter((l) => l.key !== line.key && l.itemCode === line.itemCode && l.lot === line.lot)
      .reduce((s, l) => s + (Number(from[l.key]) || 0), 0);

  const toggle = (line, on) => {
    setPicked((p) => {
      const next = { ...p };
      // Filled with all that can go, as the old page.
      const most = Math.min(Number(line.maxReturn), Number(line.balance) - takenElsewhere(line, p));
      if (on) next[line.key] = most > 0 ? qty3(most) : "";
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
    if (!form.date) next.date = "Please enter the date.";
    else if (data.minDate && form.date < data.minDate) next.date = "The date must be in the chosen year.";
    else if (data.maxDate && form.date > data.maxDate)
      next.date = "The date can't be in the future or after the chosen year.";
    if (!form.suppCode) next.suppCode = "Please select the supplier.";
    TEXTS.forEach(([name, label, inText]) => {
      const text = form[name].trim();
      if (!text) next[name] = `Please enter the ${inText}.`;
      else if (sizes[name] && text.length > sizes[name])
        next[name] = `${label} can be at most ${sizes[name]} characters.`;
    });
    if (!/^\d{1,5}$/.test(form.boxes.trim()) || Number(form.boxes) < 1)
      next.boxes = "Please enter the number of boxes.";
    if (!form.lrDate) next.lrDate = "Please enter the LR date.";
    const ticked = lines.filter((l) => l.key in picked);
    if (form.suppCode && !ticked.length) next.lots = "Please tick the lots to send back.";
    ticked.forEach((l) => {
      const e = qtyError(picked[l.key]);
      if (e) next[l.key] = e;
      else if (Number(picked[l.key]) > Number(l.maxReturn)) next[l.key] = `At most ${l.maxReturn} can be sent back.`;
      else if (Number(picked[l.key]) + takenElsewhere(l, picked) > Number(l.balance) + 0.0005)
        next[l.key] = `Only ${l.balance} of this lot is in stock, for all its returns together.`;
      else if (form.date && form.date < l.retDate)
        next[l.key] = `Returned on ${formatDashDate(l.retDate)}, after the gatepass date.`;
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
        `Gatepass ${pass.mpassNo}: ${Object.keys(picked).length} lot(s). The stock is allocated now and issued when it is authorized.`,
      );
      if (!yes) return;
    }
    setSaving(send ? "send" : "save");
    try {
      const res = await saveMatGpass({
        ...form,
        boxes: form.boxes.trim(),
        lots: lines.filter((l) => l.key in picked).map((l) => ({ key: l.key, quantity: String(picked[l.key]).trim() })),
        ...(send ? { send: true } : {}),
      });
      const saved = ok(res, "Unable to save the gatepass.");
      notifySuccess(res.message);
      const isNew = !form.mpassNo;
      setData((p) => ({ ...p, ...saved }));
      show(saved);
      // A new number goes into the picker.
      if (isNew) load(saved.pass.mpassNo);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) showErrors(fe);
      else handleError(error, { context: `Save ${TITLE}`, fallback: "Unable to save the gatepass." });
    } finally {
      setSaving("");
    }
  };

  const print = async () => {
    setSaving("print");
    try {
      await printMatGpass(pass.mpassNo);
    } catch (error) {
      handleError(error, { context: `Print ${TITLE}`, fallback: "Unable to print the gatepass." });
    } finally {
      setSaving("");
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || TITLE}` : entry?.screen.name || TITLE;
  if (data === null) return <SDLPageLoader />;

  /* ---------- the lots table (each row carries its own state) ---------- */
  const query = search.trim().toLowerCase();
  const rows = lines
    .map((l) => ({
      ...l,
      on: l.key in picked,
      qty: picked[l.key] ?? "",
      err: errors[l.key] || "",
      blocked:
        Number(l.maxReturn) > 0
          ? ""
          : Number(l.balance) <= 0
            ? "No stock at the rejected location"
            : "On another gatepass",
      busy,
    }))
    .filter((r) => !tickedOnly || r.on)
    .filter(
      (r) => !query || [r.rcpNo, r.retNo, r.itemCode, r.descr, r.lot].some((v) => v.toLowerCase().includes(query)),
    )
    // The gatepass's saved lots first.
    .sort((a, b) => Number(Boolean(b.quantity)) - Number(Boolean(a.quantity)));

  const totalQty = lines.reduce((s, l) => s + (Number(editable ? picked[l.key] : l.quantity) || 0), 0);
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
                aria-label={`Send back lot ${r.lot} of ${r.retNo}`}
                title={(!r.on && r.blocked) || undefined}
                checked={r.on}
                disabled={r.busy || Boolean(!r.on && r.blocked)}
                onChange={(e) => toggle(r, e.target.checked)}
              />
            ),
          },
        ]
      : []),
    { field: "rcpNo", header: "Receipt No", sortable: true, style: { width: "130px" } },
    { field: "retNo", header: "Return No", sortable: true, style: { width: "130px" }, className: "fw-semibold" },
    {
      field: "descr",
      header: "Item Description",
      sortable: true,
      body: (r) => `${r.itemCode} - ${r.descr}`,
      style: { minWidth: "240px" },
    },
    { field: "lot", header: "Lot No", sortable: true, style: { width: "140px" } },
    num("Rejected Qty", (r) => qty3(r.rejected)),
    ...(editable ? [num("Balance", (r) => qty3(r.balance))] : []),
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

  const supplierOptions =
    pass && !(data.suppliers || []).some((o) => o.value === pass.suppCode)
      ? [{ value: pass.suppCode, label: pass.suppName }, ...(data.suppliers || [])]
      : data.suppliers || [];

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
            <h5 className="epp-mst-title">{taskMode ? "Gatepass Details" : TITLE}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={pass?.mpassNo || ""}
                    options={data.passes || []}
                    onChange={(next) => next && next !== pass?.mpassNo && load(next)}
                    placeholder={`Gatepasses (${(data.passes || []).length})`}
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
            <MgpListView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : (
            <>
              {pass && (
                <div className="epp-enq-info">
                  <span>
                    Gatepass No <b>{pass.mpassNo}</b>
                  </span>
                  {pass.madeBy && (
                    <span>
                      Made By <b>{pass.madeBy}</b>
                    </span>
                  )}
                  <Badge text={pass.statusText} className={MGP_STATUS_BADGE[pass.status] || "bg-secondary"} />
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
                    ["date", "Date", "date", null, true, "col-lg-2 col-md-4"],
                    [
                      "suppCode",
                      "Supplier",
                      "select",
                      supplierOptions,
                      true,
                      "col-lg-5 col-md-8",
                      { disabled: Boolean(pass) },
                    ],
                    ["transName", "Transporter Name", "text", null, true, "col-lg-5 col-md-8"],
                    ["boxes", "No of Boxes", "text", null, true, "col-lg-2 col-md-4"],
                    ["lrNo", "LR No", "text", null, true, "col-lg-3 col-md-4"],
                    ["lrDate", "LR Date", "date", null, true, "col-lg-2 col-md-4"],
                    ["lorryNo", "Lorry No", "text", null, true, "col-lg-5 col-md-4"],
                    ["remarks", "Remarks", "text", null, true, "col-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={!editable || busy}
                  sizes={sizes}
                  idPrefix="epp-mgp"
                />

                {form.suppCode && (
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
                              id="epp-mgp-ticked"
                              type="checkbox"
                              className="form-check-input"
                              checked={tickedOnly}
                              onChange={(e) => setTickedOnly(e.target.checked)}
                            />
                            <label className="form-check-label" htmlFor="epp-mgp-ticked">
                              Ticked only ({tickedCount})
                            </label>
                          </div>
                          <SDLSearch
                            value={search}
                            onChange={setSearch}
                            placeholder="Search receipt, return, item, lot..."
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
                        tableStyle={{ minWidth: "1000px" }}
                        emptyMessage={
                          lines.length
                            ? "No lots match."
                            : "Nothing left to send back to this supplier for the chosen company."
                        }
                      />
                    )}
                    {totalQty > 0 && (
                      <div className="text-end small text-muted mt-2">
                        Return Quantity <b>{qty3(totalQty)}</b>
                      </div>
                    )}
                  </>
                )}

                {(editable || (pass && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton
                        onClick={() => save()}
                        isSubmitting={saving === "save"}
                        disabled={busy || loadingLots}
                      >
                        {pass ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {editable && pass && (
                      <button type="button" className="btn btn-warning" disabled={busy} onClick={() => save(true)}>
                        <i className="ti ti-send me-1" />
                        Send For Authorization
                      </button>
                    )}
                    {pass?.status === "A" && (
                      <button type="button" className="btn btn-primary" disabled={busy} onClick={print}>
                        <i className="ti ti-printer me-1" />
                        Print
                      </button>
                    )}
                    {/* Cancel: back to an empty form for a new gatepass (as the old page). */}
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

export default EppMatGpass;
