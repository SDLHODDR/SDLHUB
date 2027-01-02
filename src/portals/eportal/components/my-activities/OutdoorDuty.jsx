import { useEffect, useState, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { ActivityPageLayout, ActivitySectionHead, ActivityFilterBar } from "./common/ActivityLayout";
import { useDispatch, useSelector } from "react-redux";
import { getOutdoorDutyDataResponse } from "../../store/ePortalOutdoorDutySlice";
import { createOutdoorDutyHandlers } from "../../utils/outdoorDutyHandlers";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import OutdoorDutyModal from "../../modal/OutdoorDutyModal";
import OutdoorDutyViewModal from "../../modal/OutdoorDutyViewModal";
import OutdoorDutyCancelModal from "../../modal/OutdoorDutyCancelModal";
import { outdoorDutyColumns } from "../../utils/columnHandlers/outdoorDutyColumns";
import { notifyInfo, notifyWarning } from "../../../../shared/services/alertService";
import { getAuthroizationTaskCount } from "../../store/ePortalAuthorizationCountSlice";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import EportalPageLoader from "../loader/EportalPageLoader";
import "../../assets/css/wideContentPages.css";
import { handleError } from "../../../../shared/services/errorHandler";
import { useDateWindow, inDateWindow } from "../../utils/dateWindow";

const OutdoorDuty = () => {
  const dispatch = useDispatch();
  const outdoorDutydata = useSelector((state) => state.eportalODData.data);
  const odLoading = useSelector((state) => state.eportalODData.loading);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [refreshKey, setRefreshKey] = useState(0);

  const portal = getPortalFromPath(location.pathname);
  const portalHome = `/${portal.key}/dashboard`;

  useEffect(() => {
    dispatch(getOutdoorDutyDataResponse());
  }, [dispatch, refreshKey]);

  const listData = useMemo(() => {
    try {
      return (outdoorDutydata || []).map((item, index) => ({
        id: item.id || index,
        asonDate: item.asondate || "-",
        outType: item.outtype || "-",
        createdOn: item.created_on || "-",
        statusText: item.approval || "-",
        remarks: item.remarks || "-",
        statusColor: item.statusColor || "-",
        status: item.status || "-",
        // seconds from today to the duty date; 0 = today (must not become "_",
        // or neither "Update Remarks" nor "Close Ticket" shows on the duty day)
        dateTimePass:
          item.dateTimePass === null || item.dateTimePass === undefined || item.dateTimePass === ""
            ? null
            : Number(item.dateTimePass),
        postremarks: item.postremarks,
        authremarks: item.authremarks || "_",
        // post meeting remarks flow (gp_get_list.php)
        postTaskOpen: !!item.post_task_open,
        postTaskClosed: !!item.post_task_closed,
        reviewStatus: item.review_status || "none", // none | pending | read
        readOn: item.read_on || "",
      }));
    } catch (error) {
      handleError(error, { context: "Build outdoor duty rows", notify: false });
      return [];
    }
  }, [outdoorDutydata]);

  /* ============================================================
     STATUS OPTIONS — derived dynamically from actual data so we
     never hardcode codes we haven't verified against the API.
     Falls back to a normal placeholder list once data is loaded.
  ============================================================ */
  const statusOptions = useMemo(() => {
    const seen = new Map();

    listData.forEach((item) => {
      if (item.status && item.status !== "-" && !seen.has(item.status)) {
        seen.set(item.status, item.statusText || item.status);
      }
    });

    return [
      { value: "ALL", label: "All Status" },
      ...Array.from(seen.entries()).map(([value, label]) => ({
        value,
        label,
      })),
    ];
  }, [listData]);

  /* ================= FILTERS (status + search, independent) ================= */
  const filteredData = useMemo(() => {
    let data = [...listData];

    if (statusFilter && statusFilter !== "ALL") {
      data = data.filter(
        (item) =>
          String(item?.status ?? "").trim().toUpperCase() ===
          String(statusFilter).trim().toUpperCase(),
      );
    }

    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return data;
    }

    return data.filter(
      (item) =>
        item.outType.toLowerCase().includes(query) ||
        item.remarks.toLowerCase().includes(query),
    );
  }, [searchQuery, statusFilter, listData]);

  const [modalState, setModalState] = useState({
    isOpen: false,
    mode: "create",
    modalDate: null,
  });

  // The dates Outdoor Duty may be applied for (null while loading).
  const odWindow = useDateWindow("OD");

  const openModal = (config = {}) => {
    // Only the dates set in EPT_SYS_PARAM (OD_BACK_DAYS, OD_EXTRA_DATES); the save checks them too.
    if (config.modalDate && !inDateWindow(odWindow, config.modalDate)) {
      notifyWarning(odWindow?.message || "Outdoor Duty cannot be applied for this date.", "Not Permitted");
      return;
    }

    setModalState({
      isOpen: true,
      mode: config.mode || "create",
      modalDate: config.modalDate || null,
      id: config.id || null,
      isPostRemark: config.isPostRemark || null,
    });
  };

  const formSettings = {
    isOpen: false,
    modalPage: "Outdoor",
    mode: "create",
    modeLabel: "Add",
    modalDate: null,
    form_header: "Outdoor Duty",
    form_text: "Manage Your outdoor duty",
    showHeader: true,
    showLayout: true,
  };

  const closeModal = () => {
    setModalState((prev) => ({
      ...prev,
      isOpen: false,
    }));
  };

  const handleSuccess = () => {
    dispatch(getOutdoorDutyDataResponse());
    setRefreshKey((prev) => prev + 1);
    dispatch(getAuthroizationTaskCount());
  };

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
  };

  // Read-only "View" popup (request, post meeting remarks, attachment, approver)
  const [viewId, setViewId] = useState(null);
  // Request being cancelled after it was sent for authorization (asks for remarks)
  const [cancelRow, setCancelRow] = useState(null);

  const handlers = createOutdoorDutyHandlers({
    handleSuccess,
    openModal,
    openView: setViewId,
    openCancel: setCancelRow,
  });
  const columns = outdoorDutyColumns(handlers);

  // Opened from the header task "Outdoor Duty Post Remarks" (?task=<request id>):
  // go straight to the step on that request — submit the remarks, or close the task.
  const [searchParams, setSearchParams] = useSearchParams();
  const taskParam = searchParams.get("task");
  const taskHandled = useRef(null);
  // The list in the store may be from an earlier visit: act only after this page's load.
  const listLoaded = useRef(false);
  useEffect(() => {
    if (odLoading) listLoaded.current = true;
  }, [odLoading]);
  useEffect(() => {
    if (!taskParam || odLoading || !listLoaded.current || taskHandled.current === taskParam) return;
    const row = listData.find((r) => String(r.id) === String(taskParam));
    taskHandled.current = taskParam;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("task");
      return next;
    }, { replace: true });
    if (!row) return;

    const status = row.status?.trim()?.toUpperCase();
    if (status === "A" && !row.postremarks && !row.postTaskClosed) {
      if (Number.isFinite(row.dateTimePass) && row.dateTimePass > 0) {
        notifyInfo("You can submit the Post Meeting Remarks on or after the outdoor duty date.");
      } else {
        handlers.updateRemarks(row);
      }
    } else if (row.postremarks && row.postTaskOpen && row.reviewStatus === "read") {
      handlers.closePostTask(row.id);
    } else if (row.postremarks && row.reviewStatus === "pending") {
      notifyInfo("Your Post Meeting Remarks are with your manager for review.");
    }
  }, [taskParam, odLoading, listData, handlers, setSearchParams]);

  return (
    <div className="outdoor-duty-page">
      {odLoading && <EportalPageLoader />}
      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>Outdoor Duties</h4>
          </div>
        </div>

        <BreadcrumbNav
          items={[
            { text: "Home", link: portalHome },
            { text: "Outdoor Duties" },
          ]}
        />
      </div>

      <ActivityPageLayout
        calendarTitle="Select Duty Date"
        calendarSubtitle="Select a date to create an outdoor duty request"
        calendar={
          // Any day: outdoor duty can be on a weekly off or a holiday too (they still show coloured).
          <SDLCalendar mode="inline" openModal={openModal} allowAllDates />
        }
      >
              <ActivitySectionHead
                title="Outdoor Duty Requests"
                subtitle="View and track your outdoor duty requests"
              />

              <div className="position-relative flex-grow-1">
                <ActivityFilterBar
                  searchValue={searchQuery}
                  onSearchChange={setSearchQuery}
                  searchPlaceholder="Search Outdoor Duties..."
                  statusValue={statusFilter}
                  onStatusChange={setStatusFilter}
                  statusOptions={statusOptions}
                  onReset={clearFilters}
                  resetDisabled={statusFilter === "ALL" && !searchQuery}
                />

                <SDLDataTable
                  data={filteredData}
                  columns={columns}
                  className="eportal-fit-table"
                  tableStyle={{ width: "100%", minWidth: "100%", tableLayout: "fixed" }}
                  scrollable={false}
                  loading={false}
                  emptyMessage={
                    odLoading
                      ? " "
                      : searchQuery || statusFilter !== "ALL"
                      ? "No outdoor duty requests match the selected filter"
                      : "No outdoor duties found"
                  }
                  removableSort
                />
              </div>
      </ActivityPageLayout>

      {modalState.isOpen && (
        <OutdoorDutyModal
          formSettings={formSettings}
          modalState={modalState}
          closeModal={closeModal}
          onSuccess={handleSuccess}
        />
      )}

      {viewId && <OutdoorDutyViewModal requestId={viewId} onClose={() => setViewId(null)} />}

      {cancelRow && (
        <OutdoorDutyCancelModal request={cancelRow} onClose={() => setCancelRow(null)} onSuccess={handleSuccess} />
      )}
    </div>
  );
};

export default OutdoorDuty;
