import { useEffect, useState, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getAuthDataResponse } from "../store/ePortalAuthorizationDataSlice";
import { getAuthroizationTaskCount } from "../store/ePortalAuthorizationCountSlice";
import { useLocation } from "react-router-dom";
import { handleError } from "../../../shared/services/errorHandler";
import { bulkGPAuth } from "../services/outdoorDutyService";
import { notifyError, notifySuccess, notifyWarning } from "../../../shared/services/alertService";

export const useOutdoorDutyAuthorizationHandler = () => {
  const dispatch = useDispatch();
  const authODdata = useSelector((state) => state.eportalAuthData.data);
  const loading = useSelector((state) => state.eportalAuthData.loading);

  const [searchQuery, setSearchQuery] = useState("");
  const [listData, setListData] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedOutduty, setSelectedOutduty] = useState(null);
  const [showModal, setShowModal] = useState(false);
  // Selected request IDs (bulk approve / reject on the Outdoor Duty Authorization list, 349).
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

    // Scope to the current route's task. The Outdoor Duty page (349) also lists the
    // post meeting remarks reviews (21) and the employee's own remarks task (22),
    // which getTable.php returns with it (and the badge counts under it).
    const pageTasks = currentTaskId === "349" ? ["349", "21", "22"] : [currentTaskId];
    const scopedData = listData.filter((item) => pageTasks.includes(String(item.TASK_ID)));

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

  // Bulk approve / reject only on the approval list (not the post remarks reviews 21 / 22).
  const bulkEnabled = currentTaskId === "349";

  // Requests no longer listed are no longer selected.
  useEffect(() => {
    const ids = new Set(listData.map((row) => String(row.TRAN_CODE)));
    setSelectedIds((current) => new Set([...current].filter((id) => ids.has(id)))); // eslint-disable-line react-hooks/set-state-in-effect
  }, [listData]);

  const toggleSelected = useCallback((row) => {
    const id = String(row.TRAN_CODE);
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Only approval rows (349) can be bulk approved / rejected; review rows share the request ID.
  const approvalRows = useMemo(() => filteredData.filter((row) => String(row.TASK_ID) === "349"), [filteredData]);

  /** Header checkbox: ticks every listed request (after the search), or unticks them all. */
  const allListedSelected =
    approvalRows.length > 0 && approvalRows.every((row) => selectedIds.has(String(row.TRAN_CODE)));
  const toggleAllListed = useCallback(() => {
    setSelectedIds((current) => {
      const next = new Set(current);
      const ids = approvalRows.map((row) => String(row.TRAN_CODE));
      const allSelected = ids.length > 0 && ids.every((id) => next.has(id));
      ids.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  }, [approvalRows]);

  const selectedRows = useMemo(
    () => approvalRows.filter((row) => selectedIds.has(String(row.TRAN_CODE))),
    [approvalRows, selectedIds],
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
    bulkEnabled,
    selectedIds,
    selectedRows,
    selectedClosed,
    toggleSelected,
    allListedSelected,
    toggleAllListed,
    submitBulk,
    bulkBusy,
  };
};