import { useEffect, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import EppModal from "../../../components/common/EppModal";
import { ok } from "../../outward/outwardUtils";
import { getClaimOptions } from "../../../services/eppClaimService";

const COLUMNS = {
  docs: [
    { header: "#", body: (_r, o) => o.rowIndex + 1, style: { width: "45px" }, className: "text-center" },
    { field: "type", header: "Document Type", style: { width: "160px" } },
    { field: "name", header: "Name" },
    {
      header: "Open",
      style: { width: "70px" },
      className: "text-center",
      body: (r) =>
        r.url ? (
          <a href={r.url} target="_blank" rel="noreferrer" aria-label={`Open ${r.name}`} title="Open">
            <i className="ti ti-download fs-5" />
          </a>
        ) : (
          "-"
        ),
    },
  ],
  log: [
    { field: "on", header: "Date & Time", style: { width: "170px" } },
    {
      header: "Step",
      style: { width: "210px" },
      body: (r) => (
        <>
          {r.step}
          {r.action && <div className="small text-muted">{r.action}</div>}
        </>
      ),
    },
    { field: "by", header: "By", style: { width: "160px" } },
    { field: "to", header: "Assigned To", style: { width: "160px" } },
    { field: "remarks", header: "Remarks" },
  ],
};

/* The claim's TeamSDL documents (kind "docs") or its log (kind "log"), in a popup. */
const ClaimInfoModal = ({ kind, claim, task, expired = false, onClose }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    getClaimOptions(kind, { id: claim.id, ...(task ? { task: task.id } : {}), ...(expired ? { expired: 1 } : {}) })
      .then((res) => setRows(ok(res, "Unable to load.")))
      .catch((error) => {
        if (error?.cancelled) return;
        handleError(error, { context: "Claims", fallback: "Unable to load." });
        setRows([]);
      });
  }, [kind, claim.id, task, expired]);

  return (
    <EppModal
      title={kind === "docs" ? "Documents" : "Claim Log"}
      subtitle={`Claim ${claim.claimNo}`}
      size="xl"
      onClose={onClose}
      footer={<CancelButton onClick={onClose}>Close</CancelButton>}
    >
      {rows === null ? (
        <SDLPageLoader />
      ) : (
        <SDLDataTable
          data={rows.map((r, i) => ({ ...r, key: i }))}
          columns={COLUMNS[kind]}
          dataKey="key"
          tableStyle={{ width: "100%", tableLayout: "fixed" }}
          emptyMessage={kind === "docs" ? "No documents uploaded in TeamSDL." : "No log yet."}
        />
      )}
    </EppModal>
  );
};

export default ClaimInfoModal;
