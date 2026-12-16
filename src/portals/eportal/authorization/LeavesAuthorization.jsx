import BreadcrumbNav from "../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../shared/components/datatable/SDLSearch";
import "../../../shared/assets/css/companyPolicies.css";
import "../assets/css/leaveAuthorization.css";
import { useState } from "react";
import LeavesAuthorizationModal from "../modal/LeavesAuthorizationModal";
import BulkLeaveRemarkModal from "../modal/BulkLeaveRemarkModal";
import { formatDashDate } from "../../../shared/utils/formatUtils";
import { useLeavesAuthorizationHandler } from "./useLeavesAuthorizationHandler";
import { getLeavesAuthorizationColumns } from "./LeavesAuthorizationColumns";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";

/*
 * Leaves Authorization: pending leave requests of the logged-in authorizer. Each request is
 * checked (lr_auth_insights.php); the Bulk Approval column says whether it can be approved
 * together with others and, if not, why. Any selected requests can be rejected together with
 * one remark, which is sent to the employees. Clicking a row opens
 * the request popup to approve or reject it on its own.
 */
const LeavesAuthorization = () => {
  const {
    loading,
    searchQuery,
    setSearchQuery,
    filteredData,
    insights,
    rowState,
    selectedIds,
    selectedRows,
    selectedReady,
    selectedClosed,
    toggleSelected,
    allListedSelected,
    toggleAllListed,
    approveSelected,
    rejectSelected,
    bulkBusy,
    selectedLeaves,
    showModal,
    openModal,
    closeModal,
    handleModalSuccess,
  } = useLeavesAuthorizationHandler();

  // Bulk action waiting for its remark: "A" (approve) | "R" (reject) | null.
  const [bulkAction, setBulkAction] = useState(null);

  const submitBulk = async (remarks) => {
    const sent = bulkAction === "A" ? await approveSelected(remarks) : await rejectSelected(remarks);
    if (sent) setBulkAction(null);
  };

  // The table redraws a row only when its data changes, so each row carries whether it
  // is selected and its checks.
  const tableData = filteredData.map((row) => ({
    ...row,
    __selected: selectedIds.has(String(row.TRAN_CODE)),
    __state: rowState(row),
    __check: insights[String(row.TRAN_CODE)],
  }));

  const columns = [
    {
      key: "select",
      headerClassName: "la-select-th",
      header: (
        <div className="la-select-cell" onClick={(event) => event.stopPropagation()}>
          <input
            type="checkbox"
            checked={allListedSelected}
            onChange={toggleAllListed}
            disabled={!filteredData.length}
            title="Select all listed requests"
            aria-label="Select all listed requests"
          />
        </div>
      ),
      style: { width: "70px", textAlign: "center" },
      body: (row) => {
        const state = rowState(row);
        return (
          <div className="la-select-cell" onClick={(event) => event.stopPropagation()}>
            <input
              type="checkbox"
              checked={row.__selected}
              onChange={() => toggleSelected(row)}
              title={state === "review" ? "Can be rejected in bulk; to approve it, open the request" : "Select"}
              aria-label={`Select ${row.REQUEST_FOR || "request"}`}
            />
          </div>
        );
      },
    },
    ...getLeavesAuthorizationColumns(openModal, formatDashDate),
  ];

  if (loading) return <SDLPageLoader />;

  // Selected requests a check keeps out of the bulk approval (not ready, not already decided).
  const flaggedSelected = selectedRows.length - selectedReady.length - selectedClosed.length;
  const approvable = selectedReady.length + selectedClosed.length;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>Leaves Authorization</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: "/eportal/dashboard" },
            { text: "Leaves Authorization" },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="la-toolbar">
            <div style={{ width: "300px", maxWidth: "100%" }}>
              <SDLSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search Leaves..." />
            </div>
          </div>

          <div className="company-policies-table">
            <SDLDataTable
              data={tableData}
              columns={columns}
              loading={loading}
              emptyMessage="No Tasks found"
              className="company-policies-grid la-table"
              tableStyle={{ width: "100%" }}
              removableSort
              onRowClick={(e) => openModal(e.data)}
            />
          </div>

          {/* Bulk actions for the selected requests. */}
          <div className="la-bulk-bar">
            <div>
              <div className="la-bulk-count">
                {selectedRows.length} selected
                {selectedRows.length > 0 && ` · ${selectedReady.length} can be approved in bulk`}
                {selectedClosed.length > 0 && ` · ${selectedClosed.length} already decided`}
              </div>
              <small>
                {[
                  flaggedSelected > 0 &&
                    `${flaggedSelected} can't be approved in bulk (reason in the Bulk Approval column): click the row to approve, or reject here.`,
                  selectedClosed.length > 0 &&
                    `${selectedClosed.length} already approved or rejected earlier: approving or rejecting only closes the task.`,
                ]
                  .filter(Boolean)
                  .join(" ") || "The Bulk Approval column shows which requests must be opened and approved one by one."}
              </small>
            </div>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setBulkAction("R")}
                disabled={bulkBusy || !selectedRows.length}
              >
                Reject
              </button>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => setBulkAction("A")}
                disabled={bulkBusy || !approvable}
              >
                {bulkBusy ? "Processing..." : "Approve"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {bulkAction && (
        <BulkLeaveRemarkModal
          action={bulkAction}
          count={bulkAction === "A" ? approvable : selectedRows.length}
          skipped={bulkAction === "A" ? flaggedSelected : 0}
          closedCount={selectedClosed.length}
          info={
            bulkAction === "R"
              ? "This remark is the reason for rejection. Each employee gets it by email and as a notification, and sees it in their Leave Requests."
              : undefined
          }
          busy={bulkBusy}
          onSubmit={submitBulk}
          onClose={() => setBulkAction(null)}
        />
      )}

      {showModal && (
        <LeavesAuthorizationModal
          leaves={selectedLeaves}
          isOpen={true}
          onClose={closeModal}
          onSuccess={handleModalSuccess}
        />
      )}
    </>
  );
};

export default LeavesAuthorization;
