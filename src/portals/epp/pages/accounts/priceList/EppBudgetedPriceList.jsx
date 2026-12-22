import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { handleError } from "../../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { getPriceListSetup, getPriceListView, saveBudgetedPriceList } from "../../../services/eppAccountsService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import PlHeader from "./PlHeader";
import { showDate } from "./plUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const EMPTY = { itemSer: "", effFrom: "", effTo: "" };

/*
 * EPP > Accounts > Masters > Budgeted Price List (old budgeted_price_list.php). Pick (or add) the budgeted
 * list, then an item series and the period and Get Data: the series' items with their rate for that
 * period. Save: each item with a rate gets that rate for the period (replacing its earlier budgeted
 * rate); an item left empty is not changed.
 */
const EppBudgetedPriceList = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { lists, itemSeries, sizes }
  const [list, setList] = useState("");
  const [f, setF] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [rows, setRows] = useState(null);
  const [rates, setRates] = useState({});
  const [shownFor, setShownFor] = useState(null);
  const [busy, setBusy] = useState("");
  const [box, setBox] = useState(null);

  useEffect(() => {
    let active = true;
    getPriceListSetup("budgeted")
      .then((res) => active && setSetup(ok(res, "Unable to load the price lists.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Budgeted Price List", fallback: "Unable to load the price lists." });
        setSetup({ lists: [], itemSeries: [], sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const pageTitle = entry?.screen.name || "Budgeted Price List";
  if (setup === null) return <SDLPageLoader />;

  const saved = Boolean(setup.lists.find((l) => l.value === list)?.saved);
  const setField = (name, value) => {
    setF((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };
  const showErrors = (next) => {
    setErrors(next);
    setTimeout(() => focusFirstInvalid(box), 0);
  };

  const load = async (filters) => {
    const res = await getPriceListView("budgeted", "budget", { list, ...filters });
    const data = ok(res, "Unable to load the items.").rows;
    setRows(data);
    setRates(Object.fromEntries(data.map((r) => [r.itemCode, r.rate === "" ? "" : Number(r.rate).toFixed(3)])));
    setShownFor({ ...filters });
  };

  const getData = async () => {
    const next = {};
    if (!f.itemSer) next.itemSer = "Please select the item series.";
    if (!f.effFrom) next.effFrom = "Please enter the effective from date.";
    if (!f.effTo) next.effTo = "Please enter the effective to date.";
    else if (f.effFrom && f.effTo < f.effFrom) next.effTo = "Effective to can't be before effective from.";
    if (Object.keys(next).length) return showErrors(next);
    setBusy("get");
    try {
      await load(f);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) showErrors(fe);
      else handleError(error, { context: "Get data", fallback: "Unable to load the items." });
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    const next = {};
    const send = {};
    Object.entries(rates).forEach(([code, v]) => {
      const t = String(v).trim();
      if (!t || Number(t) === 0) return;
      if (!/^\d+(\.\d+)?$/.test(t)) next[code] = "Rate must be a number.";
      else send[code] = t;
    });
    if (Object.keys(next).length) return showErrors(next);
    if (!Object.keys(send).length) return showErrors({ form: "Please enter the rate of at least one item." });
    setBusy("save");
    try {
      const res = await saveBudgetedPriceList(list, shownFor.itemSer, shownFor.effFrom, shownFor.effTo, send);
      ok(res, "Unable to save.");
      notifySuccess(res.message);
      await load(shownFor);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) showErrors(fe);
      else handleError(error, { context: "Save budgeted rates", fallback: "Unable to save." });
    } finally {
      setBusy("");
    }
  };

  const dateField = (name, label) => (
    <div className="col-xl-2 col-md-3 col-sm-6">
      <label className="form-label">
        {label}
        <span className="text-danger ms-1">*</span>
      </label>
      <SDLCalendar
        value={isoToDate(f[name])}
        onChange={(d) => setField(name, d ? toISODate(d) : "")}
        allowAllDates
        showHolidays={false}
        disabled={Boolean(busy)}
        inputClassName={errors[name] ? "is-invalid" : ""}
      />
      {errors[name] && <div className="invalid-feedback d-block">{errors[name]}</div>}
    </div>
  );

  const columns = [
    { header: "#", style: { width: "60px" }, body: (_r, o) => o.rowIndex + 1 },
    { field: "itemCode", header: "Item Code", sortable: true, style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Item Description", sortable: true },
    { field: "unit", header: "Unit", style: { width: "80px" } },
    {
      header: "Rate",
      style: { width: "170px" },
      className: "text-end",
      body: (r) => (
        <>
          <input
            type="text"
            inputMode="decimal"
            className={`form-control epp-pl-rate-input${r.error ? " is-invalid" : ""}`}
            value={r.input}
            maxLength={15}
            onChange={(e) => {
              const v = e.target.value;
              setRates((prev) => ({ ...prev, [r.itemCode]: v }));
              setErrors((prev) => ({ ...prev, [r.itemCode]: "", form: "" }));
            }}
            disabled={Boolean(busy)}
            aria-label={`Rate of ${r.itemCode}`}
          />
          {r.error && <div className="invalid-feedback d-block">{r.error}</div>}
        </>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Accounts" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          {!setup.failed && (
            <PlHeader
              kind="budgeted"
              lists={setup.lists}
              sizes={setup.sizes}
              value={list}
              onPick={(code) => {
                setList(code);
                setRows(null);
                setShownFor(null);
              }}
              onSaved={({ code, lists }) => {
                setSetup((prev) => ({ ...prev, lists }));
                setList(code);
              }}
            />
          )}

          {saved && (
            <div ref={setBox}>
              <h6 className="epp-ct-list-title mt-4">Budgeted Rates</h6>
              <div className="row g-3 epp-pl-filters">
                <div className="col-xl-4 col-md-6">
                  <label className="form-label">
                    Item Series<span className="text-danger ms-1">*</span>
                  </label>
                  <SDLReactSelect
                    value={f.itemSer}
                    options={setup.itemSeries}
                    onChange={(v) => setField("itemSer", v || "")}
                    hasError={Boolean(errors.itemSer)}
                    isDisabled={Boolean(busy)}
                  />
                  {errors.itemSer && <div className="invalid-feedback d-block">{errors.itemSer}</div>}
                </div>
                {dateField("effFrom", "Effective From")}
                {dateField("effTo", "Effective To")}
                <div className="col-auto">
                  <button type="button" className="btn btn-primary" onClick={getData} disabled={Boolean(busy)}>
                    {busy === "get" ? "Processing..." : "Get Data"}
                  </button>
                </div>
              </div>

              {rows !== null && (
                <>
                  <div className="epp-pl-grid-actions">
                    <div className="small text-muted">
                      {rows.length} item{rows.length === 1 ? "" : "s"} of {shownFor.itemSer}, {showDate(shownFor.effFrom)} to{" "}
                      {showDate(shownFor.effTo)}. Saving an item&apos;s rate replaces its earlier budgeted rate; empty rates are
                      not changed.
                    </div>
                  </div>
                  <SDLDataTable
                    // The rows hold the typed rate and its error, so typing re-renders them.
                    data={rows.map((r) => ({ ...r, input: rates[r.itemCode] ?? "", error: errors[r.itemCode] || "" }))}
                    columns={columns}
                    dataKey="itemCode"
                    rows={50}
                    tableStyle={{ minWidth: "760px" }}
                    emptyMessage="No items in this series."
                  />
                  {errors.form && <div className="invalid-feedback d-block">{errors.form}</div>}
                  {rows.length > 0 && (
                    <div className="epp-vnd-form-actions">
                      <SaveButton onClick={save} isSubmitting={busy === "save"} disabled={Boolean(busy) && busy !== "save"} />
                      <CancelButton
                        onClick={() => {
                          setRows(null);
                          setShownFor(null);
                          setErrors({});
                        }}
                        disabled={Boolean(busy)}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppBudgetedPriceList;
