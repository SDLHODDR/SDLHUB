import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { DateField, SelectField } from "../../attendance/AttendanceFields";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { getShiprocketRemit, uploadShiprocketRemit } from "../../../services/eppRemittanceService";
import EppPageHeader from "../../../components/common/EppPageHeader";
import "../../../components/common/eppPickerLayout.css";
import "../../../components/common/eppGetData.css";
import "../../vendor/common/vendorMaster.css";
import "./remittance.css";

const MAX_MB = 5;
const ALL = "All";
const num = { className: "text-end", alignHeader: "right" };
const day = (s) => (s ? formatDashDate(s) : "");

/* The report rows with a total row after each UTR (old page). */
const withTotals = (rows) => {
  const out = [];
  let utr = null;
  let val = 0;
  let inv = 0;
  const close = () => {
    if (utr !== null) out.push({ id: `total-${utr}`, total: true, utr, orderValue: val, invoiceTotal: inv });
  };
  rows.forEach((r) => {
    if (r.utr !== utr) {
      close();
      utr = r.utr;
      val = 0;
      inv = 0;
    }
    val += Number(r.orderValue) || 0;
    inv += Number(r.invoiceTotal) || 0;
    out.push(r);
  });
  close();
  return out;
};

const csvCell = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const columns = [
  {
    header: "Order ID",
    body: (r) => (r.total ? null : r.tranNo || <span title="No web order found for this order id">{r.orderId}</span>),
    style: { width: "12%" },
  },
  { header: "AWB No", body: (r) => (r.total ? null : r.awb), style: { width: "10%" } },
  { header: "Delivery Date", body: (r) => (r.total ? null : day(r.delivered)), style: { width: "9%" } },
  { header: "Shipment Date", body: (r) => (r.total ? null : day(r.shipped)), style: { width: "9%" } },
  {
    header: "Courier",
    body: (r) => (r.total ? <b>Total for {r.utr || "(no UTR)"}</b> : r.courier),
    style: { width: "12%" },
  },
  {
    header: "Order Value",
    body: (r) => (r.total ? <b>{money(r.orderValue)}</b> : money(r.orderValue)),
    style: { width: "9%" },
    ...num,
  },
  { header: "Remittance Date", body: (r) => (r.total ? null : day(r.remitted)), style: { width: "9%" } },
  { header: "UTR", body: (r) => (r.total ? null : r.utr), style: { width: "11%" } },
  {
    header: "Invoice No.",
    body: (r) => (r.total ? null : r.found ? r.invoices : <span className="text-danger">Not found</span>),
    style: { width: "11%" },
  },
  {
    header: "Invoice Amount",
    body: (r) => (r.total ? <b>{money(r.invoiceTotal)}</b> : money(r.invoiceTotal)),
    style: { width: "9%" },
    ...num,
  },
];

/*
 * Sales > Transaction > Shiprocket Remittance (old remmitance_shiprocket_upld.php). EPP administrators upload the
 * Shiprocket remittance CSV; everyone sees the remittances of a date range (one UTR or all) against the web orders'
 * invoices: a row whose order value and invoice total differ by more than 1 (or whose order isn't found) is marked,
 * with a total row per UTR, and the report can be saved as CSV.
 */
const EppShiprocketRemit = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [filters, setFilters] = useState({ from: "", to: "", utr: ALL });
  const [errors, setErrors] = useState({});
  const [utrs, setUtrs] = useState([]);
  const [rows, setRows] = useState(null); // null: Get Data not pressed yet
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);
  const utrSeq = useRef(0);

  useEffect(() => {
    let live = true;
    getShiprocketRemit()
      .then((res) => {
        if (!live) return;
        const d = ok(res, "Unable to load the page.");
        setSetup(d);
        setFilters({ from: d.from, to: d.to, utr: ALL });
        setUtrs(d.utrs || []);
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Shiprocket Remittance", fallback: "Unable to load the page." });
        setSetup({ failed: true });
      });
    return () => {
      live = false;
    };
  }, []);

  // The UTR list follows the dates (old page); the latest request wins.
  const loadUtrs = (from, to) => {
    const mine = ++utrSeq.current;
    if (!from || !to || from > to) {
      setUtrs([]);
      return;
    }
    getShiprocketRemit("utrs", { from, to })
      .then((res) => mine === utrSeq.current && setUtrs(ok(res, "Unable to load the UTRs.")))
      .catch((error) => {
        if (mine === utrSeq.current && !error?.cancelled) setUtrs([]);
      });
  };

  const setField = (k, v) => {
    const next = { ...filters, [k]: v, ...(k !== "utr" ? { utr: ALL } : {}) };
    setFilters(next);
    setErrors((e) => ({ ...e, [k]: "" }));
    if (k !== "utr") loadUtrs(next.from, next.to);
  };

  const getData = async () => {
    const e = {};
    if (!filters.from) e.from = "Please choose the From Date.";
    if (!filters.to) e.to = "Please choose the To Date.";
    else if (filters.from && filters.from > filters.to) e.to = "The To Date can't be before the From Date.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    try {
      const params = { from: filters.from, to: filters.to, ...(filters.utr !== ALL ? { utr: filters.utr } : {}) };
      setRows(ok(await getShiprocketRemit("rows", params), "Unable to load the remittances."));
      setSearch("");
    } catch (error) {
      handleError(error, { context: "Shiprocket Remittance", fallback: "Unable to load the remittances." });
    } finally {
      setLoading(false);
    }
  };

  const upload = async () => {
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      notifyError("Only CSV files can be uploaded.");
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      notifyError(`The file is larger than ${MAX_MB} MB; please split it.`);
      return;
    }
    setUploading(true);
    try {
      const res = await uploadShiprocketRemit(file.name, await file.text());
      setResult(ok(res, "Unable to upload the file."));
      notifySuccess(res?.message || "Uploaded.");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      loadUtrs(filters.from, filters.to); // new UTRs
    } catch (error) {
      handleError(error, { context: "Shiprocket Remittance", fallback: "Unable to upload the file." });
    } finally {
      setUploading(false);
    }
  };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? (rows || []).filter((r) =>
          [r.tranNo, r.orderId, r.awb, r.courier, r.utr, r.invoices, day(r.remitted)]
            .join(" ")
            .toLowerCase()
            .includes(q),
        )
      : rows || [];
    return withTotals(list);
  }, [rows, search]);

  const exportCsv = () => {
    const head = [
      "Order ID",
      "AWB No",
      "Delivery Date",
      "Shipment Date",
      "Courier",
      "Order Value",
      "Remittance Date",
      "UTR",
      "Invoice No.",
      "Invoice Amount",
    ];
    const lines = shown.map((r) =>
      r.total
        ? ["", "", "", "", `Total for ${r.utr}`, r.orderValue.toFixed(2), "", "", "", r.invoiceTotal.toFixed(2)]
        : [
            r.tranNo || r.orderId,
            r.awb,
            day(r.delivered),
            day(r.shipped),
            r.courier,
            r.orderValue,
            day(r.remitted),
            r.utr,
            r.found ? r.invoices : "Not found",
            r.invoiceTotal,
          ],
    );
    const text = [head, ...lines].map((l) => l.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([`\ufeff${text}\r\n`], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `shiprocket_remittance_${filters.from}_${filters.to}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const pageTitle = entry?.screen.name || "Shiprocket Remittance";
  if (setup === null) return <SDLPageLoader />;
  const marked = (rows || []).filter((r) => r.differs).length;
  const utrOptions = [{ value: ALL, label: "All" }, ...utrs];

  return (
    <>
      <EppPageHeader title={pageTitle} />

      <div className="card">
        <div className="card-body">
          {setup.canUpload && !setup.failed && (
            <>
              <div className="epp-bdr-upload">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="form-control"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] || null);
                    setResult(null);
                  }}
                  disabled={uploading}
                  aria-label="Shiprocket remittance CSV file"
                />
                <button
                  type="button"
                  className="btn btn-primary epp-get-btn"
                  onClick={upload}
                  disabled={!file || uploading}
                >
                  {uploading ? "Uploading..." : "Upload"}
                </button>
                <span className="form-text">
                  The Shiprocket remittance CSV: CRF ID, AWB, Delivered Date, Shipped Date, Order ID, Courier, Order
                  Value, Channel, Remittance Date, UTR, Total Adjusted Amount, Linked CRF IDs, File. A CRF ID uploaded
                  again replaces its earlier rows.
                </span>
              </div>
              {result && (
                <div className="alert alert-info epp-bdr-result">
                  <b>{result.saved}</b> row(s) saved for {result.crfIds} CRF id(s).
                  {result.skipped.length > 0 && (
                    <div>
                      Skipped:{" "}
                      {result.skipped
                        .slice(0, 10)
                        .map((s) => `line ${s.line} (${s.reason})`)
                        .join("; ")}
                      {result.skipped.length > 10 && ` and ${result.skipped.length - 10} more`}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          <div className="row g-3 align-items-end epp-spr-filters">
            <div className="col-lg-3 col-md-6">
              <DateField
                label="From Date"
                required
                value={filters.from}
                onChange={(v) => setField("from", v)}
                error={errors.from}
                disabled={loading || setup.failed}
              />
            </div>
            <div className="col-lg-3 col-md-6">
              <DateField
                label="To Date"
                required
                value={filters.to}
                onChange={(v) => setField("to", v)}
                error={errors.to}
                disabled={loading || setup.failed}
              />
            </div>
            <div className="col-lg-3 col-md-6">
              <SelectField
                label="UTR"
                required
                value={filters.utr}
                options={utrOptions}
                onChange={(v) => setField("utr", v || ALL)}
                disabled={loading || setup.failed}
              />
            </div>
            <div className="col-lg-3 col-md-6">
              <button
                type="button"
                className="btn btn-primary epp-get-btn"
                onClick={getData}
                disabled={loading || setup.failed}
              >
                Get Data
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-4 text-center">
              <SDLPageLoader />
            </div>
          ) : rows === null ? (
            <div className="epp-cso-empty text-center text-muted py-4">
              Choose the dates (and a UTR) and press Get Data.
            </div>
          ) : (
            <>
              <div className="epp-bdr-head mt-3">
                <span className="text-muted">
                  {rows.length} remittance(s)
                  {marked > 0 && (
                    <>
                      , <span className="epp-spr-mark-key">{marked} marked</span> (order value and invoice amount
                      differ, or no web order)
                    </>
                  )}
                </span>
                <div className="d-flex align-items-center gap-2">
                  <SDLSearch value={search} onChange={setSearch} placeholder="Search remittances..." />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={exportCsv}
                    disabled={!rows.length}
                    title="Save the report as CSV"
                  >
                    CSV
                  </button>
                </div>
              </div>
              <SDLDataTable
                data={shown}
                columns={columns}
                dataKey="id"
                rows={50}
                className="epp-bdr-table epp-spr-table"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                rowClassName={(r) => (r.total ? "epp-spr-total" : r.differs ? "epp-spr-differs" : "")}
                emptyMessage={search ? "No remittance matches the search." : "No remittances in this range."}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppShiprocketRemit;
