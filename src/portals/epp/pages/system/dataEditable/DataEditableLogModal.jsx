import { useEffect, useState } from "react";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import { handleError } from "../../../../../shared/services/errorHandler";
import { getDataEditableLog } from "../../../services/eppDataEditableService";
import EppModal from "../../../components/common/EppModal";

const Empty = ({ text }) => <span className="epp-de-null">{text}</span>;

const COLUMNS = [
  { field: "on", header: "Changed On", sortable: true, style: { whiteSpace: "nowrap" } },
  {
    field: "byName",
    header: "Changed By",
    sortable: true,
    body: (r) =>
      r.byName || r.by ? (
        <span className="text-nowrap">
          {r.byName || r.by}
          {r.byName && r.byName !== r.by && <span className="text-muted ms-1">({r.by})</span>}
        </span>
      ) : (
        <Empty text="—" />
      ),
  },
  { field: "column", header: "Column", sortable: true, className: "fw-semibold" },
  {
    field: "rowKey",
    header: "Record",
    sortable: true,
    className: "epp-de-log-key",
    body: (r) => r.rowKey || <Empty text="not recorded (old page)" />,
  },
  { field: "oldValue", header: "Old Value", className: "epp-de-log-old", body: (r) => (r.oldValue === "" ? <Empty text="empty" /> : r.oldValue) },
  { field: "newValue", header: "New Value", className: "epp-de-log-new", body: (r) => (r.newValue === "" ? <Empty text="empty" /> : r.newValue) },
];

/*
 * Change History of the Editable screen (BCS_INLINE_LOG) for a table, latest first: when,
 * who, which record (the row's key), which column, old and new value. Standard table and
 * search (SDLDataTable / SDLSearch). load: the request (Dynamic Form passes its own, checked
 * against its screen).
 */
const DataEditableLogModal = ({ table, onClose, load = getDataEditableLog }) => {
  const [data, setData] = useState(null); // {rows, limited} | {failed}
  const [search, setSearch] = useState("");
  const [paging, setPaging] = useState({ first: 0, rows: 10 });

  useEffect(() => {
    let active = true;
    load(table)
      .then((res) => {
        if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to load the change log."), { data: res });
        if (active) setData(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Change history", fallback: "Unable to load the change log." });
        setData({ failed: true, rows: [] });
      });
    return () => {
      active = false;
    };
  }, [table, load]);

  const q = search.trim().toLowerCase();
  const rows = (data?.rows || []).filter(
    (r) => !q || [r.column, r.rowKey, r.oldValue, r.newValue, r.by, r.byName, r.on].some((v) => String(v).toLowerCase().includes(q)),
  );

  return (
    <EppModal title="Change History" subtitle={table} size="xl" onClose={onClose} footer={<CancelButton onClick={onClose}>Close</CancelButton>}>
      {!data ? (
        <div className="text-center text-muted py-4">Loading...</div>
      ) : data.failed ? (
        <div className="text-center text-muted py-4">Unable to load the change log. Close and try again.</div>
      ) : (
        <>
          <div className="epp-de-log-tools">
            <span className="text-muted">
              {rows.length} change(s){data.limited ? " · latest 1000 shown" : ""}
            </span>
            <SDLSearch
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPaging((p) => ({ ...p, first: 0 }));
              }}
              placeholder="Search the changes..."
              className="mb-0"
            />
          </div>
          <SDLDataTable
            data={rows}
            columns={COLUMNS}
            dataKey="id"
            first={paging.first}
            rows={paging.rows}
            onPage={(e) => setPaging({ first: e.first, rows: e.rows })}
            removableSort
            tableStyle={{ minWidth: "800px" }}
            emptyMessage={data.rows.length ? "No change matches the search." : "No changes logged for this table yet."}
          />
        </>
      )}
    </EppModal>
  );
};

export default DataEditableLogModal;
