import { useState } from "react";
import BreadcrumbNav from "../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../shared/components/datatable/SDLSearch";
import "../../../shared/assets/css/companyPolicies.css";
import "../assets/css/leaveAuthorization.css";
import TicketBookingAuthorizationModal from "../modal/TicketBookingAuthorizationModal";
import BulkLeaveRemarkModal from "../modal/BulkLeaveRemarkModal";
import { formatDashDate } from "../../../shared/utils/formatUtils";
import { useTicketBookingAuthorizationHandler } from "./useTicketBookingAuthorizationHandler";
import { getTicketBookingAuthorizationColumns } from "./TicketBookingAuthorizationColumns";
import SDLPageLoader from "../../../shared/components/SDLPageLoader";

// Same column as the single popup: EPT_USER_TASKS.REMARKS (200 bytes on some servers).
const AUTH_REMARKS_MAX_BYTES = 200;

/*
 * Ticket Booking Authorization.
 * - Single: click a row to open the request and authorize / reject it (as before).
 * - Group: tick tickets (or a whole person / trip from its group header) and use
 *   Authorize / Reject in the bar below; one remark is saved on each.
 */
const TicketBookingAuthorization = () => {
  const {
    loading,
    searchQuery,
    setSearchQuery,
    selectedTicketBooking,
    showModal,
    openModal,
    closeModal,
    handleModalSuccess,
    groups,
    isSelected,
    toggleSelected,
    toggleRows,
    clearSelection,
    selectedRows,
    submitBulk,
    bulkBusy,
  } = useTicketBookingAuthorizationHandler();

  // Bulk action waiting for its remark: "A" (authorize) | "R" (reject) | null.
  const [bulkAction, setBulkAction] = useState(null);

  const submitBulkRemark = async (remarks) => {
    if (await submitBulk(bulkAction, remarks)) setBulkAction(null);
  };

  const columns = getTicketBookingAuthorizationColumns(formatDashDate, { isSelected, toggleSelected });

  // Rows in group order; each carries its group key and whether it is ticked
  // (the table redraws a row only when its data changes).
  const tableData = groups.flatMap((group) =>
    group.rows.map((row) => ({ ...row, __group: group.key, __selected: isSelected(row) })),
  );
  const groupByKey = new Map(groups.map((group) => [group.key, group]));

  const groupHeader = (row) => {
    const group = groupByKey.get(row.__group);
    if (!group) return null;
    const ticked = group.rows.filter(isSelected).length;
    const all = ticked === group.rows.length;
    // Route of the trip: Mumbai → Chandigarh → Delhi → Mumbai
    const stops = group.rows.reduce((list, r) => {
      if (!list.length || list[list.length - 1] !== r.TRVL_FROM_LOC) list.push(r.TRVL_FROM_LOC);
      list.push(r.TRVL_TO_LOC);
      return list;
    }, []).filter(Boolean);
    const first = formatDashDate(group.rows[0]?.TRVL_DATE);
    const last = formatDashDate(group.rows[group.rows.length - 1]?.TRVL_DATE);

    return (
      <div className="tba-group" onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          className="form-check-input mt-0"
          checked={all}
          ref={(el) => { if (el) el.indeterminate = ticked > 0 && !all; }}
          onChange={() => toggleRows(group.rows)}
          title={`Select all tickets of ${group.name}`}
          aria-label={`Select all tickets of ${group.name}`}
        />
        <div className="tba-group-main">
          <span className="tba-group-name">
            <i className="ti ti-user me-1" aria-hidden="true" />
            {group.name}
          </span>
          <span className="tba-group-count">
            {group.rows.length} ticket{group.rows.length === 1 ? "" : "s"}
          </span>
          <span className="tba-group-route" title={stops.join(" → ")}>
            {stops.join(" → ")}
          </span>
          {first && (
            <span className="tba-group-dates">
              {first}
              {last && last !== first ? ` – ${last}` : ""}
            </span>
          )}
        </div>
        {group.rows.length > 1 && (
          <button
            type="button"
            className="btn btn-sm btn-outline-success tba-group-btn"
            disabled={bulkBusy}
            onClick={() => {
              clearSelection();
              toggleRows(group.rows);
              setBulkAction("A");
            }}
          >
            <i className="ti ti-checks me-1" aria-hidden="true" />
            Authorize all {group.rows.length}
          </button>
        )}
      </div>
    );
  };

  const bulkItems = selectedRows.map((row) => ({
    key: String(row.ID),
    title: `${row.TRVL_FROM_LOC || "-"} → ${row.TRVL_TO_LOC || "-"}`,
    subtitle: [row.REQUEST_FOR, formatDashDate(row.TRVL_DATE), row.TRVL_MODE].filter(Boolean).join(" · "),
  }));

  if (loading) return <SDLPageLoader />;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>Ticket Booking Authorization</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: "/eportal/dashboard" },
            { text: "Ticket Booking Authorization" },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="row mb-3 align-items-center">
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search Ticket bookings..."
              />
            </div>
            <div className="col text-muted small mt-2 mt-md-0">
              <i className="ti ti-info-circle me-1" aria-hidden="true" />
              Click a ticket to authorize it on its own, or tick several (or a whole trip) to authorize them together.
            </div>
          </div>

          <div className="company-policies-table">
            <SDLDataTable
              data={tableData}
              columns={columns}
              loading={loading}
              emptyMessage="No Tasks found"
              className="company-policies-grid tba-grid"
              tableStyle={{ width: "100%", minWidth: "980px", tableLayout: "fixed" }}
              rowGroupMode="subheader"
              groupRowsBy="__group"
              rowGroupHeaderTemplate={groupHeader}
              rowClassName={(row) => (row.__selected ? "tba-row-selected" : "")}
              onRowClick={(e) => openModal(e.data)}
            />
          </div>

          {/* Group authorize / reject for the ticked tickets. */}
          {tableData.length > 0 && (
            <div className="la-bulk-bar">
              <div>
                <div className="la-bulk-count">
                  {selectedRows.length
                    ? `${selectedRows.length} ticket${selectedRows.length === 1 ? "" : "s"} selected`
                    : "No tickets selected"}
                </div>
                <small>
                  {selectedRows.length
                    ? "Authorize or reject them together with one remark."
                    : "Tick tickets, or a person's group header, to authorize a whole trip at once."}
                </small>
              </div>
              <div className="d-flex gap-2">
                {selectedRows.length > 0 && (
                  <button type="button" className="btn btn-light" onClick={clearSelection} disabled={bulkBusy}>
                    Clear
                  </button>
                )}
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
                  {bulkBusy ? "Processing..." : "Authorize"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {bulkAction && selectedRows.length > 0 && (
        <BulkLeaveRemarkModal
          action={bulkAction}
          count={selectedRows.length}
          noun="ticket request"
          verbs={{ A: "Authorize", R: "Reject" }}
          info={
            bulkAction === "A"
              ? "Each ticket is authorized and sent to the travel desk for booking. The remark (optional) is saved on each."
              : "Each ticket is rejected. The reason is saved on each request."
          }
          remarkRequired={bulkAction === "R"}
          items={bulkItems}
          maxBytes={AUTH_REMARKS_MAX_BYTES}
          busy={bulkBusy}
          onSubmit={submitBulkRemark}
          onClose={() => setBulkAction(null)}
        />
      )}

      {showModal && (
        <TicketBookingAuthorizationModal
          ticketbooking={selectedTicketBooking}
          isOpen={true}
          onClose={closeModal}
          onSuccess={handleModalSuccess}
        />
      )}
    </>
  );
};

export default TicketBookingAuthorization;
