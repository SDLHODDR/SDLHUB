import { useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { openDevPortalDocument } from "../../../services/eppDevPortalService";
import DevLogModal from "./DevLogModal";
import DevCloseModal from "./DevCloseModal";
import { DEV_STATUS_BADGE } from "./devPortalConstants";

/*
 * Question tab, an existing point (old development_portal.php?id=): its details, Add Log /
 * Comments, Close Task (while open) and the log with documents, newest first.
 *   onChanged(point)  after a log entry is added or the point is closed
 *   onBack()          back to a new point
 */
const DevQuestionView = ({ point, options, onChanged, onBack }) => {
  const [modal, setModal] = useState(null); // "log" | "close"

  const openDoc = (doc) =>
    openDevPortalDocument(doc.id).catch((error) =>
      handleError(error, { context: "Open development document", fallback: "This document could not be opened." }),
    );

  const columns = [
    { field: "date", header: "Date", style: { width: "120px", whiteSpace: "nowrap" } },
    {
      field: "description",
      header: "Description",
      body: (row) => <div className="epp-dev-text">{row.description || "-"}</div>,
      style: { minWidth: "280px" },
    },
    { field: "user", header: "User", style: { width: "180px" } },
    {
      header: "Document",
      style: { width: "220px" },
      body: (row) =>
        row.documents.length ? (
          <div className="epp-dev-docs">
            {row.documents.map((doc) => (
              <button key={doc.id} type="button" className="epp-dev-doc" onClick={() => openDoc(doc)} title={doc.name}>
                <i className="ti ti-download" />
                <span>{doc.name}</span>
              </button>
            ))}
          </div>
        ) : (
          "-"
        ),
    },
  ];

  return (
    <>
      <div className="epp-dev-point">
        <div className="epp-dev-point-head">
          <h5>
            <span className="epp-dev-no">#{point.id}</span>
            {point.title}
          </h5>
          <Badge
            text={point.status === "C" && point.closedOn ? `Closed on ${point.closedOn}` : point.statusText}
            className={DEV_STATUS_BADGE[point.status] || "bg-secondary"}
          />
        </div>
        <div className="epp-dev-facts">
          <span>
            Type: <strong>{point.type}</strong>
          </span>
          <span>
            Date: <strong>{point.date}</strong>
          </span>
          <span>
            Raised by: <strong>{point.user}</strong>
          </span>
        </div>
        <div className="epp-dev-desc epp-dev-text">{point.description}</div>
      </div>

      <div className="d-flex flex-wrap justify-content-center gap-2 mt-3">
        {point.canAddLog && (
          <button type="button" className="btn btn-primary" onClick={() => setModal("log")}>
            <i className="ti ti-message-plus me-1" />
            Add Log / Comments
          </button>
        )}
        {point.canClose && (
          <button type="button" className="btn btn-danger" onClick={() => setModal("close")}>
            <i className="ti ti-circle-check me-1" />
            Close Task
          </button>
        )}
        <CancelButton onClick={onBack} />
      </div>

      <div className="epp-dev-log">
        <h6>Log</h6>
        <SDLDataTable
          data={point.log}
          columns={columns}
          paginator={false}
          tableStyle={{ minWidth: "760px" }}
          emptyMessage="No log entries."
        />
      </div>

      {modal === "log" && (
        <DevLogModal
          point={point}
          options={options}
          onClose={() => setModal(null)}
          onSaved={(next) => {
            setModal(null);
            onChanged(next);
          }}
        />
      )}
      {modal === "close" && (
        <DevCloseModal
          point={point}
          options={options}
          onClose={() => setModal(null)}
          onSaved={(next) => {
            setModal(null);
            onChanged(next);
          }}
        />
      )}
    </>
  );
};

export default DevQuestionView;
