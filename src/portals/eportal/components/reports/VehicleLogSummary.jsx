import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import ExportExcelButton from "../../../../shared/components/buttons/ExportExcelButton";
import Badge from "../../../../shared/components/Badge";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { isoToDate, toISODate } from "../../../../shared/utils/formatUtils";
import {
  exportVehicleLogSummary,
  getVehicleLogOptions,
  getVehicleLogSummary,
} from "../../services/vehicleLogService";
import EportalPageLoader from "../loader/EportalPageLoader";
import "../../assets/css/wideContentPages.css";
import "./vehicleLogSummary.css";

const TITLE = "Vehicle Log Summary";
const LOAD_FAILED = "Unable to load the vehicle log summary.";
const EXPORT_FAILED = "Unable to export the vehicle log summary.";
const ALL_CARS = { value: "", label: "All Cars" };
const JUMP_DEFAULT = 500; // used until the server sends its default
const JUMP_MIN = 50;
const JUMP_MAX = 5000;
const MAX_DAYS = 366;

const todayISO = () => toISODate(new Date());
const monthStartISO = () => {
  const d = new Date();
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
};

const km = (n) => (n === null || n === undefined ? "-" : Number(n).toLocaleString("en-IN"));

const defaultFilters = (jump = JUMP_DEFAULT) => ({ from: monthStartISO(), to: todayISO(), car: "", jump: String(jump) });

/** Inline errors of the filters ({} when they are fine). Same rules as the API. */
const validate = (f) => {
  const errors = {};
  if (!f.from) errors.from = "Please select the From Date.";
  if (!f.to) errors.to = "Please select the To Date.";
  if (f.from && f.to && f.from > f.to) errors.to = "To Date cannot be before From Date.";
  if (f.from && f.to && f.from <= f.to) {
    const days = Math.round((isoToDate(f.to) - isoToDate(f.from)) / 86400000) + 1;
    if (days > MAX_DAYS) errors.to = `Please choose at most ${MAX_DAYS} days.`;
  }
  const jump = Number(f.jump);
  if (!/^\d+$/.test(f.jump) || jump < JUMP_MIN || jump > JUMP_MAX) {
    errors.jump = `Enter a number from ${JUMP_MIN} to ${JUMP_MAX}.`;
  }
  return errors;
};

const CheckBadge = ({ check, jump }) => {
  if (check === "lower") return <Badge text="Lower than previous" className="bg-danger" />;
  if (check === "jump") return <Badge text={`Jump > ${jump} km/day`} className="bg-warning text-dark" />;
  return null;
};

/*
 * ePortal > Reports > Vehicle Log Summary: km run by each car in a date range, from the
 * drivers' readings (vehicle.html), with checks: a reading lower than the previous one, or
 * more km per day since the previous reading than the limit (e.g. a mistyped digit). Readings
 * with a check are left out of the km run. Click a car for its readings.
 */
const VehicleLogSummary = () => {
  const [options, setOptions] = useState(null); // { cars, jumpKmPerDay }, null while loading
  const [filters, setFilters] = useState(defaultFilters);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null); // the loaded report
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [selectedCar, setSelectedCar] = useState("");
  const [onlyChecks, setOnlyChecks] = useState(false);
  const formRef = useRef(null);
  const controllerRef = useRef(null);

  const portalHome = `/${getPortalFromPath(window.location.pathname).key}/dashboard`;

  const load = useCallback(async (f) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    try {
      const res = await getVehicleLogSummary(f, controller.signal);
      if (!res?.status) throw new Error(res?.message || LOAD_FAILED);
      setResult({ ...res.data, car: f.car });
      // Keep the chosen car when it is still in the list.
      setSelectedCar((current) => (res.data.cars.some((c) => c.carId === current) ? current : ""));
    } catch (error) {
      if (controller.signal.aborted || error?.cancelled) return;
      if (error?.status === 403) {
        setAccessError(error.data?.message || "You do not have access to this report.");
      } else if (error?.status === 400 && error.data?.errors) {
        setErrors(error.data.errors);
        focusFirstInvalid(formRef.current);
      } else {
        handleError(error, { context: TITLE, fallback: LOAD_FAILED });
      }
      setResult(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  // Options, then this month's report.
  useEffect(() => {
    let active = true;
    getVehicleLogOptions()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || LOAD_FAILED);
        if (!active) return;
        const start = defaultFilters(res.data.jumpKmPerDay || JUMP_DEFAULT);
        setOptions(res.data);
        setFilters(start);
        load(start);
      })
      .catch((error) => {
        if (!active) return;
        if (error?.status === 403) {
          setAccessError(error.data?.message || "You do not have access to this report.");
        } else {
          handleError(error, { context: TITLE, fallback: LOAD_FAILED });
        }
        setOptions({ cars: [], jumpKmPerDay: JUMP_DEFAULT });
      });
    return () => {
      active = false;
      controllerRef.current?.abort();
    };
  }, [load]);

  const carOptions = useMemo(() => [ALL_CARS, ...(options?.cars || [])], [options]);

  const setField = (name, value) => {
    setFilters((current) => ({ ...current, [name]: value }));
    setErrors((current) => (current[name] ? { ...current, [name]: "" } : current));
  };

  const showData = () => {
    const found = validate(filters);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      focusFirstInvalid(formRef.current);
      return;
    }
    load(filters);
  };

  const reset = () => {
    const start = defaultFilters(options?.jumpKmPerDay || JUMP_DEFAULT);
    setFilters(start);
    setErrors({});
    setOnlyChecks(false);
    load(start);
  };

  const doExport = async () => {
    // The file is for the report on screen (its filters), not for edited, unloaded filters.
    if (!result) return;
    setExporting(true);
    try {
      await exportVehicleLogSummary({ from: result.from, to: result.to, car: result.car, jump: String(result.jumpKmPerDay) });
    } catch (error) {
      handleError(error, { context: TITLE, fallback: EXPORT_FAILED });
    } finally {
      setExporting(false);
    }
  };

  /* ---------------- report data ---------------- */
  const cars = useMemo(() => result?.cars || [], [result]);
  const readings = useMemo(() => result?.readings || [], [result]);
  const jump = result?.jumpKmPerDay || JUMP_DEFAULT;

  const totals = useMemo(() => {
    const used = cars.filter((c) => c.entries > 0);
    return {
      km: cars.reduce((sum, c) => sum + c.km, 0),
      carsUsed: used.length,
      carsListed: cars.length,
      entries: cars.reduce((sum, c) => sum + c.entries, 0),
      checks: cars.reduce((sum, c) => sum + c.lower + c.jumps, 0),
    };
  }, [cars]);

  const car = cars.find((c) => c.carId === selectedCar) || null;
  const carReadings = useMemo(() => {
    const list = readings.filter((r) => r.carId === selectedCar);
    // Latest first on screen (the server sends them in time order for the km).
    const ordered = [...list].reverse();
    return onlyChecks ? ordered.filter((r) => r.check) : ordered;
  }, [readings, selectedCar, onlyChecks]);

  const summaryColumns = [
    {
      field: "carNo",
      header: "Car",
      sortable: true,
      body: (c) => (
        <div className="vls-car">
          <span className="vls-car-no">{c.carNo}</span>
          <span className="vls-car-meta">
            {[c.carType, c.fuel].filter(Boolean).join(" · ")}
            {!c.active && " · inactive"}
          </span>
        </div>
      ),
    },
    { field: "opening", header: "Opening", sortable: true, className: "text-end", body: (c) => km(c.opening) },
    { field: "closing", header: "Closing", sortable: true, className: "text-end", body: (c) => km(c.closing) },
    {
      field: "km",
      header: "Km Run",
      sortable: true,
      className: "text-end",
      body: (c) => <span className="fw-semibold">{c.entries ? km(c.km) : "-"}</span>,
    },
    { field: "entries", header: "Entries", sortable: true, className: "text-end" },
    { field: "daysUsed", header: "Days Used", sortable: true, className: "text-end" },
    {
      field: "drivers",
      header: "Drivers",
      body: (c) => (c.drivers.length ? c.drivers.join(", ") : "-"),
    },
    {
      header: "Checks",
      body: (c) => {
        if (!c.entries) return <span className="text-muted">No readings</span>;
        if (!c.lower && !c.jumps) return <span className="vls-ok"><i className="ti ti-circle-check" aria-hidden="true" /> OK</span>;
        return (
          <div className="d-flex flex-wrap gap-1">
            {c.lower > 0 && <Badge text={`${c.lower} lower`} className="bg-danger" />}
            {c.jumps > 0 && <Badge text={`${c.jumps} jump${c.jumps > 1 ? "s" : ""}`} className="bg-warning text-dark" />}
          </div>
        );
      },
    },
    { field: "lastOn", header: "Last Entry", body: (c) => c.lastOn || "-" },
  ];

  const readingColumns = [
    { field: "date", header: "Date", body: (r) => r.date },
    { field: "time", header: "Time" },
    { field: "driver", header: "Driver", body: (r) => r.driver || "-" },
    { field: "reading", header: "Reading", className: "text-end", body: (r) => km(r.reading) },
    {
      field: "km",
      header: "Km",
      className: "text-end",
      body: (r) => (
        <span title={r.prevReading !== null ? `Previous ${km(r.prevReading)} on ${r.prevOn}` : "First reading of this car"}>
          {r.km === null ? "-" : km(r.km)}
        </span>
      ),
    },
    { header: "Check", body: (r) => <CheckBadge check={r.check} jump={jump} /> },
  ];

  const busy = !options || loading || exporting;

  if (accessError) {
    return (
      <>
        <div className="page-header">
          <div className="page-title"><h4>{TITLE}</h4></div>
          <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "Reports" }, { text: TITLE }]} />
        </div>
        <div className="card eportal-wide-card">
          <div className="card-body text-danger">{accessError}</div>
        </div>
      </>
    );
  }

  return (
    <>
      {busy && <EportalPageLoader />}
      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>{TITLE}</h4>
          </div>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "Reports" }, { text: TITLE }]} />
      </div>

      <div className="card eportal-wide-card vehicle-log-summary">
        <div className="card-body">
          <div className="row g-3 align-items-start" ref={formRef}>
            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">
                From Date <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                name="fromDate"
                value={isoToDate(filters.from)}
                onChange={(d) => setField("from", toISODate(d) || "")}
                className={`datepickers customdatePics ${errors.from ? "p-invalid" : ""}`}
                allowAllDates
                maxDate={new Date()}
              />
              {errors.from && <div className="invalid-feedback d-block">{errors.from}</div>}
            </div>
            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label">
                To Date <span className="text-danger">*</span>
              </label>
              <SDLCalendar
                name="toDate"
                value={isoToDate(filters.to)}
                onChange={(d) => setField("to", toISODate(d) || "")}
                className={`datepickers customdatePics ${errors.to ? "p-invalid" : ""}`}
                allowAllDates
                minDate={filters.from ? isoToDate(filters.from) : undefined}
                maxDate={new Date()}
              />
              {errors.to && <div className="invalid-feedback d-block">{errors.to}</div>}
            </div>
            <div className="col-12 col-sm-6 col-lg-3">
              <label className="form-label">Car</label>
              <SDLReactSelect
                value={filters.car}
                options={carOptions}
                onChange={(v) => setField("car", v || "")}
                placeholder="All Cars"
                isDisabled={busy}
              />
              {errors.car && <div className="invalid-feedback d-block">{errors.car}</div>}
            </div>
            <div className="col-12 col-sm-6 col-lg-2">
              <label className="form-label" htmlFor="vls-jump">
                Jump check (km/day) <span className="text-danger">*</span>
              </label>
              <input
                id="vls-jump"
                type="text"
                inputMode="numeric"
                maxLength={4}
                className={`form-control ${errors.jump ? "is-invalid" : ""}`}
                value={filters.jump}
                onChange={(e) => setField("jump", e.target.value.replace(/\D/g, ""))}
                title="Flag a reading when the car ran more than this many km per day since the previous reading"
              />
              {errors.jump && <div className="invalid-feedback d-block">{errors.jump}</div>}
            </div>
            <div className="col-12 col-lg-3 d-flex flex-wrap gap-2 vls-actions">
              <button type="button" className="btn btn-primary text-nowrap" onClick={showData} disabled={busy}>
                Show Data
              </button>
              <button type="button" className="btn btn-light text-nowrap" onClick={reset} disabled={busy}>
                Reset
              </button>
              <ExportExcelButton onClick={doExport} busy={exporting} disabled={busy || !result} />
            </div>
          </div>

          {result && (
            <>
              <div className="vls-kpis">
                <div className="vls-kpi">
                  <span className="vls-kpi-label">Km run</span>
                  <span className="vls-kpi-value">{km(totals.km)}</span>
                </div>
                <div className="vls-kpi">
                  <span className="vls-kpi-label">Cars used</span>
                  <span className="vls-kpi-value">
                    {totals.carsUsed}
                    <small> of {totals.carsListed}</small>
                  </span>
                </div>
                <div className="vls-kpi">
                  <span className="vls-kpi-label">Readings</span>
                  <span className="vls-kpi-value">{km(totals.entries)}</span>
                </div>
                <div className={`vls-kpi ${totals.checks ? "vls-kpi--warn" : ""}`}>
                  <span className="vls-kpi-label">Readings to check</span>
                  <span className="vls-kpi-value">{totals.checks}</span>
                </div>
              </div>

              <div className="mt-3">
                <SDLDataTable
                  data={cars}
                  columns={summaryColumns}
                  dataKey="carId"
                  emptyMessage="No cars found"
                  tableStyle={{ minWidth: "1000px" }}
                  removableSort
                  onRowClick={(e) => setSelectedCar((cur) => (cur === e.data.carId ? "" : e.data.carId))}
                  rowClassName={(c) => (c.carId === selectedCar ? "vls-row-selected" : "")}
                />
                <p className="vls-note">
                  Km run counts from each car&apos;s last reading before the From Date. Readings flagged
                  &quot;lower&quot; or &quot;jump&quot; are left out of the km run. The same reading entered
                  twice (before and after a trip) is normal. Click a car to see its readings.
                </p>
              </div>

              {car && (
                <div className="vls-detail">
                  <div className="d-flex flex-wrap align-items-center gap-3 mb-2">
                    <h6 className="mb-0 me-auto">
                      <i className="ti ti-car me-1 text-primary" aria-hidden="true" />
                      Readings: {car.carNo}
                      {car.carType && <span className="text-muted fw-normal"> ({car.carType})</span>}
                    </h6>
                    <div className="form-check form-switch mb-0">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        role="switch"
                        id="vls-only-checks"
                        checked={onlyChecks}
                        onChange={(e) => setOnlyChecks(e.target.checked)}
                      />
                      <label className="form-check-label" htmlFor="vls-only-checks">
                        Only readings to check
                      </label>
                    </div>
                    <button type="button" className="btn btn-sm btn-light" onClick={() => setSelectedCar("")}>
                      Close
                    </button>
                  </div>
                  <SDLDataTable
                    data={carReadings}
                    columns={readingColumns}
                    dataKey="id"
                    emptyMessage={onlyChecks ? "No readings to check" : "No readings"}
                    tableStyle={{ minWidth: "700px" }}
                    rowClassName={(r) => (r.check ? `vls-row-${r.check}` : "")}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default VehicleLogSummary;
