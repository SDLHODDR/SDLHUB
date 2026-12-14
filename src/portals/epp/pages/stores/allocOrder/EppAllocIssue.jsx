import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getAllocIssue, getAllocIssueMonth, printAllocIssue } from "../../../services/eppAllocOrderService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { ok } from "../../outward/outwardUtils";
import { amt2 } from "../adjIssue/adjIssueUtils";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { qty2 } from "./allocOrderUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Allocation Issue";

const num = (header, body, width = "100px") => ({
  header,
  body,
  style: { width },
  className: "text-end",
  alignHeader: "right",
});

/*
 * EPP > Stores > Transaction > Allocation Issue (old item_issue_item.php): the confirmed issues of allocation orders,
 * read-only. The picker lists the site's issues of orders made in the year; an issue shows its order (number, date,
 * customer, remark), the issue (date, outward reference, value) and the order lines it issued, with Print (covering
 * letter) and Address Print (labels, orders without a customer). The toggle lists a month's issues. Issues are made
 * from the "item_issue" task (Allocation Order).
 */
const EppAllocIssue = ({ entry }) => {
  const [data, setData] = useState(null); // getAllocIssue response | { failed }
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  const failedData = { failed: true, issues: [], issue: null, lines: [] };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getAllocIssue(id), "Unable to load the allocation issue.");
      if (mine !== seq.current) return;
      setData(res);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the allocation issue." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load: the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getAllocIssue()
      .then((res) => {
        if (mine === seq.current) setData(ok(res, "Unable to load the allocation issues."));
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the allocation issues." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const print = async (kind) => {
    try {
      await printAllocIssue(data.issue.id, kind);
    } catch (error) {
      handleError(error, { context: `${TITLE} print`, fallback: "Unable to print." });
    }
  };

  const pageTitle = entry?.screen.name || TITLE;
  if (data === null) return <SDLPageLoader />;

  const issue = data.issue;
  const lines = data.lines || [];

  const lineColumns = [
    { header: "#", body: (_l, o) => o.rowIndex + 1, style: { width: "50px" } },
    { header: "Employee", body: (l) => `${l.empCode} - ${l.empName}`, style: { width: "220px" } },
    { header: "Item", body: (l) => `${l.itemCode} - ${l.descr}` },
    { field: "remarks", header: "Remark", style: { width: "200px" } },
    num("Order Qty", (l) => qty2(l.ordered), "100px"),
    num("Issue Qty", (l) => qty2(l.issued), "100px"),
    num("Value", (l) => amt2(l.amount), "110px"),
    { field: "unit", header: "Unit", style: { width: "70px" } },
  ];

  const monthColumns = [
    { field: "id", header: "Issue No", sortable: true, style: { width: "100px" }, className: "fw-semibold" },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "orderId", header: "Order No", style: { width: "100px" } },
    { field: "itemSer", header: "Item Series", style: { width: "100px" } },
    { field: "customer", header: "Customer", style: { width: "180px" } },
    { field: "remarks", header: "Remark" },
    { field: "refNo", header: "Reference", style: { width: "170px" } },
    num("Quantity", (r) => qty2(r.qty)),
    num("Value", (r) => amt2(r.amount), "110px"),
    { field: "madeBy", header: "Issued By", style: { width: "160px" } },
  ];

  const info = (label, value) =>
    value ? (
      <span>
        {label} <b>{value}</b>
      </span>
    ) : null;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Stores" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{TITLE}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-enq-picker">
                <SDLReactSelect
                  value={issue?.id || ""}
                  options={data.issues || []}
                  onChange={(next) => next && next !== issue?.id && load(next)}
                  placeholder={`Issues (${(data.issues || []).length})`}
                  isClearable={false}
                  isDisabled={data.failed || loading}
                />
              </div>
              <EppViewToggle
                view={view === "list" ? "table" : "form"}
                onToggle={() => setView((v) => (v === "list" ? "form" : "list"))}
                disabled={data.failed || loading}
              />
            </div>
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" ? (
            <PurchaseMonthList
              onOpen={(r) => load(r.id)}
              viewOnly={() => true}
              fetchMonth={getAllocIssueMonth}
              columns={monthColumns}
              dataKey="id"
              openKey={issue?.id || null}
              openDate={issue?.date || null}
              noun="issue(s)"
              emptyMessage="No allocation issues in this month."
            />
          ) : !issue ? (
            <p className="text-muted text-center my-4">Pick an issue to see its details and print it.</p>
          ) : (
            <>
              <div className="epp-enq-info">
                {info("Issue No", issue.id)}
                {info("Issue Date", formatDashDate(issue.date))}
                {info("Order No", issue.orderId)}
                {info("Order Date", formatDashDate(issue.orderDate))}
                {info("Item Series", issue.itemSerName ? `${issue.itemSer} - ${issue.itemSerName}` : issue.itemSer)}
                {info("Customer", issue.custName ? `${issue.custCode} - ${issue.custName}` : "")}
                {info("Reference", issue.refNo || (issue.custCode ? "" : "Per employee"))}
                {info("Value", amt2(issue.amount))}
                {info("Issued By", issue.madeBy)}
                {issue.gift && <Badge text="Gift" className="bg-info" />}
              </div>
              {issue.remarks && (
                <div className="epp-enq-info">
                  <span>
                    Remark <b>{issue.remarks}</b>
                  </span>
                </div>
              )}

              <div className="d-flex justify-content-center gap-2 my-3">
                <button type="button" className="btn btn-outline-primary" onClick={() => print("letter")}>
                  <i className="ti ti-printer me-1" />
                  Print
                </button>
                {!issue.custCode && (
                  <button type="button" className="btn btn-outline-primary" onClick={() => print("address")}>
                    <i className="ti ti-address-book me-1" />
                    Address Print
                  </button>
                )}
                <CancelButton onClick={() => setData((p) => ({ ...p, issue: null, lines: [] }))} />
              </div>

              <div className="epp-enq-section">
                <h6>
                  <i className="ti ti-list" /> Item Details
                  <span className="epp-mst-count">{lines.length}</span>
                </h6>
              </div>
              <SDLDataTable
                data={lines}
                columns={lineColumns}
                dataKey="id"
                paginator={lines.length > 50}
                tableStyle={{ minWidth: "900px" }}
                emptyMessage="No data found"
              />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAllocIssue;
