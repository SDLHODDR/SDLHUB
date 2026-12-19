import { useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { deleteQcOrderDoc, openQcOrderDoc, uploadQcOrderDoc } from "../../../services/eppQcOrderService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx";

/* The order's documents (old Upload Document): view, remove, upload one at a time. */
const QcoDocsModal = ({ order, docs, canEdit, onClose, onChanged }) => {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const view = (id) =>
    openQcOrderDoc(id).catch((e) => handleError(e, { context: "Document", fallback: "Unable to open the document." }));

  const upload = async () => {
    if (!file) return setError("Please choose the document.");
    setBusy(true);
    try {
      const res = await uploadQcOrderDoc(order.no, file);
      const next = ok(res, "Unable to upload the document.");
      notifySuccess(res.message);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      onChanged(next);
    } catch (e) {
      const fe = fieldErrors(e);
      if (fe?.document) setError(fe.document);
      else handleError(e, { context: "Upload document", fallback: "Unable to upload the document." });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (doc) => {
    if (!(await confirmAction("Remove document?", doc.name))) return;
    setBusy(true);
    try {
      const res = await deleteQcOrderDoc(order.no, doc.id);
      notifySuccess(res.message);
      onChanged(ok(res, "Unable to remove the document."));
    } catch (e) {
      handleError(e, { context: "Remove document", fallback: "Unable to remove the document." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title="Documents"
      subtitle={`QC Order ${order.no}${order.lotNo ? ` - lot ${order.lotNo}` : ""}`}
      busy={busy}
      onClose={onClose}
      footer={
        <CancelButton onClick={onClose} disabled={busy}>
          Close
        </CancelButton>
      }
    >
      {docs.length ? (
        <ul className="list-group mb-3">
          {docs.map((d) => (
            <li key={d.id} className="list-group-item d-flex align-items-center gap-2">
              <i className="ti ti-file-text" />
              <span className="flex-grow-1 text-break">{d.name}</span>
              {d.available ? (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  title="View"
                  aria-label={`View ${d.name}`}
                  onClick={() => view(d.id)}
                >
                  <i className="ti ti-eye" />
                </button>
              ) : (
                <span className="text-muted small">Not on this server</span>
              )}
              {canEdit && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  title="Remove"
                  aria-label={`Remove ${d.name}`}
                  disabled={busy}
                  onClick={() => remove(d)}
                >
                  <i className="ti ti-trash" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-muted mb-3">No documents yet.</div>
      )}
      {canEdit && (
        <div>
          {/* One row, stretched: the button takes the file field's height. */}
          <div className="d-flex gap-2">
            <input
              ref={fileRef}
              type="file"
              accept={DOC_ACCEPT}
              aria-label="Document"
              className={`form-control flex-grow-1${error ? " is-invalid" : ""}`}
              disabled={busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setError("");
              }}
            />
            <SaveButton onClick={upload} isSubmitting={busy} className="flex-shrink-0">
              Upload
            </SaveButton>
          </div>
          {error ? (
            <div className="invalid-feedback d-block">{error}</div>
          ) : (
            <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB.</div>
          )}
        </div>
      )}
    </EppModal>
  );
};

export default QcoDocsModal;
