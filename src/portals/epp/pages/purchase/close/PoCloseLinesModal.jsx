import { useEffect, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import EppModal from "../../../components/common/EppModal";
import { getPoCloseLines } from "../../../services/eppPoCloseService";
import { ok } from "../../outward/outwardUtils";
import { money, qtyText } from "../po/poUtils";

/* An order's lines with what was received and the tolerance quantity (old close_purc_order_details.php). */
const PoCloseLinesModal = ({ order, onClose }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let live = true;
    getPoCloseLines(order.poNo)
      .then((res) => live && setRows(ok(res, "Unable to load the order's items.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Close PO", fallback: "Unable to load the order's items." });
        setRows([]);
      });
    return () => {
      live = false;
    };
  }, [order.poNo]);

  const columns = [
    { field: "itemCode", header: "Item Code", style: { width: "110px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { header: "Quantity", body: (r) => qtyText(r.quantity), className: "text-end", style: { width: "100px" } },
    { header: "Received", body: (r) => qtyText(r.dlvQty), className: "text-end", style: { width: "100px" } },
    {
      header: "Tolerance",
      body: (r) => (r.tolerance ? qtyText(r.tolerance) : "-"),
      className: "text-end",
      style: { width: "100px" },
    },
    { field: "unit", header: "Unit", className: "text-center", style: { width: "70px" } },
    { header: "Rate", body: (r) => r.rate, className: "text-end", style: { width: "100px" } },
    { header: "Tax Amount", body: (r) => money(r.taxAmt), className: "text-end", style: { width: "110px" } },
    { header: "Total", body: (r) => money(r.total), className: "text-end fw-semibold", style: { width: "120px" } },
  ];

  return (
    <EppModal
      title="Purchase Order Details"
      subtitle={`${order.poNo} - ${order.suppName}`}
      size="xl"
      onClose={onClose}
      footer={<CancelButton onClick={onClose}>Close</CancelButton>}
    >
      {rows === null ? (
        <SDLPageLoader />
      ) : (
        <SDLDataTable
          data={rows}
          columns={columns}
          dataKey="itemCode"
          paginator={false}
          tableStyle={{ minWidth: "950px" }}
          emptyMessage="No items."
        />
      )}
    </EppModal>
  );
};

export default PoCloseLinesModal;
