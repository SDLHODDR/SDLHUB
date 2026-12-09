import { useEffect, useState, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getAuthDataResponse } from "../store/ePortalAuthorizationDataSlice";
import { getAuthroizationTaskCount } from "../store/ePortalAuthorizationCountSlice";
import { handleError } from "../../../shared/services/errorHandler";
import { bulkTBAuth } from "../services/ticketbookingService";
import { notifyError, notifySuccess } from "../../../shared/services/alertService";

export const useTicketBookingAuthorizationHandler = () => {
  const dispatch = useDispatch();
  const authTBdata = useSelector((state) => state.eportalAuthData.data);
  const loading = useSelector((state) => state.eportalAuthData.loading);

  const [searchQuery, setSearchQuery] = useState("");
  const [listData, setListData] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedTicketBooking, setSelectedTicketBooking] = useState(null);
  const [showModal, setShowModal] = useState(false);

  // Selected approval tasks (EPT_USER_TASKS.ID) for group / bulk authorize or reject.
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    // Cancel this load if the page closes or loads another list first,
    // so a stale request can't show an error or overwrite newer data.
    const load = dispatch(getAuthDataResponse({ task_id: 346 }));
    load.unwrap().catch(error => handleError(error, { context: "Load ticket booking requests", fallback: "Unable to load ticket booking requests." }));
    return () => load.abort();
  }, [dispatch, refreshKey]);

  useEffect(() => {
    let mounted = true;
    try {
      const flattened = (authTBdata || []).map((item) => {
        const details = Array.isArray(item.DETAILS) ? {} : item.DETAILS || {};
        return {
          ...item,
          SITE_CODE: item.SITE_CODE || details.SITE_CODE || "",
          REQ_DATE: details.REQ_DATE || "",
          REMARKS: details.REMARKS || "",
          TRVL_CLASS: details.TRVL_CLASS || "",
          PERSON_NAME: details.PERSON_NAME || "",
          TRVL_MODE: details.TRVL_MODE || "",
          TRVL_DATE: details.TRVL_DATE || "",
          TRVL_FROM_LOC: details.TRVL_FROM_LOC || "",
          TRVL_TO_LOC: details.TRVL_TO_LOC || "",
          TRVL_FT_NAME: details.TRVL_FT_NAME || "",
          TRVL_FT_NO: details.TRVL_FT_NO || "",
          TTNT_DEPR_TIME: details.TTNT_DEPR_TIME || "",
          TTNT_ARVL_TIME: details.TTNT_ARVL_TIME || "",
          DETAIL_STATUS: details.STATUS || "",
        };
      });
      if (mounted) setListData(flattened);
    } catch (error) {
      handleError(error, { context: "Build ticket booking requests rows", notify: false });
      if (mounted) setListData([]);
    }
    return () => {
      mounted = false;
    };
  }, [authTBdata]);

  const filteredData = useMemo(() => {
    if (!searchQuery.trim()) return listData;
    const query = searchQuery.trim().toLowerCase();
    return listData.filter(
      (item) =>
        (item.REMARKS || "").toLowerCase().includes(query) ||
        (item.REQUEST_FOR || "").toLowerCase().includes(query) ||
        (item.CREATED_BY || "").toLowerCase().includes(query) ||
        (item.SITE_CODE || "").toLowerCase().includes(query) ||
        (item.TRVL_FROM_LOC || "").toLowerCase().includes(query) ||
        (item.TRVL_TO_LOC || "").toLowerCase().includes(query),
    );
  }, [searchQuery, listData]);

  // Listed requests grouped by the person travelling (one trip often has several tickets),
  // in travel date order, so a whole trip can be authorized together.
  const groups = useMemo(() => {
    const byPerson = new Map();
    filteredData.forEach((row) => {
      const key = (row.REQUEST_FOR || row.PERSON_NAME || "-").trim().toUpperCase();
      if (!byPerson.has(key)) byPerson.set(key, { key, name: row.REQUEST_FOR || row.PERSON_NAME || "-", rows: [] });
      byPerson.get(key).rows.push(row);
    });
    const travelTime = (row) => new Date(row.TRVL_DATE || 0).getTime() || 0;
    return [...byPerson.values()]
      .map((g) => ({ ...g, rows: [...g.rows].sort((a, b) => travelTime(a) - travelTime(b)) }))
      .sort((a, b) => travelTime(a.rows[0]) - travelTime(b.rows[0]));
  }, [filteredData]);

  // Requests no longer listed (decided, or hidden by the search) are no longer selected.
  useEffect(() => {
    const ids = new Set(filteredData.map((row) => String(row.ID)));
    setSelectedIds((current) => { // eslint-disable-line react-hooks/set-state-in-effect
      const next = new Set([...current].filter((id) => ids.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [filteredData]);

  const isSelected = useCallback((row) => selectedIds.has(String(row.ID)), [selectedIds]);

  const toggleSelected = useCallback((row) => {
    const id = String(row.ID);
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /** Ticks (or unticks, when all are ticked) every request in the given rows. */
  const toggleRows = useCallback((rows) => {
    const ids = rows.map((row) => String(row.ID));
    setSelectedIds((current) => {
      const next = new Set(current);
      const all = ids.length > 0 && ids.every((id) => next.has(id));
      ids.forEach((id) => (all ? next.delete(id) : next.add(id)));
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  const selectedRows = useMemo(
    () => filteredData.filter((row) => selectedIds.has(String(row.ID))),
    [filteredData, selectedIds],
  );

  /** Authorizes ("A") or rejects ("R") the selected requests with one remark. Returns true when sent. */
  const submitBulk = useCallback(
    async (action, remarks) => {
      if (!selectedRows.length) return false;
      setBulkBusy(true);
      try {
        const response = await bulkTBAuth({
          action,
          remarks,
          task_ids: selectedRows.map((row) => String(row.ID)),
        });
        const skipped = response?.data?.skipped || [];
        if (response?.status) {
          notifySuccess(response.message);
        } else {
          notifyError(response?.message || "Unable to update the ticket requests.");
        }
        if (response?.status || skipped.length) {
          setSelectedIds(new Set());
          setRefreshKey((prev) => prev + 1);
          dispatch(getAuthroizationTaskCount());
        }
        return Boolean(response?.status);
      } catch (error) {
        handleError(error, { context: "Bulk ticket authorization", fallback: "Unable to update the ticket requests." });
        return false;
      } finally {
        setBulkBusy(false);
      }
    },
    [selectedRows, dispatch],
  );

  const openModal = useCallback((row = null) => {
    setSelectedTicketBooking(row || {});
    setShowModal(true);
  }, []);

  const closeModal = useCallback(() => {
    setSelectedTicketBooking(null);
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
  };
};