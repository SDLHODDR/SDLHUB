import BreadcrumbNav from "../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../shared/components/datatable/SDLSearch";
import "../../../shared/assets/css/companyPolicies.css";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "../assets/css/wideContentPages.css";
import "../assets/css/leaveAuthorization.css";
import BulkLeaveRemarkModal from "../modal/BulkLeaveRemarkModal";
import OutdoorDutyAuthorizationModal from "../modal/OutdoorDutyAuthorizationModal";
import { formatDashDate } from "../../../shared/utils/formatUtils";
import { useOutdoorDutyAuthorizationHandler } from "./useOutdoorDutyAuthorizationHandler";
import { getOutdoorDutyAuthorizationColumns, handleRowClick } from "./OutdoorDutyAuthorizationColumns";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";

const OutdoorDutyAuthorization = () => {
  const navigate = useNavigate();
  const {
    loading,
    searchQuery,
    setSearchQuery,
    filteredData,
    selectedOutduty,
    showModal,
    openModal,
    closeModal,
    handleModalSuccess,
    currentTaskId,
    bulkEnabled,
    selectedIds,
    selectedRows,
    selectedClosed,
    toggleSelected,
    allListedSelected,
    toggleAllListed,
    submitBulk,
    bulkBusy,
  } = useOutdoorDutyAuthorizationHandler();

  // Bulk action waiting for its remark: "A" (approve) | "R" (reject) | null.
  const [bulkAction, setBulkAction] = useState(null);

  const submitBulkRemark = async (remarks) => {
    if (await submitBulk(bulkAction, remarks)) setBulkAction(null);
  };

  // Select column (approval list only): the header checkbox ticks every listed request.
  const selectColumn = {
    key: "select",
    headerClassName: "la-select-th",
    style: { width: "60px", textAlign: "center" },
    header: (
      <div className="la-select-cell" onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          checked={allListedSelected}
          onChange={toggleAllListed}
          disabled={!filteredData.some((row) => String(row.TASK_ID) === "349")}
          title="Select all listed requests"
          aria-label="Select all listed requests"
        />
      </div>
    ),
    // review rows (21 / 22) are opened, not bulk approved: no checkbox
    body: (row) =>
      String(row.TASK_ID) === "349" ? (
        <div className="la-select-cell" onClick={(event) => event.stopPropagation()}>
          <input
            type="checkbox"
            checked={row.__selected}
            onChange={() => toggleSelected(row)}
            aria-label={`Select ${row.REQUEST_FOR || "request"}`}
          />
        </div>
      ) : null,
  };

  const columns = [
    ...(bulkEnabled ? [selectColumn] : []),
    ...getOutdoorDutyAuthorizationColumns(openModal, formatDashDate),
  ];

  // The table redraws a row only when its data changes, so each row carries whether it is selected.
  const tableData = filteredData.map((row) => ({
    ...row,
    __selected: String(row.TASK_ID) === "349" && selectedIds.has(String(row.TRAN_CODE)),
  }));

  if (loading) return <SDLPageLoader />;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{currentTaskId == 21 ? "Review Outdoor Duty Post Remarks" : currentTaskId == 22 ? "Outdoor Duty Post Remarks" : "Outdoor Duty Request"}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: "/eportal/dashboard" },
            { text: "Outdoor Duty Authorization" },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="row mb-3">
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search Outduties..."
              />
            </div>
          </div>

          <div className="company-policies-table">
            
            <SDLDataTable
              data={tableData}
              columns={columns}
              loading={loading}
              emptyMessage="No Tasks found"
              className="company-policies-grid od-auth-grid"
              tableStyle={{ width: "100%", minWidth: "900px", tableLayout: "fixed" }}
              removableSort
              onRowClick={(e) => handleRowClick(e.originalEvent, e.data, openModal, navigate)}
            />
          </div>

          {/* Bulk approve / reject for the selected requests (approval list only). */}
          {bulkEnabled && (
            <div className="la-bulk-bar">
              <div>
                <div className="la-bulk-count">
                  {selectedRows.length} selected
                  {selectedRows.length - selectedClosed.length > 0 &&
                    ` · ${selectedRows.length - selectedClosed.length} ready to approve/reject`}
                  {selectedClosed.length > 0 && ` · ${selectedClosed.length} already decided`}
                </div>
                <small>
                  {selectedClosed.length > 0
                    ? `${selectedClosed.length} already approved or rejected earlier: approving or rejecting only closes the task.`
                    : "Select requests to approve or reject them together with one remark."}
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
                  disabled={bulkBusy || !selectedRows.length}
                >
                  {bulkBusy ? "Processing..." : "Approve"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {bulkAction && (
        <BulkLeaveRemarkModal
          action={bulkAction}
          count={selectedRows.length}
          closedCount={selectedClosed.length}
          noun="outdoor duty request"
          maxBytes={500}
          busy={bulkBusy}
          onSubmit={submitBulkRemark}
          onClose={() => setBulkAction(null)}
        />
      )}

      {showModal && (
        <OutdoorDutyAuthorizationModal
          outddorduty={selectedOutduty}
          isOpen={true}
          onClose={closeModal}
          onSuccess={handleModalSuccess}
        />
      )}
    </>
  );
};

export default OutdoorDutyAuthorization;