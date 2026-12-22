import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { uploadPriceList } from "../../../services/eppAccountsService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { CSV_COLUMNS, LIST_TYPE_LABEL, amt, parsePlCsv, showDate } from "./plUtils";

/* Upload CSV File: new slabs from a file in the downloaded file's columns, read here and sent as rows. */
const PlUploadModal = ({ kind, list, onClose, onSaved }) => {
  const [file, setFile] = useState(null); // { name, rows }
  const [error, setError] = useState("");
  const [rowErrors, setRowErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const pick = async (f) => {
    setError("");
    setRowErrors({});
    if (!f) return setFile(null);
    if (!/\.(csv|txt)$/i.test(f.name)) {
      setFile(null);
      return setError("Please choose a CSV file.");
    }
    const parsed = parsePlCsv(await f.text(), kind);
    setFile({ name: f.name, rows: parsed.rows });
    if (parsed.error) setError(parsed.error);
  };

  const upload = async () => {
    if (!file?.rows.length) return setError(file ? "The file has no rows with a rate." : "Please choose the file.");
    setBusy(true);
    try {
      const res = await uploadPriceList(kind, list, file.rows);
      ok(res, "Unable to upload the file.");
      notifySuccess(res.message);
      onSaved();
    } catch (err) {
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) {
        setRowErrors(fe);
        setError(err?.data?.message || "Some rows can't be uploaded.");
      } else handleError(err, { context: "Upload price list", fallback: "Unable to upload the file." });
    } finally {
      setBusy(false);
    }
  };

  const errorCount = Object.keys(rowErrors).length;
  const rows = file?.rows || [];
  // Rows with an error first, so they are seen.
  const shown = errorCount ? [...rows.keys()].sort((a, b) => (rowErrors[b] ? 1 : 0) - (rowErrors[a] ? 1 : 0)) : [...rows.keys()];

  return (
    <EppModal
      title="Upload CSV File"
      subtitle={`Price list ${list}`}
      size="xl"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={upload} isSubmitting={busy} disabled={!rows.length}>
            Upload
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <label className="form-label" htmlFor="epp-pl-upload">
        CSV File <span className="text-danger">*</span>
      </label>
      <input
        id="epp-pl-upload"
        type="file"
        accept=".csv,.txt"
        className={`form-control${error ? " is-invalid" : ""}`}
        disabled={busy}
        onChange={(e) => pick(e.target.files?.[0] || null)}
      />
      {error && <div className="invalid-feedback d-block">{error}</div>}
      <div className="form-text">
        Columns as the downloaded file: {CSV_COLUMNS[kind].map(([, h]) => h).join(", ")}. Dates as 05-Dec-2026. Lines
        without a rate are skipped, and so is a line that repeats a saved slab unchanged. Give a new slab the next slab
        number (or leave it empty).
        {kind === "base" &&
          " A new slab closes the item's last slab of the same list type (Batch: its To Lot; List: its To Date) and stays unconfirmed until Confirm."}
      </div>
      {rows.length > 0 && (
        <div className="epp-pl-upload-wrap mt-3">
          <table className="table table-bordered table-sm mb-0">
            <thead>
              <tr>
                <th>Line</th>
                <th>Item Code</th>
                <th>List Type</th>
                <th>Slab</th>
                <th>From Date</th>
                <th>To Date</th>
                <th>From Lot</th>
                <th>To Lot</th>
                <th className="text-end">Rate</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => {
                const r = rows[i];
                const e = rowErrors[String(i)];
                return (
                  <tr key={`${r.line}-${r.itemCode}`} className={e ? "table-danger" : ""}>
                    <td>{r.line}</td>
                    <td>
                      {r.itemCode}
                      {e && <div className="text-danger small">{e}</div>}
                    </td>
                    <td>{LIST_TYPE_LABEL[r.listType] || r.listType}</td>
                    <td>{r.slab}</td>
                    <td>{showDate(r.effFrom) || r.effFrom}</td>
                    <td>{showDate(r.effTo) || r.effTo}</td>
                    <td>{r.lotFrom}</td>
                    <td>{r.lotTo}</td>
                    <td className="text-end">{amt(r.rate) || r.rate}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </EppModal>
  );
};

export default PlUploadModal;
