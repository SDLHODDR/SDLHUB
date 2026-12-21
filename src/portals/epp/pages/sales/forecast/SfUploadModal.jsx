import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { uploadForecast } from "../../../services/eppForecastService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { parseSfCsv } from "./sfUtils";

/* Upload Quantities: a CSV of Item Code, Quantity, read here and sent as rows. */

const SfUploadModal = ({ forecast, onClose, onSaved }) => {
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
    const rows = parseSfCsv(await f.text());
    setFile({ name: f.name, rows });
    if (!rows.length) setError("The file has no rows with an item code and a quantity above 0.");
  };

  const upload = async () => {
    if (!file?.rows.length) return setError(file ? "The file has no rows with a quantity." : "Please choose the file.");
    setBusy(true);
    try {
      const res = await uploadForecast(forecast.tranId, file.rows);
      const saved = ok(res, "Unable to upload the file.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (err) {
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) {
        setRowErrors(fe);
        setError(err?.data?.message || "Some rows can't be uploaded.");
      } else handleError(err, { context: "Sales Forecast", fallback: "Unable to upload the file." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title="Upload Quantities"
      subtitle={`${forecast.tranId} - ${forecast.series} for ${forecast.period}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={upload} isSubmitting={busy} disabled={!file?.rows.length}>
            Upload
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <label className="form-label" htmlFor="epp-sf-upload">
        CSV File <span className="text-danger">*</span>
      </label>
      <input
        id="epp-sf-upload"
        type="file"
        accept=".csv,.txt"
        className={`form-control${error ? " is-invalid" : ""}`}
        disabled={busy}
        onChange={(e) => pick(e.target.files?.[0] || null)}
      />
      {error && <div className="invalid-feedback d-block">{error}</div>}
      <div className="form-text">
        Columns: Item Code, Quantity (a whole number). Rows without a quantity are skipped. Each item&apos;s quantity
        replaces the one entered; the other items stay as they are. Items whose BOM isn&apos;t confirmed can&apos;t be
        uploaded.
      </div>
      {file?.rows.length > 0 && (
        <div className="epp-sf-upload-wrap mt-3">
          <table className="table table-bordered table-sm mb-0">
            <thead>
              <tr>
                <th style={{ width: "12%" }}>Row</th>
                <th>Item Code</th>
                <th className="text-end" style={{ width: "25%" }}>
                  Quantity
                </th>
              </tr>
            </thead>
            <tbody>
              {file.rows.map((r, i) => (
                <tr key={`${r.line}-${r.itemCode}`} className={rowErrors[String(i)] ? "table-danger" : ""}>
                  <td>{r.line}</td>
                  <td>
                    {r.itemCode}
                    {rowErrors[String(i)] && <div className="text-danger small">{rowErrors[String(i)]}</div>}
                  </td>
                  <td className="text-end">{r.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </EppModal>
  );
};

export default SfUploadModal;
