import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { getBluedartRemit, uploadBluedartRemit } from "../../../services/eppRemittanceService";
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
  { field: "orderId", header: "Order ID", sortable: true, style: { width: "11%" } },
  { field: "awb", header: "AWB", sortable: true, style: { width: "10%" } },
  { field: "origin", header: "Origin", style: { width: "6%" } },
  { field: "dest", header: "Dest", style: { width: "6%" } },
  { field: "amount", header: "Amount", body: (r) => amt(r.amount), style: { width: "8%" }, ...num },
  { field: "pickup", header: "Pickup Date", body: (r) => day(r.pickup), style: { width: "8%" } },
  { field: "deposit", header: "Deposit Date", body: (r) => day(r.deposit), style: { width: "8%" } },
  { field: "refNo", header: "Bank Reference No", style: { width: "13%" } },
  { field: "bankPaid", header: "Bank Paid Date", body: (r) => day(r.bankPaid), style: { width: "8%" } },
  { field: "uploadedBy", header: "Uploaded By", style: { width: "10%" } },
  { field: "uploadedOn", header: "Uploaded On", style: { width: "10%" } },
  { field: "invoiceNo", header: "Invoice No", sortable: true, style: { width: "10%" } },
];

const match = (rows, q) => {
  const s = q.trim().toLowerCase();
  if (!s) return rows;
  return rows.filter((r) =>
    [r.orderId, r.awb, r.origin, r.dest, r.amount, r.refNo, r.uploadedBy, r.invoiceNo, day(r.pickup), day(r.deposit)]
      .join(" ")
      .toLowerCase()
      .includes(s),
  );
};

/*
 * Sales > Transaction > Bluedart Remittance (old remmitance_bluedart_upld.php). A Bluedart COD remittance CSV is
 * uploaded: valid rows are saved (once per order), the others are listed below to be re-uploaded.
 */
const EppBluedartRemit = ({ entry }) => {
  const [data, setData] = useState(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [search, setSearch] = useState("");
  const [search2, setSearch2] = useState("");
  const fileRef = useRef(null);

  useEffect(() => {
    let live = true;
    getBluedartRemit()
      .then((res) => live && setData(ok(res, "Unable to load the Bluedart remittances.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Bluedart Remittance", fallback: "Unable to load the Bluedart remittances." });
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
      const res = await uploadBluedartRemit(file.name, text);
      const d = ok(res, "Unable to upload the file.");
      notifySuccess(res?.message || "Uploaded.");
      setResult(d.result);
      setData((prev) => ({ ...prev, rows: d.rows, reupload: d.reupload }));
      clearFile();
    } catch (error) {
      handleError(error, { context: "Bluedart Remittance", fallback: "Unable to upload the file." });
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = entry?.screen.name || "Bluedart Remittance";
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
                CSV columns: Order ID, AWB, Origin, Dest, Amount, Pickup Date, Deposit Date, Bank Reference No, Bank
                Paid Date (the first line can be the headings).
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

export default EppBluedartRemit;
