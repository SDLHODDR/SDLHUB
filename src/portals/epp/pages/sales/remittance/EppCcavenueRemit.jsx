import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { getCcavenueRemit, uploadCcavenueRemit } from "../../../services/eppRemittanceService";
import EppPageHeader from "../../../components/common/EppPageHeader";
import "../../../components/common/eppPickerLayout.css";
import "../../vendor/common/vendorMaster.css";
import "./remittance.css";

const MAX_MB = 5;
const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
const day = (s) => (isIso(s) ? formatDashDate(s) : s || "");
const amt = (s) => (s !== "" && Number.isFinite(Number(s)) ? money(s) : s);
const num = { className: "text-end", alignHeader: "right" };

const columns = [
  { field: "orderId", header: "Order ID", sortable: true, style: { width: "14%" } },
  { field: "amount", header: "Amount", body: (r) => amt(r.amount), style: { width: "10%" }, ...num },
  { field: "deposit", header: "Deposit Date", body: (r) => day(r.deposit), style: { width: "11%" } },
  { field: "refNo", header: "Bank Reference No", style: { width: "16%" } },
  { field: "uploadedBy", header: "Uploaded By", style: { width: "15%" } },
  { field: "uploadedOn", header: "Uploaded On", style: { width: "15%" } },
  { field: "invoiceNo", header: "Invoice No", sortable: true, style: { width: "19%" } },
];

const match = (rows, q) => {
  const s = q.trim().toLowerCase();
  if (!s) return rows;
  return rows.filter((r) =>
    [r.orderId, r.amount, r.refNo, r.uploadedBy, r.invoiceNo, day(r.deposit)].join(" ").toLowerCase().includes(s),
  );
};

/*
 * Sales > Transaction > CCAvenue Remittance (old remmitance_ccavenue_upld.php). A CCAvenue settlement CSV is
 * uploaded: valid rows whose web order is found are saved (once per order), the others are listed below to be
 * re-uploaded.
 */
const EppCcavenueRemit = ({ entry }) => {
  const [data, setData] = useState(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [search, setSearch] = useState("");
  const [search2, setSearch2] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    let live = true;
    getCcavenueRemit()
      .then((res) => live && setData(ok(res, "Unable to load the CCAvenue remittances.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "CCAvenue Remittance", fallback: "Unable to load the CCAvenue remittances." });
        setData({ failed: true, rows: [], reupload: [] });
      });
    return () => {
      live = false;
    };
  }, []);

  const rows = useMemo(() => match(data?.rows || [], search), [data, search]);
  const reupload = useMemo(() => match(data?.reupload || [], search2), [data, search2]);

  const clearFile = () => {
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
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
    setBusy(true);
    try {
      const text = await file.text();
      const res = await uploadCcavenueRemit(file.name, text);
      const d = ok(res, "Unable to upload the file.");
      notifySuccess(res?.message || "Uploaded.");
      setResult(d.result);
      setData((prev) => ({ ...prev, rows: d.rows, reupload: d.reupload }));
      clearFile();
    } catch (error) {
      handleError(error, { context: "CCAvenue Remittance", fallback: "Unable to upload the file." });
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = entry?.screen.name || "CCAvenue Remittance";
  if (data === null) return <SDLPageLoader />;

  return (
    <>
      <EppPageHeader title={pageTitle} />

      <div className="card">
        <div className="card-body">
          {data.canEdit && !data.failed && (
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
                disabled={busy}
                aria-label="Remittance CSV file"
              />
              <button type="button" className="btn btn-primary" onClick={upload} disabled={!file || busy}>
                <i className="ti ti-upload me-1" />
                Upload
              </button>
              <span className="form-text">
                CSV columns: CCAvenue Order No (14 characters), Deposit Date, Amount, Bank Reference No (12 characters),
                Settlement Date (the first line can be the headings).
              </span>
            </div>
          )}

          {busy ? (
            <div className="py-4 text-center">
              <SDLPageLoader />
              <div className="text-muted mt-2">Uploading the remittances...</div>
            </div>
          ) : (
            <>
              {result && (
                <div className="alert alert-info epp-bdr-result">
                  <b>{result.saved}</b> of {result.rows} row(s) saved.
                  {result.duplicates.length > 0 && (
                    <div>
                      Already uploaded ({result.duplicates.length}), not saved again:{" "}
                      {result.duplicates.slice(0, 20).join(", ")}
                      {result.duplicates.length > 20 && ` and ${result.duplicates.length - 20} more`}
                    </div>
                  )}
                  {result.notFound.length > 0 && (
                    <div>
                      Web order not found ({result.notFound.length}): {result.notFound.slice(0, 20).join(", ")}
                      {result.notFound.length > 20 && ` and ${result.notFound.length - 20} more`}
                    </div>
                  )}
                  {result.reupload > 0 && (
                    <div>{result.reupload} row(s) aren't correct; they're listed below to re-upload.</div>
                  )}
                </div>
              )}

              <div className="epp-bdr-head">
                <span className="text-muted">{(data.rows || []).length} remittance(s), last uploaded first</span>
                <SDLSearch value={search} onChange={setSearch} placeholder="Search remittances..." />
              </div>
              <SDLDataTable
                data={rows}
                columns={columns}
                dataKey="id"
                rows={25}
                className="epp-bdr-table"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage={search ? "No remittance matches the search." : "No remittances uploaded yet."}
              />

              <div className="alert alert-danger epp-bdr-attn">
                <b>Attention!</b> Re-upload correct data for the orders below.
              </div>
              <div className="epp-bdr-head">
                <span className="text-muted">{(data.reupload || []).length} row(s) to re-upload</span>
                <SDLSearch value={search2} onChange={setSearch2} placeholder="Search rows to re-upload..." />
              </div>
              <SDLDataTable
                data={reupload}
                columns={columns}
                dataKey="id"
                rows={25}
                className="epp-bdr-table epp-bdr-bad"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage="No rows to re-upload."
              />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppCcavenueRemit;
