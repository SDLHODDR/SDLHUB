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
 * checked (lr_auth_insights.php); selected requests with no exceptions can be approved together,
 * and any selected requests can be rejected together with one remark. Clicking a row opens
 * the request popup to approve or reject it on its own.
 */
const LeavesAuthorization = () => {
  const {
    loading,
    searchQuery,
    setSearchQuery,
    filteredData,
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
  // is selected.
  const tableData = filteredData.map((row) => ({
    ...row,
    __selected: selectedIds.has(String(row.TRAN_CODE)),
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
              title={state === "review" ? "Can be rejected in bulk; approve it from its popup" : "Select"}
              aria-label={`Select ${row.REQUEST_FOR || "request"}`}
            />
          </div>
        );
      },
    },
    ...getLeavesAuthorizationColumns(openModal, formatDashDate),
  ];

  if (loading) return <SDLPageLoader />;

  // Selected requests with an exception (not ready, not already decided).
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
                {selectedRows.length > 0 && ` · ${selectedReady.length} ready to approve`}
                {selectedClosed.length > 0 && ` · ${selectedClosed.length} already decided`}
              </div>
              <small>
                {[
                  flaggedSelected > 0 &&
                    `${flaggedSelected} with exceptions: they can be rejected here, or approved one by one from their popup.`,
                  selectedClosed.length > 0 &&
                    `${selectedClosed.length} already approved or rejected earlier: approving or rejecting only closes the task.`,
                ]
                  .filter(Boolean)
                  .join(" ") || "Requests with exceptions stay pending for individual review."}
              </small>
            </div>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setBulkAction("R")}
                disabled={bulkBusy || !selectedRows.length}
              >
                Reject selected
              </button>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => setBulkAction("A")}
                disabled={bulkBusy || !approvable}
              >
                {bulkBusy ? "Processing..." : `Approve ${approvable || ""} selected`.replace("  ", " ")}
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
