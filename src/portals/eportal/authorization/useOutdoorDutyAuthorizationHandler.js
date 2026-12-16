import { useEffect, useState, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getAuthDataResponse } from "../store/ePortalAuthorizationDataSlice";
import { getAuthroizationTaskCount } from "../store/ePortalAuthorizationCountSlice";
import { useLocation } from "react-router-dom";
import { formatDashDate } from "../../../shared/utils/formatUtils";
import { handleError } from "../../../shared/services/errorHandler";
import { bulkGPAuth, bulkGPReviewRead } from "../services/outdoorDutyService";
import { confirmAction, notifyError, notifySuccess, notifyWarning } from "../../../shared/services/alertService";

export const useOutdoorDutyAuthorizationHandler = () => {
  const dispatch = useDispatch();
  const authODdata = useSelector((state) => state.eportalAuthData.data);
  const loading = useSelector((state) => state.eportalAuthData.loading);

  const [searchQuery, setSearchQuery] = useState("");
  const [listData, setListData] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedOutduty, setSelectedOutduty] = useState(null);
  const [showModal, setShowModal] = useState(false);
  // Selected task IDs (bulk approve / reject on 349, bulk mark as read on 21).
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  // Assuming your route is defined like: /eportal/taskauthorization/:taskId
  const location = useLocation();
  // pathname will be something like "/eportal/taskauthorization/21" or ".../349"

  const segments = location.pathname.split("/").filter(Boolean);
  const currentTaskId = segments[segments.length - 1]; // "21" or "349"

  useEffect(() => {
    // Cancel this load if the page closes or loads another list first,
    // so a stale request can't show an error or overwrite newer data.
    const load = dispatch(getAuthDataResponse({ task_id: currentTaskId }));
    load.unwrap().catch(error => handleError(error, { context: "Load outdoor duty requests", fallback: "Unable to load outdoor duty requests." }));
    return () => load.abort();
  }, [dispatch, refreshKey, currentTaskId]);

  useEffect(() => {
    let mounted = true;
    try {
      const flattened = (authODdata || []).map((item) => {
        const details = Array.isArray(item.DETAILS) ? {} : item.DETAILS || {};
        return {
          ...item,
          OUT_TYPE: details.OUT_TYPE || "",
          OUT_TYPE_TEXT: details.OUT_TYPE_TEXT || "",
          REMARKS: details.REMARKS || "",
          POST_REMARKS: details.POST_REMARKS || "",
          POST_REMARKS_DOC: details.POST_REMARKS_DOC || "",
          GPASS_DATE: details.GPASS_DATE || "",
          DETAIL_STATUS: details.STATUS || "",
        };
      });
      if (mounted) setListData(flattened);
    } catch (error) {
      handleError(error, { context: "Build outdoor duty requests rows", notify: false });
      if (mounted) setListData([]);
    }
    return () => {
      mounted = false;
    };
  }, [authODdata]);

  const filteredData = useMemo(() => {

    // Only the current route's task: 349 (requests), 21 (post remarks reviews) and
    // 22 (the employee's own post remarks) each have their own page and menu entry.
    const scopedData = listData.filter((item) => String(item.TASK_ID) === currentTaskId);

    if (!searchQuery.trim()) return scopedData;

    const query = searchQuery.trim().toLowerCase();
    return scopedData.filter(
      (item) =>
        (item.OUT_TYPE_TEXT || item.OUT_TYPE || "").toLowerCase().includes(query) ||
        (item.REMARKS || "").toLowerCase().includes(query) ||
        (item.REQUEST_FOR || "").toLowerCase().includes(query) ||
        (item.CREATED_BY || "").toLowerCase().includes(query),
    );
  }, [searchQuery, listData, currentTaskId]);

  // Bulk action of this list: approve / reject the requests (349), mark the post remarks
  // reviews as read (21), none on the employee's own tasks (22).
  const bulkMode = { 349: "approve", 21: "read" }[currentTaskId] || null;

  // Requests no longer listed are no longer selected.
  useEffect(() => {
    const ids = new Set(listData.map((row) => String(row.ID)));
    setSelectedIds((current) => new Set([...current].filter((id) => ids.has(id)))); // eslint-disable-line react-hooks/set-state-in-effect
  }, [listData]);

  const toggleSelected = useCallback((row) => {
    const id = String(row.ID);
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /** Header checkbox: ticks every listed request (after the search), or unticks them all. */
  const allListedSelected =
    filteredData.length > 0 && filteredData.every((row) => selectedIds.has(String(row.ID)));
  const toggleAllListed = useCallback(() => {
    setSelectedIds((current) => {
      const next = new Set(current);
      const ids = filteredData.map((row) => String(row.ID));
      const allSelected = ids.length > 0 && ids.every((id) => next.has(id));
      ids.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  }, [filteredData]);

  const selectedRows = useMemo(
    () => filteredData.filter((row) => selectedIds.has(String(row.ID))),
    [filteredData, selectedIds],
  );
  // Already approved / rejected earlier, task still open: approve / reject only closes the task.
  const selectedClosed = selectedRows.filter((row) => row.DETAIL_STATUS && row.DETAIL_STATUS !== "T");

  /** Approves ("A") or rejects ("R") the selected requests with one remark. Returns true when sent. */
  const submitBulk = useCallback(
    async (action, remarks) => {
      if (!selectedRows.length) return false;
      setBulkBusy(true);
      try {
        const response = await bulkGPAuth({ action, ids: selectedRows.map((row) => String(row.TRAN_CODE)), remarks });
        if (!response?.status) throw new Error(response?.message);
        const verb = action === "A" ? "approved" : "rejected";
        const skipped = response?.data?.skipped || [];
        if (skipped.length) {
          const lines = skipped.map((item) => `${item.name || item.id}: ${item.reason}`).join("\n");
          notifyWarning(`${response.message}\nNot ${verb}:\n${lines}`, "Some requests were skipped");
        } else {
          notifySuccess(response?.message || `Requests ${verb}.`);
        }
        setSelectedIds(new Set());
        setRefreshKey((prev) => prev + 1);
        dispatch(getAuthroizationTaskCount());
        return true;
      } catch (error) {
        notifyError(error?.message || "Unable to update the outdoor duty requests.");
        return false;
      } finally {
        setBulkBusy(false);
      }
    },
    [selectedRows, dispatch],
  );

  /** Marks the selected post remarks reviews as read, naming those with attachments first. */
  const markSelectedRead = useCallback(async () => {
    if (!selectedRows.length) return;
    const label = (row) => `${row.REQUEST_FOR || row.CREATED_BY} (${formatDashDate(row.GPASS_DATE)})`;
    const withFiles = selectedRows.filter((row) => row.POST_REMARKS_DOC);
    const count = selectedRows.length;
    const confirmed = await confirmAction(
      `Mark ${count} ${count === 1 ? "review" : "reviews"} as read?`,
      "The employees will be informed that you have read their remarks.",
      withFiles.length
        ? {
            note: `${withFiles.length} with attachments: ${withFiles.slice(0, 5).map(label).join(", ")}${
              withFiles.length > 5 ? ` and ${withFiles.length - 5} more` : ""
            }. Cancel if you want to open them first.`,
          }
        : {},
    );
    if (!confirmed) return;

    setBulkBusy(true);
    try {
      const response = await bulkGPReviewRead({ task_ids: selectedRows.map((row) => String(row.ID)) });
      const skipped = response?.data?.skipped || [];
      if (skipped.length) {
        const lines = skipped.map((item) => {
          const row = selectedRows.find((r) => String(r.ID) === String(item.id));
          return `${row ? label(row) : item.id}: ${item.reason}`;
        });
        notifyWarning(`${response.message}\n${lines.join("\n")}`, "Some reviews were skipped");
      } else if (!response?.status) {
        throw new Error(response?.message);
      } else {
        notifySuccess(response.message);
      }
      setSelectedIds(new Set());
      setRefreshKey((prev) => prev + 1);
      dispatch(getAuthroizationTaskCount());
    } catch (error) {
      notifyError(error?.message || "Unable to mark the remarks as read.");
    } finally {
      setBulkBusy(false);
    }
  }, [selectedRows, dispatch]);

  const openModal = useCallback((row = null) => {
    setSelectedOutduty(row || {});
    setShowModal(true);
  }, []);

  const closeModal = useCallback(() => {
    setSelectedOutduty(null);
    setShowModal(false);
  }, []);

  const handleModalSuccess = useCallback(() => {
    setRefreshKey((prev) => prev + 1);
    dispatch(getAuthroizationTaskCount());
  }, [dispatch]);

  return {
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
    bulkMode,
    selectedIds,
    selectedRows,
    selectedClosed,
    toggleSelected,
    allListedSelected,
    toggleAllListed,
    submitBulk,
    markSelectedRead,
    bulkBusy,
  };
};