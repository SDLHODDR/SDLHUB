import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { saveSoLines } from "../../../services/eppSalesOrderService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { parseSoCsv } from "./soUtils";

/*
 * Upload Item (old so_item_details.php?flag=upd): a CSV of Item Code, Quantity, Free Quantity (and, optionally, an
 * offer name to pick the tax environment by), read here and sent as rows. The first row is the heading.
 */
const SoUploadModal = ({ so, onClose, onSaved }) => {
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
    const rows = parseSoCsv(await f.text());
    setFile({ name: f.name, rows });
    if (!rows.length) setError("The file has no rows with a quantity (the first row is taken as the heading).");
  };

  const upload = async () => {
    if (!file?.rows.length) return setError(file ? "The file has no rows with a quantity." : "Please choose the file.");
    setBusy(true);
    try {
      const res = await saveSoLines({ so: so.soNo, upload: file.rows });
      const saved = ok(res, "Unable to upload the items.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (err) {
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) {
        setRowErrors(fe);
        setError(err?.data?.message || "Some rows can't be uploaded.");
      } else handleError(err, { context: "Sales Order", fallback: "Unable to upload the items." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title="Upload Items"
      subtitle={`${so.soNo} - ${so.billName}`}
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
      <label className="form-label" htmlFor="epp-so-upload">
        CSV File <span className="text-danger">*</span>
      </label>
      <input
        id="epp-so-upload"
        type="file"
        accept=".csv,.txt"
        className={`form-control${error ? " is-invalid" : ""}`}
        disabled={busy}
        onChange={(e) => pick(e.target.files?.[0] || null)}
      />
      {error && <div className="invalid-feedback d-block">{error}</div>}
      <div className="form-text">
        Columns: Item Code, Quantity, Free Quantity (and optionally an offer name, e.g. DIWALI, to pick its tax
        environment). The first row is the heading. Free quantity takes the item's scheme with that ratio.
      </div>
      {file?.rows.length > 0 && (
        <div className="epp-so-grid-wrap mt-3">
          <table className="table table-bordered table-sm epp-so-grid">
            <thead>
              <tr>
                <th style={{ width: "8%" }}>Row</th>
                <th>Item Code</th>
                <th className="text-end">Quantity</th>
                <th className="text-end">Free</th>
                <th>Offer</th>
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
                  <td className="text-end">{r.free}</td>
                  <td>{r.offer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </EppModal>
  );
};

export default SoUploadModal;
