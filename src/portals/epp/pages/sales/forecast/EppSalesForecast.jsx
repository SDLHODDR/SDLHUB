import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { getForecast, saveForecast, saveForecastQuantities, sendForecast } from "../../../services/eppForecastService";
import SfUploadModal from "./SfUploadModal";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "./salesForecast.css";

const TITLE = "Sales Forecast";
const EMPTY = { month: "", series: "", period: "" };
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", Y: "bg-success" };
const FAILED = { failed: true, list: [], months: [], periods: [], series: [], forecast: null, items: [] };
const BOM_NOTE = { N: "BOM not confirmed", "": "BOM not defined" };

const COLUMNS = [
  { field: "code", header: "Forecast No", sortable: true, className: "fw-semibold", style: { width: "130px" } },
  { field: "monthText", header: "Transaction Month", sortable: true, sortField: "month", style: { width: "170px" } },
  { field: "seriesLabel", header: "Item Series", sortable: true, sortField: "series" },
  { field: "period", header: "Period", sortable: true, style: { width: "100px" } },
  {
    field: "items",
    header: "Items",
    sortable: true,
    className: "text-end",
    alignHeader: "right",
    style: { width: "80px" },
  },
  {
    field: "statusText",
    header: "Status",
    sortable: true,
    style: { width: "170px" },
    body: (r) => <Badge text={r.statusText} className={STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

const qtyText = (v) => {
  const n = Number(v);
  return v === "" || v == null || !(n > 0) ? "" : String(n);
};
const qtyMap = (items) => Object.fromEntries((items || []).map((i) => [i.itemCode, qtyText(i.quantity)]));

/*
 * EPP > Sales > Transaction > Sales Forecast (old salesforecast.php): the quantity of each item of a series forecast
 * for a period, entered in a transaction month. Production Plan and MRP Calculation read the authorized forecasts of
 * a month. Opens on an empty form; Save makes the forecast, then its items take quantities (only items with a
 * confirmed BOM) by hand or by an uploaded CSV. Send For Authorization raises the "sf" task. Opened from that task
 * (`task`, PROG_URL salesforecast.php): read-only, Authorize / Reject on top.
 */
const EppSalesForecast = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getForecast response | FAILED
  const [form, setForm] = useState(EMPTY);
  const [qty, setQty] = useState({}); // itemCode -> quantity text
  const [errors, setErrors] = useState({});
  const [qtyErrors, setQtyErrors] = useState({});
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(""); // load | save | qty | send
  const [view, setView] = useState("form"); // form | table
  const [upload, setUpload] = useState(false);

  const show = (res) => {
    setData((p) => ({ ...p, ...res, list: res.list || p?.list || [] }));
    const f = res.forecast;
    setForm(f ? { month: f.month, series: f.series, period: f.period } : EMPTY);
    setQty(qtyMap(res.items));
    setErrors({});
    setQtyErrors({});
  };

  useEffect(() => {
    let live = true;
    getForecast(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (!live) return;
        const loaded = ok(res, "Unable to load the sales forecasts.");
        setData(loaded);
        const f = loaded.forecast;
        if (f) setForm({ month: f.month, series: f.series, period: f.period });
        setQty(qtyMap(loaded.items));
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the sales forecasts." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, [taskMode, task?.tranCode]);

  const list = useMemo(
    () =>
      (data?.list || []).map((r) => ({
        ...r,
        code: r.tranId,
        seriesLabel: r.seriesText ? `${r.series} - ${r.seriesText}` : r.series,
      })),
    [data],
  );
  const options = useMemo(
    () => list.map((r) => ({ value: r.tranId, label: `${r.tranId} - ${r.series} ${r.period} (${r.monthText})` })),
    [list],
  );
  const sorted = useMemo(() => lastChangedFirst(list), [list]);
  const record = data?.forecast || null;
  const items = useMemo(() => data?.items || [], [data]);
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!record || record.status === "N"));
  const saved = useMemo(() => qtyMap(items), [items]);
  const dirty = items.some((i) => i.canEdit && (qty[i.itemCode] || "") !== (saved[i.itemCode] || ""));
  const total = items.reduce((s, i) => s + (Number(qty[i.itemCode]) || 0), 0);
  const filled = items.filter((i) => Number(qty[i.itemCode]) > 0).length;
  const shown = useMemo(() => {
    const q = search.trim().toUpperCase();
    return q ? items.filter((i) => `${i.itemCode} ${i.descr}`.toUpperCase().includes(q)) : items;
  }, [items, search]);

  const reset = () => {
    setForm(EMPTY);
    setQty({});
    setErrors({});
    setQtyErrors({});
    setSearch("");
    setData((p) => ({ ...p, forecast: null, items: [] }));
  };

  const open = async (id) => {
    if (busy) return;
    if (!id) return reset();
    setBusy("load");
    setSearch("");
    try {
      show(ok(await getForecast(id, taskMode), "Unable to load the sales forecast."));
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the sales forecast." });
    } finally {
      setBusy("");
    }
  };

  // Runs a save action; true when it went through (its response shown).
  const run = async (name, call, fallback, onFieldErrors = setErrors) => {
    setBusy(name);
    try {
      const res = await call();
      const next = ok(res, fallback);
      notifySuccess(res.message);
      show(next);
      return true;
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) onFieldErrors(fe);
      else handleError(error, { context: TITLE, fallback });
      if (error?.status === 409 && error?.data?.data) show(error.data.data);
      return false;
    } finally {
      setBusy("");
    }
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value ?? "" }));
    setErrors((p) => ({ ...p, [name]: "", send: "" }));
  };

  const saveHeader = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.month) next.month = "Please select the transaction month.";
    if (!form.series) next.series = "Please select the item series.";
    if (!form.period) next.period = "Please select the period.";
    setErrors(next);
    if (Object.keys(next).length) return;
    await run("save", () => saveForecast({ id: record?.tranId || "", ...form }), "Unable to save the sales forecast.");
  };

  const saveQty = async () => {
    if (busy || !editable) return;
    const bad = {};
    items.forEach((i) => {
      const v = (qty[i.itemCode] || "").trim();
      if (i.canEdit && v && !/^\d{1,11}$/.test(v)) bad[i.itemCode] = "Whole number";
    });
    setQtyErrors(bad);
    if (Object.keys(bad).length) return;
    const quantities = Object.fromEntries(
      items.filter((i) => i.canEdit).map((i) => [i.itemCode, qty[i.itemCode] || ""]),
    );
    await run(
      "qty",
      () => saveForecastQuantities(record.tranId, quantities),
      "Unable to save the quantities.",
      (fe) => setQtyErrors(fe),
    );
  };

  const send = async () => {
    if (dirty) return setErrors({ send: "Please save the quantities first, then send." });
    const headerDirty = form.month !== record.month || form.series !== record.series || form.period !== record.period;
    if (headerDirty) return setErrors({ send: "Please update the changes first, then send." });
    const yes = await confirmAction(
      "Send for authorization?",
      `${record.tranId} - ${record.series} for ${record.period}: ${filled} item(s), ${total} in all.`,
    );
    if (yes) await run("send", () => sendForecast(record.tranId), "Unable to send for authorization.");
  };

  const openFromTable = (id) => {
    open(id);
    setView("form");
  };
  const toggleView = () => {
    if (busy) return;
    if (view === "table") reset();
    setView(view === "table" ? "form" : "table");
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? task.name || TITLE : screenName;
  const disabled = !editable || Boolean(busy);
  const seriesLocked = Boolean(record && record.items > 0);
  // The forecast's own month / period / series stay offered when they aren't in this year's lists (an older one).
  const withOwn = (opts, value, label) =>
    value && !opts.some((o) => o.value === value) ? [{ value, label: label || value }, ...opts] : opts;
  const monthOpts = withOwn(data.months || [], record?.month, record?.monthText);
  const periodOpts = withOwn(data.periods || [], record?.period);
  const seriesOpts = withOwn(
    data.series || [],
    record?.series,
    record?.seriesText ? `${record.series} - ${record.seriesText}` : "",
  );

  const itemColumns = [
    { field: "sr", header: "#", className: "text-center", style: { width: "55px" }, body: (r, o) => o.rowIndex + 1 },
    { field: "itemCode", header: "Item Code", style: { width: "120px" } },
    {
      field: "descr",
      header: "Item Description",
      body: (r) => (
        <>
          {r.descr}
          {!r.canEdit && <span className="epp-sf-bom ms-2">{BOM_NOTE[r.bom] ?? BOM_NOTE[""]}</span>}
        </>
      ),
    },
    { field: "unit", header: "Unit", style: { width: "80px" } },
    {
      field: "quantity",
      header: "Quantity",
      className: "text-end",
      alignHeader: "right",
      style: { width: "170px" },
      body: (r) =>
        editable && r.canEdit ? (
          <>
            <input
              type="text"
              inputMode="numeric"
              className={`form-control form-control-sm text-end${qtyErrors[r.itemCode] ? " is-invalid" : ""}`}
              value={qty[r.itemCode] || ""}
              maxLength={11}
              disabled={Boolean(busy)}
              aria-label={`Quantity of ${r.itemCode}`}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "");
                setQty((p) => ({ ...p, [r.itemCode]: v }));
                setQtyErrors((p) => ({ ...p, [r.itemCode]: "" }));
                setErrors((p) => ({ ...p, send: "" }));
              }}
            />
            {qtyErrors[r.itemCode] && <div className="text-danger small">{qtyErrors[r.itemCode]}</div>}
          </>
        ) : (
          qtyText(qty[r.itemCode] ?? r.quantity) || "-"
        ),
    },
  ];

  return (
    <>
      {busy && busy !== "save" && <SDLPageLoader />}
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
                  { text: entry?.module.name || "Sales" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: screenName },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            open(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All Sales Forecasts (${list.length})`
                : record
                  ? `${record.tranId} - ${record.series} for ${record.period}`
                  : "New Sales Forecast"}
              {view === "form" && record && (
                <Badge text={record.statusText} className={`ms-2 ${STATUS_BADGE[record.status] || "bg-secondary"}`} />
              )}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-ct-actions">
                <div className="epp-ct-picker">
                  <SDLReactSelect
                    value={record?.tranId || ""}
                    options={options}
                    onChange={(next) => next && (next !== record?.tranId || view === "table") && openFromTable(next)}
                    placeholder={`Sales forecasts (${list.length})`}
                    isClearable={false}
                    isDisabled={Boolean(busy) || data.failed}
                  />
                </div>
                <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
              </div>
            )}
          </div>

          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={sorted}
              columns={COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={openFromTable}
              disabled={Boolean(busy)}
              view={!data.canEdit}
            />
          )}

          {view === "form" && (
            <>
              {record?.changedOn && (
                <div className="epp-ct-changed">
                  <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                  {record.changedBy && (
                    <>
                      {" "}
                      by <b>{record.changedBy}</b>
                    </>
                  )}
                  {record.confOn && (
                    <>
                      {" "}
                      &middot; Authorized on <b>{record.confOn}</b>
                      {record.confBy && (
                        <>
                          {" "}
                          by <b>{record.confBy}</b>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
              {record && record.status !== "N" && !taskMode && (
                <div className="alert alert-info py-2">
                  {record.status === "T"
                    ? "Sent for authorization: it can't be changed now."
                    : "Authorized: Production Plan and MRP Calculation use it. It can't be changed."}
                </div>
              )}
              {editable && !(data.series || []).length && (
                <div className="alert alert-warning py-2">
                  {data.site} has no sellable item series, so a sales forecast can&apos;t be made here.
                </div>
              )}
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  saveHeader();
                }}
              >
                <VendorGrid
                  fields={[
                    ["month", "Transaction Month", "select", monthOpts, true, "col-lg-4 col-md-6"],
                    [
                      "series",
                      "Item Series",
                      "select",
                      seriesOpts,
                      true,
                      "col-lg-4 col-md-6",
                      { disabled: seriesLocked || disabled },
                    ],
                    ["period", "Period Code", "select", periodOpts, true, "col-lg-4 col-md-6"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={disabled}
                  idPrefix="epp-sf"
                />
                {seriesLocked && editable && (
                  <div className="form-text">The item series can&apos;t be changed once items have quantities.</div>
                )}
                {!taskMode && (
                  <div className="d-flex justify-content-center gap-2 mt-4">
                    {editable && (
                      <SaveButton
                        type="submit"
                        onClick={undefined}
                        isSubmitting={busy === "save"}
                        disabled={Boolean(busy)}
                      >
                        {record ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    <CancelButton onClick={reset} disabled={Boolean(busy)} />
                  </div>
                )}
              </form>

              {record && (
                <>
                  <EppRecordsTitle>
                    Sales Forecast Details ({record.status === "N" ? `${filled} of ${items.length}` : items.length})
                  </EppRecordsTitle>
                  <div className="epp-sf-toolbar">
                    <input
                      type="search"
                      className="form-control epp-sf-search"
                      placeholder="Search item code or description"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      aria-label="Search items"
                    />
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-primary ms-auto"
                        onClick={() => setUpload(true)}
                        disabled={Boolean(busy) || !items.some((i) => i.canEdit)}
                      >
                        <i className="ti ti-upload me-1" />
                        Upload
                      </button>
                    )}
                  </div>
                  {editable && items.some((i) => !i.canEdit) && (
                    <div className="form-text mb-2">
                      Items whose BOM isn&apos;t confirmed or defined (shaded) can&apos;t take a quantity.
                    </div>
                  )}
                  <SDLDataTable
                    key={search}
                    data={shown}
                    columns={itemColumns}
                    dataKey="itemCode"
                    tableStyle={{ width: "100%", tableLayout: "fixed" }}
                    rowClassName={(r) => (r.canEdit ? "" : r.bom === "N" ? "epp-sf-row-bomn" : "epp-sf-row-nobom")}
                    emptyMessage={search ? "No items match the search." : "No items in this series."}
                  />
                  <div className="epp-sf-total">
                    Total Quantity <b>{total}</b> ({filled} item{filled === 1 ? "" : "s"})
                  </div>

                  {errors.send && <div className="text-danger text-center small mt-3">{errors.send}</div>}
                  {editable && (
                    <div className="d-flex justify-content-center gap-2 mt-3">
                      <SaveButton onClick={saveQty} isSubmitting={busy === "qty"} disabled={Boolean(busy) || !dirty}>
                        Save Quantities
                      </SaveButton>
                      {record.items > 0 && (
                        <button type="button" className="btn btn-warning" onClick={send} disabled={Boolean(busy)}>
                          <i className="ti ti-send me-1" />
                          Send For Authorization
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {upload && record && (
        <SfUploadModal
          forecast={record}
          onClose={() => setUpload(false)}
          onSaved={(res) => {
            setUpload(false);
            show(res);
          }}
        />
      )}
    </>
  );
};

export default EppSalesForecast;
