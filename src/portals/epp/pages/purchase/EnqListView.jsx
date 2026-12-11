import Badge from "../../../../shared/components/Badge";
import { formatDashDate } from "../../../../shared/utils/formatUtils";
import { getEnquiryMonth } from "../../services/eppEnquiryService";
import PurchaseMonthList from "./PurchaseMonthList";

const ENQ_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", O: "bg-success", C: "bg-danger" };

/* The site's enquiries of a month (the list: in place of the form, and below it while one is open). */
const EnqListView = ({ onOpen, openKey, openDate, reloadKey, canEdit = true }) => {
  const columns = [
    { field: "enqNo", header: "Enquiry No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "itemSer", header: "Item Series", sortable: true },
    { header: "Valid Up To", body: (r) => formatDashDate(r.validUpto), style: { width: "115px" } },
    { field: "siteDlv", header: "Delivery Site", style: { width: "110px" } },
    { field: "remarks", header: "Remarks" },
    { field: "items", header: "Items", className: "text-center", style: { width: "70px" } },
    { field: "suppliers", header: "Suppliers", className: "text-center", style: { width: "90px" } },
    {
      header: "Status",
      body: (r) => <Badge text={r.statusText} className={ENQ_STATUS_BADGE[r.status] || "bg-secondary"} />,
      style: { width: "170px" },
    },
  ];
  return (
    <PurchaseMonthList
      onOpen={(r) => onOpen(r.enqNo)}
      openKey={openKey}
      openDate={openDate}
      reloadKey={reloadKey}
      viewOnly={(r) => !canEdit || r.status !== "N"}
      fetchMonth={getEnquiryMonth}
      columns={columns}
      dataKey="enqNo"
      noun="enquiry(ies)"
      emptyMessage="No enquiries in this month."
    />
  );
};

export default EnqListView;
