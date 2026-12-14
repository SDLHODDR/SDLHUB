import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { uploadAllocOrder } from "../../../services/eppAllocOrderService";
import EppModal from "../../../components/common/EppModal";
import { ok } from "../../outward/outwardUtils";

const COLUMNS = ["Employee Code", "Item Code", "Quantity", "Remark", "LR No", "LR Date", "Address"];

/* A sample file with the columns, made in the browser. */
const downloadTemplate = () => {
  const csv = `${COLUMNS.join(",")}\r\nE0001,ITEM001,2,,LR123,2026-12-14,\r\n`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "allocation_order_lines.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

/*
 * Upload CSV (old item_issue_details.php flag=upload): adds lines from a CSV with a header row. All or nothing: when
 * a row is wrong nothing is added and each bad row is listed. onSaved(data) gets { order, lines, issues, sfm }.
 */
const AloUploadModal = ({ order, onClose, onSaved }) => {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]); // [{ row, message }] of the last upload
  const [busy, setBusy] = useState(false);

  const upload = async () => {
    if (busy) return;
    if (!file) {
      setError("Please choose the CSV file.");
      return;
    }
    if (!/\.csv$/i.test(file.name)) {
      setError("Please choose a .csv file.");
      return;
    }
    setBusy(true);
    setRows([]);
    try {
      const res = await uploadAllocOrder(order.id, file);
      const saved = ok(res, "Unable to upload the lines.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (err) {
      const bad = err?.data?.data?.rows;
      if (Array.isArray(bad) && bad.length) {
        setRows(bad);
        setError(err.data.message || "Some rows have errors.");
      } else if (err?.data?.errors?.file) setError(err.data.errors.file);
      else handleError(err, { context: "Allocation Order", fallback: "Unable to upload the lines." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title="Upload CSV"
      subtitle={`Allocation Order ${order.id} - ${order.itemSer}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      onSubmit={upload}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={busy}>
            Upload
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <p className="small text-muted mb-2">
        First row is the header. Columns, in order: <b>{COLUMNS.join(", ")}</b> (remark, LR no / date and address are
        optional; LR date as YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY or DD-Mon-YYYY). Items must be of series{" "}
        <b>{order.itemSer}</b>.{" "}
        <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={downloadTemplate}>
          Download sample
        </button>
      </p>
      <label className="form-label" htmlFor="epp-alo-csv">
        CSV File<span className="text-danger ms-1">*</span>
      </label>
      <input
        id="epp-alo-csv"
        type="file"
        accept=".csv,text/csv"
        className={`form-control${error ? " is-invalid" : ""}`}
        disabled={busy}
        onChange={(e) => {
          setFile(e.target.files?.[0] || null);
          setError("");
          setRows([]);
        }}
      />
      {error && <div className="invalid-feedback d-block">{error}</div>}
      {rows.length > 0 && (
        <div className="mt-3" style={{ maxHeight: 260, overflowY: "auto" }}>
          <table className="table table-sm table-bordered mb-0 small">
            <thead>
              <tr>
                <th style={{ width: 70 }}>Row</th>
                <th>Error</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.row}>
                  <td>{r.row}</td>
                  <td className="text-danger">{r.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </EppModal>
  );
};

export default AloUploadModal;
