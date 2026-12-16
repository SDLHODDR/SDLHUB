import { useEffect, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppModal from "../../../components/common/EppModal";
import { getCancelIndentLines } from "../../../services/eppCancelIndentService";
import { ok } from "../../outward/outwardUtils";
import { qty3 } from "../adjIssue/adjIssueUtils";

const COLUMNS = [
  { field: "itemCode", header: "Item Code", style: { width: "110px" }, className: "fw-semibold" },
  { field: "descr", header: "Item Description" },
  { field: "unit", header: "Unit", style: { width: "70px" } },
  {
    header: "Quantity",
    body: (r) => qty3(r.quantity),
    className: "text-end",
    alignHeader: "right",
    style: { width: "110px" },
  },
  { header: "Required Date", body: (r) => formatDashDate(r.reqDate), style: { width: "125px" } },
  { field: "instruction", header: "Instruction" },
  { field: "remarks", header: "Remark" },
];

/* An indent's details and items (old cancel_indent_details.php). `indent`: its row of the list. */
const CancelIndentLinesModal = ({ indent, onClose }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let live = true;
    getCancelIndentLines(indent.indNo)
      .then((res) => live && setRows(ok(res, "Unable to load the indent's items.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Cancel Indent", fallback: "Unable to load the indent's items." });
        setRows([]);
      });
    return () => {
      live = false;
    };
  }, [indent.indNo]);

  const details = [
    ["Date", formatDashDate(indent.date)],
    ["Confirmed On", indent.confDate && formatDashDate(indent.confDate)],
    ["Item Series", indent.itemSer],
    ["Department", indent.dept],
    ["Requested By", indent.requestedBy],
    ["Approved By", indent.approvedBy],
    ["In Enquiry", indent.enquiry],
    ["Remark", indent.remarks],
  ].filter(([label, value]) => value || !label.startsWith("In "));

  return (
    <EppModal
      title="Indent Details"
      subtitle={indent.indNo}
      size="xl"
      onClose={onClose}
      footer={<CancelButton onClick={onClose}>Close</CancelButton>}
    >
      <div className="row g-2 mb-3">
        {details.map(([label, value]) => (
          <div className="col-lg-3 col-md-4 col-sm-6" key={label}>
            <div className="text-muted small">{label}</div>
            <div className="fw-semibold">{value || "-"}</div>
          </div>
        ))}
      </div>
      {rows === null ? (
        <SDLPageLoader />
      ) : (
        <SDLDataTable
          data={rows}
          columns={COLUMNS}
          dataKey="id"
          paginator={false}
          tableStyle={{ minWidth: "950px" }}
          emptyMessage="No items."
        />
      )}
    </EppModal>
  );
};

export default CancelIndentLinesModal;
