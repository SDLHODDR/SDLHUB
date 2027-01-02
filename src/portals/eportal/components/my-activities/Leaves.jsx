import { useEffect, useState, useMemo } from "react";
import { ActivityPageLayout, ActivitySectionHead, ActivityFilterBar } from "./common/ActivityLayout";
import { useDispatch, useSelector } from "react-redux";

import { getLeavesDataResponse } from "../../store/ePortalLeavesSlice";
import { getAuthroizationTaskCount } from "../../store/ePortalAuthorizationCountSlice";

import EportalPageLoader from "../loader/EportalPageLoader";

import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";

import LeavesModal from "../../modal/LeavesModal";
import { leavesColumns } from "../../utils/columnHandlers/leavesColumns";

import { notifyError, notifyWarning } from "../../../../shared/services/alertService";

import { getLRDataDetails } from "../../services/leavesService";

import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import "../../assets/css/wideContentPages.css";
import { handleError } from "../../../../shared/services/errorHandler";
import { useDateWindow, inDateWindow } from "../../utils/dateWindow";

const Leaves = () => {
  const dispatch = useDispatch();

  /* ============================================================
     REDUX DATA
  ============================================================ */

  const leavesData = useSelector((state) => state.eportalLRData.data);

  const loading = useSelector((state) => state.eportalLRData.loading);

  /* ============================================================
     LOCAL STATE
  ============================================================ */

  const [searchQuery, setSearchQuery] = useState("");

  const [statusFilter, setStatusFilter] = useState("ALL");

  const [refreshKey, setRefreshKey] = useState(0);

  // "YYYY-MM": the month shown in the calendar; the list shows that month's leaves.
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  const monthLabel = useMemo(() => {
    const [y, m] = viewMonth.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  }, [viewMonth]);

  // "month": the calendar's month; "year": every leave of the calendar's year.
  const [period, setPeriod] = useState("month");
  const viewYear = viewMonth.slice(0, 4);
  const periodLabel = period === "year" ? viewYear : monthLabel;

  const [modalLoading, setModalLoading] = useState(false);

  const [modalState, setModalState] = useState({
    isOpen: false,
    mode: "create",
    modalDate: null,
    id: null,
    isPostRemark: null,
  });

  /* ============================================================
     PORTAL
  ============================================================ */

  const portal = getPortalFromPath(location.pathname);

  const portalHome = `/${portal.key}/dashboard`;

  /* ============================================================
     FETCH LEAVE DATA
  ============================================================ */

  // Whole year: moving between months of the same year keeps the list (no new request).
  const periodKey = period === "year" ? viewYear : viewMonth;

  useEffect(() => {
    dispatch(getLeavesDataResponse(period === "year" ? { year: periodKey } : { month: periodKey }));
  }, [dispatch, period, periodKey, refreshKey]);

  // Moving quickly between months: show only the answer for the period on screen.
  const listIsCurrent =
    period === "year"
      ? leavesData?.year === viewYear
      : !leavesData?.month || leavesData.month === viewMonth;

  /* ============================================================
     NORMALIZE API DATA
  ============================================================ */

  const listData = useMemo(() => {
    try {
      const data = listIsCurrent ? leavesData?.data || [] : [];

      if (!Array.isArray(data)) {
        return [];
      }

      return data.map((item, index) => {
        const rawStatus = String(item?.status ?? "")
          .trim()
          .toUpperCase();

        const displayStatus = String(item?.STATUS ?? "").trim();

        return {
          ID: item?.ID ?? index,

          LVE_DATE_FR: item?.LVE_DATE_FR || "-",

          LVE_DATE_TO: item?.LVE_DATE_TO || "-",

          LVE_CODE: item?.LVE_CODE || "-",

          NO_DAYS: item?.NO_DAYS || "-",

          days: Number(item?.days) || 0,

          bySystem: Boolean(item?.bySystem),

          REMARKS: item?.REMARKS || "-",

          /*
           * Raw database status
           *
           * A = Approved
           * N = Pending from Admin
           * R = Rejected
           * T = In Process
           */
          status: rawStatus || "-",

          /*
           * Human-readable status
           */
          statusText: displayStatus || "-",

          STATUS: displayStatus || "-",

          statusColor: item?.statusColor || "secondary",

          // Why it was rejected (rejected requests only)
          authremarks: item?.authremarks || "",
        };
      });
    } catch (error) {
      handleError(error, { context: "Build leave rows", notify: false });

      return [];
    }
  }, [leavesData, listIsCurrent]);

  const periodButtons = (
    <div className="btn-group btn-group-sm leave-period-toggle" role="group" aria-label="Show leaves of">
      {[
        { key: "month", label: monthLabel },
        { key: "year", label: `Whole year ${viewYear}` },
      ].map((p) => (
        <button
          key={p.key}
          type="button"
          className={`btn ${period === p.key ? "btn-primary" : "btn-outline-secondary"}`}
          aria-pressed={period === p.key}
          onClick={() => setPeriod(p.key)}
        >
          {p.label}
        </button>
      ))}
    </div>
  );

  /* ============================================================
     MONTH TOTALS: days per leave type (LWP included), taken
     (Approved / Pending from Admin) and still waiting (In Process)
  ============================================================ */

  const monthTotals = useMemo(() => {
    const add = (map, row) => ({ ...map, [row.LVE_CODE]: (map[row.LVE_CODE] || 0) + row.days });
    const taken = listData.filter((r) => r.status === "A" || r.status === "N").reduce(add, {});
    const waiting = listData.filter((r) => r.status === "T").reduce(add, {});
    const absentDays = listData.filter((r) => r.status === "AB").reduce((a, r) => a + r.days, 0);
    const sum = (map) => Object.values(map).reduce((a, b) => a + b, 0);
    return { taken, waiting, takenDays: sum(taken), waitingDays: sum(waiting), absentDays };
  }, [listData]);

  const dayCount = (n) => `${n} ${n === 1 ? "day" : "days"}`;

  /* ============================================================
     STATUS OPTIONS
  ============================================================ */

  const statusOptions = useMemo(() => {
    return [
      {
        value: "ALL",
        label: "All Status",
      },

      {
        value: "A",
        label: "Approved",
      },

      {
        value: "N",
        label: "Pending from Admin",
      },

      {
        value: "R",
        label: "Rejected",
      },

      {
        value: "T",
        label: "In Process",
      },

      // A past working day with no attendance and no leave (month / year view).
      {
        value: "AB",
        label: "Absent",
      },
    ];
  }, []);

  /* ============================================================
     SEARCH + STATUS FILTER
  ============================================================ */

  const filteredData = useMemo(() => {
    let data = [...listData];

    /* ----------------------------------------------------------
       STATUS FILTER
    ---------------------------------------------------------- */

    if (statusFilter && statusFilter !== "ALL") {
      data = data.filter((item) => {
        return (
          String(item?.status ?? "")
            .trim()
            .toUpperCase() === String(statusFilter).trim().toUpperCase()
        );
      });
    }

    /* ----------------------------------------------------------
       SEARCH FILTER
    ---------------------------------------------------------- */

    const query = searchQuery.trim().toLowerCase();

    if (!query) {
      return data;
    }

    return data.filter((item) => {
      const leaveCode = String(item?.LVE_CODE ?? "").toLowerCase();

      const remarks = String(item?.REMARKS ?? "").toLowerCase();

      const status = String(item?.statusText ?? "").toLowerCase();

      const rejectRemarks = String(item?.authremarks ?? "").toLowerCase();

      const fromDate = String(item?.LVE_DATE_FR ?? "").toLowerCase();

      const toDate = String(item?.LVE_DATE_TO ?? "").toLowerCase();

      return (
        leaveCode.includes(query) ||
        remarks.includes(query) ||
        status.includes(query) ||
        rejectRemarks.includes(query) ||
        fromDate.includes(query) ||
        toDate.includes(query)
      );
    });
  }, [listData, searchQuery, statusFilter]);

  /* ============================================================
     OPEN MODAL
  ============================================================ */

  // The dates leave may be applied for (EPT_SYS_PARAM LEAVE_BACK_DAYS, LEAVE_EXTRA_DATES).
  const leaveWindow = useDateWindow("LEAVE");

  const openModal = (config = {}) => {
    // A new leave only on an allowed date; the save checks it too.
    if ((config.mode || "create") === "create" && config.modalDate && !inDateWindow(leaveWindow, config.modalDate)) {
      notifyWarning(leaveWindow?.message || "Leave cannot be applied for this date.", "Not Permitted");
      return;
    }

    setModalLoading(true);

    const formatLocalDateTime = (date) => {
      if (!date) {
        return null;
      }

      const localDate = date instanceof Date ? date : new Date(date);

      if (Number.isNaN(localDate.getTime())) {
        return null;
      }

      const pad = (n) => String(n).padStart(2, "0");

      const year = localDate.getFullYear();

      const month = pad(localDate.getMonth() + 1);

      const day = pad(localDate.getDate());

      const hours = pad(localDate.getHours());

      const minutes = pad(localDate.getMinutes());

      const seconds = pad(localDate.getSeconds());

      return `${year}-${month}-${day} ` + `${hours}:${minutes}:${seconds}`;
    };

    const fetchLRData = async () => {
      try {
        setModalLoading(true);

        const modalDate = config?.modalDate || null;

        const response = await getLRDataDetails({
          id: modalDate,

          ID: modalDate,

          getLrdata: false,

          checkModalDate: true,

          ro: undefined,

          modal_date: formatLocalDateTime(modalDate),
        });

        const flag = response?.data?.pass?.flag;

        if (flag === "Yes") {
          setModalState({
            isOpen: true,

            mode: config?.mode || "create",

            modalDate: modalDate,

            id: config?.id || null,

            isPostRemark: config?.isPostRemark || null,
          });
        } else if (flag === "No") {
          notifyError("You have already applied leave!");

          setModalState({
            isOpen: false,

            mode: config?.mode || "create",

            modalDate: modalDate,

            id: config?.id || null,

            isPostRemark: config?.isPostRemark || null,
          });
        } else {
          /*
           * If API doesn't return the expected flag,
           * don't silently open the modal.
           */
          notifyError("Unable to verify leave date.");

          setModalState((prev) => ({
            ...prev,
            isOpen: false,
          }));
        }
      } catch (error) {
        console.error("Error fetching Leave Request Data:", error);

        notifyError("Unable to verify leave date.");
      } finally {
        setModalLoading(false);
      }
    };

    fetchLRData();
  };

  /* ============================================================
     FORM SETTINGS
  ============================================================ */

  const formSettings = {
    isOpen: false,

    modalPage: "Leave",

    mode: "create",

    modeLabel: "Add",

    modalDate: null,

    form_header: "Leaves",

    form_text: "Manage Your leaves",

    showHeader: true,

    showLayout: true,
  };

  /* ============================================================
     CLOSE MODAL
  ============================================================ */

  const closeModal = () => {
    setModalState((prev) => ({
      ...prev,
      isOpen: false,
    }));

    setModalLoading(false);
  };

  /* ============================================================
     SUCCESS AFTER SAVE
  ============================================================ */

  const handleSuccess = () => {
    /*
     * Refresh the leave list (the month shown)
     */
    setRefreshKey((prev) => prev + 1);

    /*
     * Refresh authorization count
     */
    dispatch(getAuthroizationTaskCount());
  };

  const columns = leavesColumns();

  /* ============================================================
     CLEAR FILTERS
  ============================================================ */

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
  };

  /* ============================================================
     JSX
  ============================================================ */

  return (
    <>
      {(loading || modalLoading) && <EportalPageLoader />}
      {/* ======================================================
          PAGE HEADER
      ====================================================== */}

      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>Leaves Request</h4>
          </div>
        </div>

        <BreadcrumbNav
          items={[
            {
              text: "Home",
              link: portalHome,
            },

            {
              text: "Leaves Request",
            },
          ]}
        />
      </div>

      {/* ======================================================
          MAIN CARD
      ====================================================== */}

      <ActivityPageLayout
        calendarTitle="Select Leave Date"
        calendarSubtitle="Select a date to apply for leave"
        calendar={
          <SDLCalendar
            mode="inline"
            openModal={openModal}
            onMonthChange={(first) =>
              setViewMonth(`${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}`)
            }
          />
        }
      >
              <ActivitySectionHead
                title="Leave Requests"
                subtitle={
                  period === "year"
                    ? `All your leaves in ${viewYear} (the year shown in the calendar)`
                    : `Your leaves in ${monthLabel} (the month shown in the calendar)`
                }
                actions={periodButtons}
              />

              {/* The month's totals, so taken leaves and LWP show at a glance. */}
              {listIsCurrent && !loading && (
                <div className="leave-month-summary" aria-live="polite">
                  <span className="leave-month-label">
                    Taken in {periodLabel}:{" "}
                    <strong className="leave-month-total">{dayCount(monthTotals.takenDays)}</strong>
                  </span>
                  {Object.entries(monthTotals.taken).map(([code, n]) => (
                    <span key={code} className={`leave-month-chip is-${String(code).toLowerCase()}`}>
                      {code} <strong>{n}</strong>
                    </span>
                  ))}
                  {monthTotals.absentDays > 0 && (
                    <span
                      className="leave-month-label leave-month-absent ms-2"
                      title="Working days with no attendance and no leave: counted as LWP if no CL, PL or SL is left"
                    >
                      Absent: <strong>{dayCount(monthTotals.absentDays)}</strong>
                    </span>
                  )}
                  {monthTotals.waitingDays > 0 && (
                    <span className="leave-month-label ms-2">
                      Waiting for approval: <strong>{dayCount(monthTotals.waitingDays)}</strong>
                    </span>
                  )}
                  {Object.entries(monthTotals.waiting).map(([code, n]) => (
                    <span key={code} className={`leave-month-chip is-waiting is-${String(code).toLowerCase()}`}>
                      {code} <strong>{n}</strong>
                    </span>
                  ))}
                </div>
              )}

              <div className="position-relative flex-grow-1">
                {/* =================================================
                    SEARCH + STATUS FILTER
                ================================================= */}

                <ActivityFilterBar
                  searchValue={searchQuery}
                  onSearchChange={setSearchQuery}
                  searchPlaceholder="Search Leaves..."
                  statusValue={statusFilter}
                  onStatusChange={setStatusFilter}
                  statusOptions={statusOptions}
                  onReset={clearFilters}
                  resetDisabled={statusFilter === "ALL"}
                />

                <SDLDataTable
                  data={filteredData}
                  columns={columns}
                  className="eportal-fit-table leaves-request-table"
                  tableStyle={{ width: "100%", minWidth: "100%", tableLayout: "fixed" }}
                  scrollable={false}
                  loading={false}
                  emptyMessage={
                    loading || !listIsCurrent
                      ? " "
                      : searchQuery || statusFilter !== "ALL"
                      ? "No leaves match the selected filter"
                      : `No leaves in ${periodLabel}`
                  }
                  removableSort
                />
              </div>
      </ActivityPageLayout>

      {/* ======================================================
          LEAVE MODAL
      ====================================================== */}

      {modalState.isOpen && (
        <LeavesModal
          formSettings={formSettings}
          modalState={modalState}
          closeModal={closeModal}
          onSuccess={handleSuccess}
        />
      )}
    </>
  );
};

export default Leaves;
