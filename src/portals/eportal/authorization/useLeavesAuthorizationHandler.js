import { useEffect, useState, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getAuthDataResponse } from "../store/ePortalAuthorizationDataSlice";
import { getAuthroizationTaskCount } from "../store/ePortalAuthorizationCountSlice";
import { handleError } from "../../../shared/services/errorHandler";
import { getLeaveAuthInsights, bulkLeaveAuth } from "../services/leavesService";
import { notifyError, notifySuccess, notifyWarning } from "../../../shared/services/alertService";

export const useLeavesAuthorizationHandler = () => {
  const dispatch = useDispatch();
  const authLRdata = useSelector((state) => state.eportalAuthData.data);
  const loading = useSelector((state) => state.eportalAuthData.loading);

  const [searchQuery, setSearchQuery] = useState("");
  const [listData, setListData] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedLeaves, setSelectedLeaves] = useState(null);
  const [showModal, setShowModal] = useState(false);

  // Checks per request (lr_auth_insights.php), by request ID (TRAN_CODE).
  const [insights, setInsights] = useState({});
  const [insightsLoading, setInsightsLoading] = useState(false);
  // Selected request IDs (kept across filters and searches).
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    // Cancel this load if the page closes or loads another list first,
    // so a stale request can't show an error or overwrite newer data.
    const load = dispatch(getAuthDataResponse({ task_id: 109 }));
    load.unwrap().catch(error => handleError(error, { context: "Load leave requests", fallback: "Unable to load leave requests." }));
    return () => load.abort();
  }, [dispatch, refreshKey]);

  useEffect(() => {
    let mounted = true;
    try {
      const flattened = (authLRdata || []).map((item) => {
        const details = Array.isArray(item.DETAILS) ? {} : item.DETAILS || {};
        return {
          ...item,
          LVE_DATE_FR: details.LVE_DATE_FR || "",
          LVE_DATE_TO: details.LVE_DATE_TO || "",
          LVE_START_ON: details.LVE_START_ON || "",
          LVE_END_ON: details.LVE_END_ON || "",
          REMARKS: details.REMARKS || "",
          LVE_CODE: details.LVE_CODE || "",
          TOTAL_DAYS: details.TOTAL_DAYS || "",
          REASON: details.REASON || "",
          status: details.status || "",
          STATUS: details.STATUS || "",
          statusColor: details.statusColor || "",
        };
      });
      if (mounted) setListData(flattened);
    } catch (error) {
      handleError(error, { context: "Build leave requests rows", notify: false });
      if (mounted) setListData([]);
    }
    return () => {
      mounted = false;
    };
  }, [authLRdata]);

  // The checks for the listed requests, loaded whenever the list changes.
  useEffect(() => {
    const ids = listData.map((row) => String(row.TRAN_CODE)).filter(Boolean);
    if (!ids.length) {
      setInsights({}); // eslint-disable-line react-hooks/set-state-in-effect
      return undefined;
    }
    let active = true;
    setInsightsLoading(true);
    getLeaveAuthInsights({ ids })
      .then((response) => {
        if (!active) return;
        const items = response?.data?.items || [];
        setInsights(Object.fromEntries(items.map((item) => [String(item.id), item])));
      })
      .catch((error) => {
        if (active) handleError(error, { context: "Load leave checks", fallback: "Unable to load the leave checks." });
      })
      .finally(() => {
        if (active) setInsightsLoading(false);
      });
    // Requests no longer listed are no longer selected.
    setSelectedIds((current) => new Set([...current].filter((id) => ids.includes(id))));
    return () => {
      active = false;
    };
  }, [listData]);

  /**
   * "ready" (can be approved in bulk, maybe with a warning), "review" (a check stops the bulk
   * approval), "closed" (already decided) or "" while loading.
   */
  const rowState = useCallback(
    (row) => {
      const item = insights[String(row.TRAN_CODE)];
      if (!item) return "";
      // Task still open, but the request was already decided (nothing to approve).
      if (item.closed) return "closed";
      return item.exceptions.some((exception) => exception.blocksBulk) ? "review" : "ready";
    },
    [insights],
  );

  const filteredData = useMemo(() => {
    if (!searchQuery.trim()) return listData;
    const query = searchQuery.trim().toLowerCase();
    return listData.filter(
      (item) =>
        (item.REMARKS || "").toLowerCase().includes(query) ||
        (item.REQUEST_FOR || "").toLowerCase().includes(query) ||
        (item.LVE_CODE || "").toLowerCase().includes(query) ||
        (item.CREATED_BY || "").toLowerCase().includes(query),
    );
  }, [searchQuery, listData]);

  const toggleSelected = useCallback((row) => {
    const id = String(row.TRAN_CODE);
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /** Header checkbox: ticks every listed request (after the search), or unticks them all. */
  const allListedSelected =
    filteredData.length > 0 && filteredData.every((row) => selectedIds.has(String(row.TRAN_CODE)));
  const toggleAllListed = useCallback(() => {
    setSelectedIds((current) => {
      const next = new Set(current);
      const ids = filteredData.map((row) => String(row.TRAN_CODE));
      const allSelected = ids.length > 0 && ids.every((id) => next.has(id));
      ids.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  }, [filteredData]);

  const selectedRows = useMemo(
    () => listData.filter((row) => selectedIds.has(String(row.TRAN_CODE))),
    [listData, selectedIds],
  );
  const selectedReady = selectedRows.filter((row) => rowState(row) === "ready");
  // Selected requests already decided whose task is still open: approve / reject only closes the task.
  const selectedClosed = selectedRows.filter((row) => rowState(row) === "closed");

  const afterBulk = useCallback(
    (response, verb) => {
      const skipped = response?.data?.skipped || [];
      const done = response?.data?.done || [];
      if (skipped.length) {
        const lines = skipped.map((item) => `${item.name || item.id}: ${item.reason}`).join("\n");
        notifyWarning(`${done.length} ${verb}. Not ${verb}:\n${lines}`, "Some requests were skipped");
      } else {
        notifySuccess(response?.message || `${done.length} ${verb}.`);
      }
      setSelectedIds(new Set());
      setRefreshKey((prev) => prev + 1);
      dispatch(getAuthroizationTaskCount());
    },
    [dispatch],
  );

  /**
   * Approves the selected requests that no check stops (the others stay pending), and
   * closes the tasks of selected requests that were already decided, with the remark from
   * the bulk popup saved on each. Returns true when the request was sent.
   */
  const approveSelected = useCallback(
    async (remarks) => {
      const rows = [...selectedReady, ...selectedClosed];
      if (!rows.length) return false;
      setBulkBusy(true);
      try {
        const response = await bulkLeaveAuth({ action: "A", ids: rows.map((row) => String(row.TRAN_CODE)), remarks });
        if (!response?.status) throw new Error(response?.message);
        afterBulk(response, "approved");
        return true;
      } catch (error) {
        notifyError(error?.message || "Unable to approve the leave requests.");
        return false;
      } finally {
        setBulkBusy(false);
      }
    },
    [selectedReady, selectedClosed, afterBulk],
  );

  /** Rejects every selected request, with the remark from the bulk popup saved on each. */
  const rejectSelected = useCallback(
    async (remarks) => {
      if (!selectedRows.length) return false;
      setBulkBusy(true);
      try {
        const response = await bulkLeaveAuth({ action: "R", ids: selectedRows.map((row) => String(row.TRAN_CODE)), remarks });
        if (!response?.status) throw new Error(response?.message);
        afterBulk(response, "rejected");
        return true;
      } catch (error) {
        notifyError(error?.message || "Unable to reject the leave requests.");
        return false;
      } finally {
        setBulkBusy(false);
      }
    },
    [selectedRows, afterBulk],
  );

  const openModal = useCallback((row = null) => {
    setSelectedLeaves(row || {});
    setShowModal(true);
  }, []);

  const closeModal = useCallback(() => {
    setSelectedLeaves(null);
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
    insights,
    insightsLoading,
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
  };
};