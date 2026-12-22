import { useEffect, useState } from "react";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLInput from "../../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import Badge from "../../../../../shared/components/Badge";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { toISODate } from "../../../../../shared/utils/formatUtils";
import { getDevPortalList, openDevPortalReport } from "../../../services/eppDevPortalService";
import { DEV_STATUS_BADGE } from "./devPortalConstants";
import "../../../components/common/eppGetData.css";

const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

/*
 * List tab (old "List"): points by date range, type and status, or one Point No. Users see
 * their own points, administrators everyone's. Opens on this month's points.
 *   onOpen(id)  view a point
 */
const DevList = ({ options, onOpen }) => {
  const [filters, setFilters] = useState(() => ({ from: monthStart(), to: new Date(), type: "", status: "", pointNo: "" }));
  const [errors, setErrors] = useState({});
  // Applied filters (Get Data) and their result: {key, rows}; loading until key matches.
  const [query, setQuery] = useState(() => ({ ...filters, n: 0 }));
  const [result, setResult] = useState({ key: null, rows: [] });

  const queryKey = JSON.stringify({ ...query, from: toISODate(query.from), to: toISODate(query.to) });

  useEffect(() => {
    let active = true;
    getDevPortalList({
      from: toISODate(query.from),
      to: toISODate(query.to),
      type: query.type,
      status: query.status,
      pointNo: query.pointNo.trim(),
    })
      .then((res) => {
        if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to load the list."), { data: res });
        if (active) setResult({ key: queryKey, rows: res.data?.rows || [] });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
        else handleError(error, { context: "Load development list", fallback: "Unable to load the list." });
        setResult({ key: queryKey, rows: [] });
      });
    return () => {
      active = false;
    };
  }, [query, queryKey]);

  const loading = result.key !== queryKey;
  const [reporting, setReporting] = useState(false);

  // The report covers the points in the table: the filters of the last Get Data.
  const handleReport = async () => {
    if (reporting) return;
    setReporting(true);
    try {
      await openDevPortalReport({
        from: toISODate(query.from),
        to: toISODate(query.to),
        type: query.type,
        status: query.status,
        pointNo: query.pointNo.trim(),
      });
    } catch (error) {
      handleError(error, { context: "Development point report", fallback: "Unable to create the report." });
    } finally {
      setReporting(false);
    }
  };

  const setField = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleGet = () => {
    const pointNo = filters.pointNo.trim();
    const next = {};
    if (pointNo && !/^\d+$/.test(pointNo)) next.pointNo = "Point No must be a number.";
    if (!pointNo) {
      if (!filters.from) next.from = "Please select the from date.";
      if (!filters.to) next.to = "Please select the to date.";
      if (filters.from && filters.to && filters.from > filters.to) next.to = "To Date can't be before From Date.";
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    setQuery((prev) => ({ ...filters, n: prev.n + 1 }));
  };

  const columns = [
    { field: "id", header: "No", style: { width: "80px" } },
    { field: "date", header: "Date", style: { width: "120px", whiteSpace: "nowrap" } },
    { field: "type", header: "Type", style: { width: "90px" } },
    {
      field: "title",
      header: "Title",
      body: (row) => (
        <span className="epp-dev-title-cell" title={row.description || undefined}>
          {row.title}
        </span>
      ),
      style: { minWidth: "260px" },
    },
    { field: "user", header: "User", style: { width: "180px" } },
    {
      field: "statusText",
      header: "Status",
      body: (row) => <Badge text={row.statusText} className={DEV_STATUS_BADGE[row.status] || "bg-secondary"} />,
      style: { width: "110px" },
    },
    {
      header: "Action",
      alignHeader: "center",
      style: { width: "90px", textAlign: "center" },
      body: (row) => (
        <button
          type="button"
          className="btn btn-sm btn-outline-primary sdl-icon-btn"
          onClick={() => onOpen(row.id)}
          title={`View point ${row.id}`}
          aria-label={`View point ${row.id}`}
        >
          <i className="ti ti-eye" />
        </button>
      ),
    },
  ];

  const byPoint = Boolean(filters.pointNo.trim());

  return (
    <>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          handleGet();
        }}
      >
        <div className="row g-3 align-items-start">
          <div className="col-xl-2 col-md-4 col-sm-6">
            <label className="form-label">From Date</label>
            <SDLCalendar
              value={filters.from}
              onChange={(value) => setField("from", value)}
              maxDate={filters.to || undefined}
              allowAllDates
              showHolidays={false}
              disabled={byPoint}
              inputClassName={errors.from ? "is-invalid" : ""}
            />
            {errors.from && <div className="invalid-feedback d-block">{errors.from}</div>}
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <label className="form-label">To Date</label>
            <SDLCalendar
              value={filters.to}
              onChange={(value) => setField("to", value)}
              minDate={filters.from || undefined}
              allowAllDates
              showHolidays={false}
              disabled={byPoint}
              inputClassName={errors.to ? "is-invalid" : ""}
            />
            {errors.to && <div className="invalid-feedback d-block">{errors.to}</div>}
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <label className="form-label">Type</label>
            <SDLReactSelect
              value={filters.type}
              options={options.types}
              onChange={(value) => setField("type", value || "")}
              placeholder="All"
              isDisabled={byPoint}
            />
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <label className="form-label">Status</label>
            <SDLReactSelect
              value={filters.status}
              options={options.statuses}
              onChange={(value) => setField("status", value || "")}
              placeholder="All"
              isDisabled={byPoint}
            />
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6">
            <SDLInput
              id="epp-dev-point-no"
              label="Point No"
              value={filters.pointNo}
              inputMode="numeric"
              maxLength={10}
              onChange={(event) => setField("pointNo", event.target.value.replace(/\D/g, ""))}
              error={errors.pointNo}
              autoComplete="off"
            />
          </div>
          <div className="col-xl-2 col-md-4 col-sm-6 epp-dev-get">
            <SaveButton className="epp-get-btn" type="submit" onClick={undefined} isSubmitting={loading}>
              Get Data
            </SaveButton>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleReport}
              disabled={loading || reporting || !result.rows.length}
              title={result.rows.length ? "PDF report of the points listed below" : "Get data first"}
            >
              {reporting ? (
                <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
              ) : (
                <i className="ti ti-file-type-pdf me-1" />
              )}
              Report
            </button>
          </div>
        </div>
        {byPoint && <div className="epp-dev-count mt-2">Searching by Point No; the other filters are ignored.</div>}
      </form>

      <div className="epp-dev-log">
        {loading ? (
          <SDLPageLoader />
        ) : (
          <SDLDataTable
            data={result.rows}
            columns={columns}
            paginator={result.rows.length > 10}
            rows={10}
            tableStyle={{ minWidth: "860px" }}
            emptyMessage="Data not found."
          />
        )}
      </div>
    </>
  );
};

export default DevList;
