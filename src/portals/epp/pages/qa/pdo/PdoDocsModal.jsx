import { useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { deletePdoDoc, openPdoDoc, uploadPdoDoc } from "../../../services/eppPdoService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx";

/* One kind of a PDO's attachments (complaint, HCS report, dispatch copy): view; the holder of its step adds / removes. */
const PdoDocsModal = ({ pdoRef, kind, title, docs, canEdit, onClose, onChanged }) => {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const mine = docs.filter((d) => d.kind === kind);

  const view = (id) =>
    openPdoDoc(id).catch((e) => handleError(e, { context: "Attachment", fallback: "Unable to open the attachment." }));

  const upload = async () => {
    if (!file) return setError("Please choose the document.");
    setBusy(true);
    try {
      const res = await uploadPdoDoc(pdoRef, kind, file);
      const next = ok(res, "Unable to upload the attachment.");
      notifySuccess(res.message);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      onChanged(next);
    } catch (e) {
      const fe = fieldErrors(e);
      if (fe?.document) setError(fe.document);
      else handleError(e, { context: "Upload attachment", fallback: "Unable to upload the attachment." });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (doc) => {
    if (!(await confirmAction("Remove attachment?", doc.name))) return;
    setBusy(true);
    try {
      const res = await deletePdoDoc(pdoRef, doc.id);
      notifySuccess(res.message);
      onChanged(ok(res, "Unable to remove the attachment."));
    } catch (e) {
      handleError(e, { context: "Remove attachment", fallback: "Unable to remove the attachment." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title={title}
      subtitle={`PDO ${pdoRef}`}
      busy={busy}
      onClose={onClose}
      footer={
        <CancelButton onClick={onClose} disabled={busy}>
          Close
        </CancelButton>
      }
    >
      {mine.length ? (
        <ul className="list-group mb-3">
          {mine.map((d) => (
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
              {canEdit && <DeleteButton ariaLabel={`Remove ${d.name}`} disabled={busy} onClick={() => remove(d)} />}
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-muted mb-3">No attachments yet.</div>
      )}
      {canEdit && (
        <div>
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

export default PdoDocsModal;
