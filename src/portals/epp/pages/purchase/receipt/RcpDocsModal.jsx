import { useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { openPoReceiptDoc, poReceiptAction, uploadPoReceiptDoc } from "../../../services/eppPoReceiptService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx";

/* An authorized receipt's documents (old Upload Document): view, remove, upload one at a time. */
const RcpDocsModal = ({ receipt, docs, canEdit, onClose, onChanged }) => {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const view = (id) =>
    openPoReceiptDoc(id).catch((e) =>
      handleError(e, { context: "Document", fallback: "Unable to open the document." }),
    );

  const upload = async () => {
    if (!file) return setError("Please choose the document.");
    setBusy(true);
    try {
      const res = await uploadPoReceiptDoc(receipt.tranId, file);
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
      const res = await poReceiptAction("deleteDoc", receipt.tranId, { docId: doc.id });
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
      subtitle={`GRN ${receipt.tranId}`}
      busy={busy}
      onClose={onClose}
      footer={
        <CancelButton onClick={onClose} disabled={busy}>
          Close
        </CancelButton>
      }
    >
      {docs.others.length ? (
        <ul className="list-group mb-3">
          {docs.others.map((d) => (
            <li key={d.id} className="list-group-item d-flex align-items-center gap-2">
              <i className="ti ti-file-text" />
              <span className="flex-grow-1 text-break">{d.name}</span>
              {d.available ? (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  title="View"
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
        <div className="row g-2 align-items-start">
          <div className="col">
            <input
              ref={fileRef}
              type="file"
              accept={DOC_ACCEPT}
              className={`form-control${error ? " is-invalid" : ""}`}
              disabled={busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setError("");
              }}
            />
            {error ? (
              <div className="invalid-feedback d-block">{error}</div>
            ) : (
              <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB.</div>
            )}
          </div>
          <div className="col-auto">
            <SaveButton onClick={upload} isSubmitting={busy}>
              Upload
            </SaveButton>
          </div>
        </div>
      )}
    </EppModal>
  );
};

export default RcpDocsModal;
