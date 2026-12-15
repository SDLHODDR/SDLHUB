import { useCallback, useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import EppTabs from "../../../components/common/EppTabs";
import EppSearchSelect from "../../item/EppSearchSelect";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { RateItemField, StageTimesPanel } from "./BomMainPanels";
import BomModal from "./BomModal";
import { numberError } from "./bomUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = {
  bomCode: "",
  itemCode: "",
  descr: "",
  batchQty: "",
  minQty: "",
  maxQty: "",
  yieldPerc: "",
  unit: "",
  active: "Y",
  type: "B",
  base: "N",
};
const YES_NO = [
  { value: "Y", label: "Yes" },
  { value: "N", label: "No" },
];
const NUMBERS = [
  ["batchQty", "Batch Quantity", true],
  ["minQty", "Minimum Batch Quantity"],
  ["maxQty", "Maximum Batch Quantity"],
  ["yieldPerc", "Yield (%)"],
];
// BCS_BOM.CONFIRMED (the BOM page)
const STATUS = {
  N: ["Not Sent", "bg-secondary"],
  T: ["Pending Authorization", "bg-warning"],
  Y: ["Authorized", "bg-success"],
};
const NOTES = {
  N: "This BOM isn't authorized. Complete its details, then send the whole BOM for authorization.",
  T: "This BOM is awaiting authorization. Any change takes the request back, so send it again afterwards.",
  Y: "This BOM is authorized. Any change needs a new authorization.",
};
const FAILED = { failed: true, boms: [], units: [], types: [], reqTypes: [], tests: [], sizes: {} };

const formOf = (bom) => (bom ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, bom[k] ?? ""])) : EMPTY);
const daysOf = (data) => Object.fromEntries((data?.days || []).map((d) => [d.operation, d.days]));
const byNumber = (a, b) => Number(a) - Number(b);

const text = (field, header, width, extra = {}) => ({
  field,
  header,
  sortable: true,
  ...(width ? { style: { width } } : {}),
  ...extra,
});
const num = (field, header, width = "110px") =>
  text(field, header, width, { className: "text-end", alignHeader: "right" });

const ROW_COLUMNS = [
  text("code", "BOM No", "110px", { className: "fw-semibold" }),
  text("item", "Item", null, { style: { minWidth: "230px" } }),
  text("descr", "Description", null, { style: { minWidth: "210px" } }),
  num("batchQty", "Batch Qty"),
  num("minQty", "Min Qty"),
  num("maxQty", "Max Qty"),
  num("yieldPerc", "Yield (%)", "90px"),
  text("unit", "Unit", "75px"),
  text("type", "Type", "120px"),
  text("base", "Base", "75px"),
  text("active", "Active", "80px"),
  num("items", "Items", "80px"),
];
const STATUS_COLUMN = text("statusText", "Status", "170px", {
  body: (r) => <Badge text={r.statusText} className={STATUS[r.status][1]} />,
});

/*
 * The page of EPP > Production > Masters > BOM (EppBom.jsx) and BOM (Standard) (EppBomStd.jsx). Opens on an empty form;
 * saving gives the BOM number. A saved BOM has tabs below the form: its items per operation, alternative items, by
 * products, days per operation and intermediate tests. Removing an item ends it as of yesterday (an item added today is
 * deleted); ended ones show on demand. For the items of a sellable series one item can be marked whose lot / QC result
 * the product inherits. The picker at the top right opens a BOM; the toggle beside it swaps the form for the table of
 * every BOM. Cancel goes back to an empty form.
 *
 * `main` (the BOM page): operations are stages, with an activity per item, process / cleaning times instead of days, the
 * by products' rate item and process mapping. Every change leaves the BOM Not Sent; Send For Authorization sends all of
 * it as one "bom" task. Opened from that task (`task`): the BOM read-only, with Authorize / Reject on top.
 *
 *   api  the page's calls (eppBomService.js)     logScreen  its name for the change log
 */
const BomPage = ({ entry, task, onTaskChange, title: TITLE, logScreen, api, main = false }) => {
  const taskMode = Boolean(task);
  const taskCode = task?.tranCode || "";
  const [setup, setSetup] = useState(null); // setup response | { failed }
  const [data, setData] = useState(null); // the open BOM: { bom, lines, alts, prods, days, tests, maps } | null
  const [form, setForm] = useState(EMPTY);
  const [itemOption, setItemOption] = useState(null); // the chosen item's { value, label }
  const [otherBase, setOtherBase] = useState(""); // the item's other base BOM
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(false);
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState("items");
  const [popup, setPopup] = useState(""); // "" | item | alt | prod | test | map
  const [days, setDays] = useState({}); // operation -> days typed
  const [dayErrors, setDayErrors] = useState({});
  const [showEnded, setShowEnded] = useState(false);
  const [view, setView] = useState("form"); // form | table
  const [rows, setRows] = useState({ loaded: false, loading: false, data: [] });
  const [search, setSearch] = useState("");
  const seq = useRef(0);
  const baseSeq = useRef(0);

  useEffect(() => {
    let active = true;
    api
      .getSetup()
      .then((res) => active && setSetup(ok(res, "Unable to load the BOMs.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the BOMs." });
        setSetup(FAILED);
      });
    return () => {
      active = false;
    };
  }, [api, TITLE]);

  /* ---------- the open BOM ---------- */
  const showDetails = useCallback((next) => {
    setData(next);
    setDays(daysOf(next));
    setDayErrors({});
  }, []);

  const showBom = useCallback(
    (next) => {
      showDetails(next);
      setForm(formOf(next?.bom));
      setItemOption(next ? { value: next.bom.itemCode, label: next.bom.itemName } : null);
      setOtherBase(next?.bom.otherBase || "");
      setErrors({});
    },
    [showDetails],
  );

  const startNew = () => {
    seq.current++;
    baseSeq.current++;
    setLoading(false);
    showBom(null);
    setTab("items");
    setShowEnded(false);
  };

  const open = async (code) => {
    const mine = ++seq.current;
    baseSeq.current++;
    setLoading(true);
    setView("form");
    try {
      const res = ok(await api.getBom(code), "Unable to load the BOM.");
      if (mine !== seq.current) return;
      showBom(res);
      setTab("items");
      setShowEnded(false);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the BOM." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // Opened from a task: its BOM.
  useEffect(() => {
    if (!taskCode) return undefined;
    let active = true;
    api
      .getBom(taskCode)
      .then((res) => active && showBom(ok(res, "Unable to load the BOM.")))
      .catch((error) => {
        if (active && !error?.cancelled) handleError(error, { context: TITLE, fallback: "Unable to load the BOM." });
      });
    return () => {
      active = false;
    };
  }, [api, TITLE, taskCode, showBom]);

  /* ---------- table view ---------- */
  const loadRows = async () => {
    setRows((p) => ({ ...p, loading: true }));
    try {
      const res = ok(await api.getRows(), "Unable to load the BOMs.");
      setRows({ loaded: true, loading: false, data: res.map((r) => ({ ...r, statusText: STATUS[r.status][0] })) });
    } catch (error) {
      setRows({ loaded: false, loading: false, data: [] });
      if (!error?.cancelled) handleError(error, { context: TITLE, fallback: "Unable to load the BOMs." });
    }
  };

  const toggleView = () => {
    if (view === "table") {
      startNew();
      setView("form");
      return;
    }
    setView("table");
    if (!rows.loaded) loadRows();
  };

  const staleRows = () => setRows((p) => ({ ...p, loaded: false }));

  /* ---------- form ---------- */
  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const chooseItem = async (value, option) => {
    const item = value || "";
    const mine = ++baseSeq.current;
    setForm((p) => ({ ...p, itemCode: item }));
    setItemOption(option || null);
    setOtherBase("");
    setErrors((p) => ({ ...p, itemCode: "", base: "" }));
    if (!item) return;
    try {
      const res = ok(await api.getBase(item, form.bomCode), "");
      if (mine !== baseSeq.current) return;
      setOtherBase(res.otherBase);
      if (res.otherBase) setForm((p) => ({ ...p, base: "N" }));
    } catch {
      // Only a hint: saving checks it again.
    }
  };

  const save = async () => {
    if (saving || acting || loading) return;
    const next = {};
    if (!form.itemCode) next.itemCode = "Please select the item.";
    if (!form.descr.trim()) next.descr = "Please enter the description.";
    NUMBERS.forEach(([name, label, required]) => {
      const e = numberError(form[name], label, required);
      if (e) next[name] = e;
    });
    if (!next.minQty && !next.maxQty && form.minQty && form.maxQty && Number(form.minQty) > Number(form.maxQty))
      next.maxQty = "The maximum batch quantity can't be below the minimum.";
    if (!form.unit) next.unit = "Please select the unit.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await api.save(form);
      const saved = ok(res, "Unable to save the BOM.");
      notifySuccess(res.message);
      const option = { value: saved.bom.bomCode, label: `${saved.bom.bomCode} - ${saved.bom.descr}` };
      setSetup((p) => ({
        ...p,
        boms: form.bomCode ? p.boms.map((o) => (o.value === option.value ? option : o)) : [option, ...p.boms],
      }));
      showBom(saved);
      staleRows();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: `Save ${TITLE}`, fallback: "Unable to save the BOM." });
    } finally {
      setSaving(false);
    }
  };

  /* ---------- details ---------- */
  // Gives the field errors ({} once saved); undefined when it wasn't saved for another reason.
  const act = async (action, payload, question = "") => {
    if (saving || acting) return undefined;
    if (question && !(await confirmAction("Are you sure?", question))) return undefined;
    setActing(true);
    try {
      const res = await api.act(data.bom.bomCode, action, payload);
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      // Days typed but not saved stay, except when they were just saved.
      if (action === "saveDays") showDetails(saved);
      else setData(saved);
      staleRows();
      return {};
    } catch (error) {
      const fe = fieldErrors(error);
      if (action === "saveDays" && Object.keys(fe).length) setDayErrors(fe);
      else if (action === "saveTimes" && Object.keys(fe).length) return fe;
      else handleError(error, { context: TITLE, fallback: "Unable to save." });
      return undefined;
    } finally {
      setActing(false);
    }
  };

  // The whole BOM, as last saved, goes for authorization as one task.
  const send = async () => {
    if (saving || acting || loading) return;
    if (changed) {
      setErrors((p) => ({ ...p, send: "Please save the changes first." }));
      return;
    }
    setSending(true);
    await act("send", {}, `${bom.bomCode} - ${bom.descr} will be sent for authorization, with all its details.`);
    setSending(false);
  };

  const bom = data?.bom || null;
  const readOnly = taskMode;
  const opLabel = main ? "Stage" : "Operation";
  const saved = formOf(bom);
  const changed = Boolean(bom) && Object.keys(EMPTY).some((k) => String(form[k]).trim() !== String(saved[k]).trim());
  const busy = saving || acting || loading;
  const current = (data?.lines || []).filter((l) => l.current);
  const endedCount = (data?.lines || []).length - current.length;
  const operations = [...new Set(current.map((l) => l.operation))].sort(byNumber);

  const saveDays = () => {
    const next = {};
    operations.forEach((op) => {
      const v = String(days[op] ?? "").trim();
      if (v && !/^\d+(\.\d+)?$/.test(v)) next[`day_${op}`] = "Days must be a number.";
    });
    setDayErrors(next);
    if (!Object.keys(next).length)
      act("saveDays", { days: operations.map((op) => ({ operation: op, days: String(days[op] ?? "").trim() })) });
  };

  const inherit = (kind, row) => {
    const now = kind === "lot" ? bom.itemLot : bom.itemQc;
    const what = kind === "lot" ? "lot number" : "QC result";
    if (now === row.itemCode) act("inherit", { kind, itemCode: "" }, `The ${what} will no longer be inherited.`);
    else
      act(
        "inherit",
        { kind, itemCode: row.itemCode },
        `The ${what} will be inherited from ${row.itemCode}${now ? `, instead of ${now}` : ""}.`,
      );
  };

  const pageTitle = taskMode ? `Authorize ${task.name || TITLE}` : entry?.screen.name || TITLE;
  if (setup === null) return <SDLPageLoader />;

  const inheritColumn = (kind, header) => ({
    key: kind,
    header,
    style: { width: "95px" },
    className: "text-center",
    alignHeader: "center",
    body: (r) =>
      r.current && (
        <input
          type="radio"
          className="form-check-input"
          aria-label={`${header} from ${r.itemCode}`}
          checked={r[kind]}
          disabled={r.busy || readOnly}
          onChange={() => {}}
          onClick={() => inherit(kind, r)}
        />
      ),
  });

  const removeColumn = (onRemove, canRemove = () => true) => ({
    hidden: readOnly,
    key: "remove",
    header: "Action",
    style: { width: "75px" },
    className: "text-center",
    alignHeader: "center",
    body: (r) => canRemove(r) && <DeleteButton ariaLabel="Remove" disabled={r.busy} onClick={() => onRemove(r)} />,
  });

  // Each row carries its own state (the table redraws a row only when its data changes).
  const withBusy = (list) => list.map((r) => ({ ...r, busy }));

  const lineRows = (showEnded ? data?.lines || [] : current).map((l) => ({
    ...l,
    busy,
    lot: bom?.itemLot === l.itemCode,
    qc: bom?.itemQc === l.itemCode,
  }));

  const lineColumns = [
    num("operation", opLabel, main ? "80px" : "105px"),
    ...(main ? [text("activity", "Activity", "160px")] : []),
    ...(bom?.canInherit ? [inheritColumn("lot", "Inherit Lot"), inheritColumn("qc", "Inherit QC")] : []),
    text("itemCode", "Item", "120px", { className: "fw-semibold" }),
    text("descr", "Description"),
    num("quantity", "Quantity"),
    text("unit", "Unit", "75px"),
    text("reqType", "Type", "125px"),
    text("from", "From Date", "115px", { className: "text-nowrap", body: (r) => formatDashDate(r.from) }),
    ...(showEnded
      ? [text("to", "To Date", "115px", { className: "text-nowrap", body: (r) => r.to && formatDashDate(r.to) })]
      : []),
    removeColumn(
      (r) =>
        act(
          "removeItem",
          { lineId: r.id },
          `${r.itemCode} - ${r.descr} will be removed from ${opLabel.toLowerCase()} ${r.operation}.`,
        ),
      (r) => r.current,
    ),
  ];

  const addButton = (kind, label, disabled = false) =>
    !readOnly && (
      <button
        type="button"
        className="btn btn-sm btn-primary"
        disabled={busy || disabled}
        onClick={() => setPopup(kind)}
      >
        <i className="ti ti-circle-plus me-1" />
        {label}
      </button>
    );

  const table = (list, columns, emptyMessage, key = "id", minWidth = 0) => (
    <SDLDataTable
      data={list}
      columns={columns.filter((c) => !c.hidden)}
      dataKey={key}
      tableStyle={minWidth ? { minWidth } : { width: "100%", minWidth: 0 }}
      emptyMessage={emptyMessage}
    />
  );

  const totalDays = operations.reduce((s, op) => s + (Number(days[op]) || 0), 0);

  const panels = {
    items: () => (
      <>
        <div className="epp-vnd-sub-toolbar">
          <h6>Item Details</h6>
          <div className="d-flex align-items-center gap-3">
            {endedCount > 0 && (
              <div className="form-check mb-0">
                <input
                  id="epp-bsd-ended"
                  type="checkbox"
                  className="form-check-input"
                  checked={showEnded}
                  onChange={(e) => setShowEnded(e.target.checked)}
                />
                <label className="form-check-label" htmlFor="epp-bsd-ended">
                  Show removed ({endedCount})
                </label>
              </div>
            )}
            {addButton("item", "Add Item")}
          </div>
        </div>
        {table(
          lineRows,
          lineColumns,
          "No items yet.",
          "id",
          main || bom?.canInherit || showEnded ? (main ? "1150px" : "1050px") : 0,
        )}
      </>
    ),
    alts: () => (
      <>
        <div className="epp-vnd-sub-toolbar">
          <h6>Alternative Item Details</h6>
          {addButton("alt", "Add Alternative", !current.length)}
        </div>
        {table(
          withBusy(data.alts),
          [
            text("item", "Item"),
            text("altItem", "Alternative Item"),
            num("quantity", "Quantity"),
            text("unit", "Unit", "75px"),
            removeColumn((r) => act("removeAlt", { lineId: r.id }, `The alternative ${r.altItem} will be removed.`)),
          ],
          "No alternative items.",
        )}
      </>
    ),
    prods: () => (
      <>
        <div className="epp-vnd-sub-toolbar">
          <h6>By Product Details</h6>
          {addButton("prod", "Add By Product")}
        </div>
        {table(
          withBusy(data.prods),
          [
            text("item", "Item"),
            num("quantity", "Quantity"),
            removeColumn((r) =>
              act("removeProd", { itemCode: r.itemCode }, `The by product ${r.item} will be removed.`),
            ),
          ],
          "No by products.",
          "itemCode",
        )}
        {main && (
          <RateItemField
            lines={data.lines}
            hasProds={data.prods.length > 0}
            readOnly={readOnly}
            busy={busy}
            onChange={(lineId) => act("saveRate", { lineId })}
          />
        )}
      </>
    ),
    days: () => (
      <>
        <div className="epp-vnd-sub-toolbar">
          <h6>Operation Details</h6>
        </div>
        {operations.length ? (
          <>
            <div className="row g-3">
              {operations.map((op) => (
                <div className="col-lg-2 col-md-3 col-sm-4 col-6" key={op}>
                  <label className="form-label" htmlFor={`epp-bsd-day-${op}`}>
                    Operation {op} (Days)
                  </label>
                  <input
                    id={`epp-bsd-day-${op}`}
                    type="text"
                    inputMode="decimal"
                    className={`form-control text-end${dayErrors[`day_${op}`] ? " is-invalid" : ""}`}
                    value={days[op] ?? ""}
                    disabled={busy}
                    maxLength={8}
                    onChange={(e) => {
                      setDays((p) => ({ ...p, [op]: e.target.value }));
                      setDayErrors((p) => ({ ...p, [`day_${op}`]: "" }));
                    }}
                  />
                  {dayErrors[`day_${op}`] && <div className="invalid-feedback d-block">{dayErrors[`day_${op}`]}</div>}
                </div>
              ))}
            </div>
            <div className="text-muted small mt-3">
              Total days for this BOM <b>{Number(totalDays.toFixed(3))}</b>
            </div>
            <div className="epp-vnd-form-actions">
              <SaveButton onClick={saveDays} isSubmitting={acting} disabled={busy}>
                Save Days
              </SaveButton>
            </div>
          </>
        ) : (
          <p className="text-muted mb-0">Add the BOM&apos;s items first: the days are entered per operation.</p>
        )}
      </>
    ),
    times: () => (
      <StageTimesPanel
        key={bom.bomCode}
        stages={operations}
        days={data.days}
        readOnly={readOnly}
        busy={busy}
        onSave={(times) => act("saveTimes", { times })}
      />
    ),
    maps: () => (
      <>
        <div className="epp-vnd-sub-toolbar">
          <h6>Process Mapping Details</h6>
          {addButton("map", "Add Process")}
        </div>
        {table(
          withBusy(data.maps),
          [
            num("seq", "Seq.", "75px"),
            text("process", "Process Name"),
            text("template", "Template"),
            text("prev", "Prev. Process"),
            num("hours", "Exp. Hrs", "95px"),
            num("minutes", "Exp. Mins", "100px"),
            removeColumn((r) =>
              act("removeMap", { lineId: r.id }, `The process ${r.process} (sequence ${r.seq}) will be removed.`),
            ),
          ],
          "No process mapped.",
        )}
      </>
    ),
    tests: () => (
      <>
        <div className="epp-vnd-sub-toolbar">
          <h6>Intermediate Test Details</h6>
          {addButton("test", "Add Test", !current.length)}
        </div>
        {table(
          withBusy(data.tests),
          [
            num("operation", opLabel, "110px"),
            text("test", "Intermediate Description"),
            removeColumn((r) =>
              act(
                "removeTest",
                { operation: r.operation, testId: r.testId },
                `The test ${r.test} will be removed from ${opLabel.toLowerCase()} ${r.operation}.`,
              ),
            ),
          ],
          "No intermediate tests.",
          "key",
        )}
      </>
    ),
  };

  const units =
    form.unit && !setup.units.some((o) => o.value === form.unit)
      ? [{ value: form.unit, label: form.unit }, ...setup.units]
      : setup.units;

  const q = search.trim().toLowerCase();
  const shownRows = q
    ? rows.data.filter((r) => [r.code, r.item, r.descr].some((v) => v.toLowerCase().includes(q)))
    : rows.data;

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
                  { text: entry?.module.name || "Production" },
                  { text: entry?.menu.name || "Masters" },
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
            open(taskCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{taskMode ? "BOM Details" : TITLE}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton
                screen={logScreen}
                code={view === "form" ? bom?.bomCode || "" : ""}
                title={view === "form" && bom ? `${bom.bomCode} - ${bom.descr}` : ""}
                disabled={setup.failed}
              />
              {taskMode ? null : view === "table" ? (
                <SDLSearch value={search} onChange={setSearch} placeholder="Search BOM, item..." className="mb-0" />
              ) : (
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={bom?.bomCode || ""}
                    options={setup.boms}
                    onChange={(next) => next && next !== bom?.bomCode && open(next)}
                    placeholder={`BOMs (${setup.boms.length})`}
                    isClearable={false}
                    isDisabled={setup.failed || busy}
                  />
                </div>
              )}
              {!taskMode && <EppViewToggle view={view} onToggle={toggleView} disabled={setup.failed || busy} />}
            </div>
          </div>

          {view === "table" ? (
            <EppRecordsTable
              rows={shownRows}
              columns={main ? [...ROW_COLUMNS, STATUS_COLUMN] : ROW_COLUMNS}
              loading={rows.loading}
              onOpen={(code) => open(code)}
            />
          ) : loading ? (
            <SDLPageLoader />
          ) : (
            <>
              {bom && (
                <div className="epp-enq-info">
                  <span>
                    BOM No <b>{bom.bomCode}</b>
                  </span>
                  {main && <Badge text={STATUS[bom.status][0]} className={STATUS[bom.status][1]} />}
                  {bom.changedOn && (
                    <span>
                      Last Changed <b>{bom.changedOn}</b>
                      {bom.changedBy && ` by ${bom.changedBy}`}
                    </span>
                  )}
                </div>
              )}

              {main && bom && !readOnly && (
                <div className="epp-vnd-note">
                  <i className={`ti ${bom.status === "N" ? "ti-alert-triangle" : "ti-info-circle"}`} />
                  <span>{NOTES[bom.status]}</span>
                </div>
              )}

              {!taskMode && !bom && setup.bomEnabled === false && (
                <div className="alert alert-warning py-2">
                  No item series has BOM enabled for {setup.site}, so there are no items to choose. Please select
                  another company, or enable BOM for the series on the Item Series page.
                </div>
              )}

              <form
                className="epp-vnd-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!setup.failed && !readOnly) save();
                }}
              >
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label">
                      Item Description<span className="text-danger ms-1">*</span>
                    </label>
                    <EppSearchSelect
                      value={form.itemCode}
                      current={itemOption}
                      search={(q) => api.searchItems("main", q)}
                      onChange={chooseItem}
                      placeholder="Type a code or name"
                      isDisabled={setup.failed || readOnly || saving || acting}
                      hasError={Boolean(errors.itemCode)}
                    />
                    {errors.itemCode && <div className="invalid-feedback d-block">{errors.itemCode}</div>}
                  </div>
                  <div className="col-md-6">
                    <VendorGrid
                      fields={[["descr", "Description", "text", null, true, "col-12"]]}
                      values={form}
                      setField={setField}
                      errors={errors}
                      disabled={setup.failed || readOnly || saving || acting}
                      sizes={setup.sizes}
                      idPrefix="epp-bsd"
                    />
                  </div>
                </div>
                <VendorGrid
                  fields={[
                    ...NUMBERS.map(([name, label, required]) => [
                      name,
                      label,
                      "number",
                      null,
                      Boolean(required),
                      "col-lg-3 col-md-6",
                    ]),
                    ["unit", "Unit", "select", units, true, "col-lg-3 col-md-6"],
                    ["active", "Active", "select", YES_NO, false, "col-lg-3 col-md-6"],
                    ["type", "Type", "select", setup.types, false, "col-lg-3 col-md-6"],
                    [
                      "base",
                      "Base",
                      "check",
                      null,
                      false,
                      "col-lg-3 col-md-6",
                      { disabled: Boolean(otherBase) && form.base !== "Y" },
                    ],
                  ]}
                  values={form}
                  setField={(name, value) =>
                    // Active and Type always have a value (clearing goes back to the first).
                    setField(name, value || { active: "Y", type: "B" }[name] || "")
                  }
                  errors={errors}
                  disabled={setup.failed || readOnly || saving || acting}
                  idPrefix="epp-bsd"
                />
                {errors.base && <div className="text-danger small mt-2">{errors.base}</div>}
                {otherBase && form.base !== "Y" && !errors.base && !readOnly && (
                  <div className="form-text">Base can&apos;t be ticked: {otherBase} is this item&apos;s base BOM.</div>
                )}
                {!readOnly && (
                  <div className="epp-vnd-form-actions">
                    <SaveButton onClick={save} isSubmitting={saving} disabled={busy || setup.failed}>
                      {bom ? "Update" : "Save"}
                    </SaveButton>
                    <CancelButton onClick={startNew} disabled={busy} />
                  </div>
                )}
              </form>

              {bom && (
                <EppTabs
                  tabs={[
                    { key: "items", label: "Item Details", count: current.length },
                    { key: "alts", label: "Alternative Items", count: data.alts.length },
                    { key: "prods", label: "By Products", count: data.prods.length },
                    main ? { key: "times", label: "Stage Details" } : { key: "days", label: "Operation Days" },
                    { key: "tests", label: "Intermediate Tests", count: data.tests.length },
                    ...(main ? [{ key: "maps", label: "Process Mapping", count: data.maps.length }] : []),
                  ]}
                  active={tab}
                  onChange={setTab}
                >
                  {panels[tab]()}
                </EppTabs>
              )}

              {main && bom && !readOnly && bom.status !== "Y" && (
                <>
                  {changed && errors.send && <div className="text-danger small text-center mt-3">{errors.send}</div>}
                  <div className="epp-vnd-form-actions">
                    <SaveButton
                      onClick={send}
                      isSubmitting={sending && acting}
                      disabled={busy || !current.length || (bom.status === "T" && bom.sent)}
                    >
                      Send For Authorization
                    </SaveButton>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {popup && bom && (
        <BomModal
          api={api}
          main={main}
          kind={popup}
          bom={bom}
          options={{
            reqTypes: setup.reqTypes,
            tests: setup.tests,
            activities: setup.activities || [],
            processes: setup.processes || [],
            templates: setup.templates || [],
            operations: operations.map((op) => ({ value: op, label: op })),
            lineItems: [...new Map(current.map((l) => [l.itemCode, l])).values()].map((l) => ({
              value: l.itemCode,
              label: `${l.itemCode} - ${l.descr}`,
            })),
          }}
          onClose={() => setPopup("")}
          onSaved={(saved) => {
            setData(saved);
            staleRows();
            setPopup("");
          }}
        />
      )}
    </>
  );
};

export default BomPage;
