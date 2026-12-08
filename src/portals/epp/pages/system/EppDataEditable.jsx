import { useEffect, useRef, useState } from "react";
import { OverlayTrigger, Tooltip } from "react-bootstrap";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import EditButton from "../../../../shared/components/buttons/EditButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import { handleError } from "../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getDataEditableRows } from "../../services/eppDataEditableService";
import DataEditableChangeLogModal from "./dataEditable/DataEditableChangeLogModal";
import DataEditableLogModal from "./dataEditable/DataEditableLogModal";
import DataEditableRowModal from "./dataEditable/DataEditableRowModal";
import { typeLabel } from "./dataEditable/dataEditableUtils";
import "../../components/common/eppPickerLayout.css";
import "./codeTable/eppCodeTable.css";
import "./dataEditable/eppDataEditable.css";

const PAGE_SIZES = [10, 25, 50, 100];
const SAMPLE = "SELECT * FROM BCS_WORK_ORDER WHERE SITE_CODE = 'OPLBG'";

/*
 * EPP > System > Data Process > Editable (old data_editable.php): type a SELECT on an EPP
 * table, browse its rows (paged, searched and sorted on the server) and correct a row in a
 * popup (Edit, or double-click a row). Rows can be changed only when the query reads one
 * table with its primary key; the server says why not otherwise. Password / OTP columns are
 * never shown. Every change is logged (BCS_INLINE_LOG) with the row's key: "Change History"
 * shows the table's log; "Change Log" all tables' changes by date and user. Paging, sorting and search run on the server (standard SDLDataTable
 * paging bar and SDLSearch box).
 */
const EppDataEditable = ({ entry }) => {
  const [text, setText] = useState("");
  const [queryError, setQueryError] = useState("");
  const [run, setRun] = useState(null); // { query, id } the query shown
  const [view, setView] = useState({ first: 0, rows: 25, search: "", sortField: "", sortDesc: false });
  const [searchText, setSearchText] = useState("");
  const [result, setResult] = useState(null); // server answer for `run` + `view`
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null); // { row, index, focusColumn }
  const [log, setLog] = useState(false); // Change History open
  const [allLog, setAllLog] = useState(false); // Change Log (all tables) open
  const [flash, setFlash] = useState(-1); // index of the row just saved
  const textRef = useRef(null);

  // Load the page whenever the query or the view changes.
  useEffect(() => {
    if (!run) return undefined;
    let active = true;
    getDataEditableRows({ query: run.query, ...view })
      .then((res) => {
        if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to run the query."), { data: res });
        if (!active) return;
        setResult(res.data);
        setQueryError("");
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        const message = error?.data?.errors?.query;
        if (message) {
          setQueryError(message);
          setResult(null);
          textRef.current?.focus();
        } else handleError(error, { context: "Run query", fallback: "Unable to run the query." });
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [run, view]);

  // Search as the user types (after a pause).
  useEffect(() => {
    if (searchText === view.search) return undefined;
    const t = setTimeout(() => {
      setLoading(true);
      setView((prev) => ({ ...prev, search: searchText, first: 0 }));
    }, 400);
    return () => clearTimeout(t);
  }, [searchText, view.search]);

  const runQuery = () => {
    const query = text.trim();
    if (!query) {
      setQueryError("Please enter a SELECT query.");
      textRef.current?.focus();
      return;
    }
    if (!/^select\s/i.test(query)) {
      setQueryError("Only a SELECT query can be run.");
      textRef.current?.focus();
      return;
    }
    setQueryError("");
    setLoading(true);
    setSearchText("");
    setFlash(-1);
    setView((prev) => ({ ...prev, first: 0, search: "", sortField: "", sortDesc: false }));
    setRun((prev) => ({ query, id: (prev?.id || 0) + 1 }));
  };

  const clearAll = () => {
    setText("");
    setQueryError("");
    setRun(null);
    setResult(null);
    setSearchText("");
    setFlash(-1);
    setView((prev) => ({ ...prev, first: 0, search: "", sortField: "", sortDesc: false }));
    textRef.current?.focus();
  };

  const changeView = (patch) => {
    setLoading(true);
    setFlash(-1);
    setView((prev) => ({ ...prev, ...patch }));
  };

  // PrimeReact sort: 1 ascending, -1 descending, 0 / null off (removableSort).
  const onSort = (event) =>
    changeView(
      event.sortOrder ? { sortField: event.sortField, sortDesc: event.sortOrder === -1, first: 0 } : { sortField: "", sortDesc: false, first: 0 },
    );

  const onSaved = (row) => {
    const index = modal.index;
    setModal(null);
    if (row) {
      setResult((prev) => ({ ...prev, rows: prev.rows.map((r, i) => (i === index ? row : r)) }));
      setFlash(index);
    }
  };

  const pageTitle = entry?.screen.name || "Editable";
  const meta = result;

  const cellBody = (c) => (row) => {
    const v = row[c.name];
    if (c.secret) return <span className="epp-de-null">hidden</span>;
    if (v === "" || v == null) return <span className="epp-de-null">—</span>;
    const text = c.type === "DATE" && v.endsWith(" 00:00:00") ? v.slice(0, 10) : v;
    return <span title={v.length > 30 ? v : undefined}>{text}</span>;
  };
  const columns = meta
    ? [
        ...(meta.editable
          ? [
              {
                key: "__edit",
                header: "",
                frozen: true,
                className: "epp-de-act",
                headerClassName: "epp-de-act",
                body: (row) => (
                  <EditButton
                    onClick={() => setModal({ row, index: meta.rows.indexOf(row), focusColumn: "" })}
                    ariaLabel={`Edit row ${view.first + meta.rows.indexOf(row) + 1}`}
                  />
                ),
              },
            ]
          : []),
        ...meta.columns.map((c) => ({
          field: c.name,
          header: (
            <span title={`${c.name} · ${typeLabel(c)}`}>
              {c.key && <i className="ti ti-key me-1" />}
              {c.name}
            </span>
          ),
          sortable: !c.secret,
          body: cellBody(c),
          className: `${["NUMBER", "FLOAT"].includes(c.type) ? "text-end" : ""}${c.key ? " is-key" : ""}`,
          headerClassName: ["NUMBER", "FLOAT"].includes(c.type) ? "epp-de-num-head" : "",
        })),
      ]
    : [];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "System" },
            { text: entry?.menu.name || "Data Process" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <form
            className="epp-de-query"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              runQuery();
            }}
          >
            <div className="epp-de-query-box">
              <label className="form-label" htmlFor="epp-de-sql">
                SELECT Query<span className="text-danger ms-1">*</span>
                <span className="epp-de-hint ms-2">One table of EPP · Ctrl+Enter to run</span>
              </label>
              <textarea
                id="epp-de-sql"
                ref={textRef}
                className={`form-control epp-de-sql${queryError ? " is-invalid" : ""}`}
                rows={2}
                spellCheck={false}
                placeholder={SAMPLE}
                value={text}
                onChange={(event) => {
                  setText(event.target.value.replace(/;/g, ""));
                  setQueryError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                    event.preventDefault();
                    runQuery();
                  }
                }}
              />
              {queryError && <div className="invalid-feedback d-block">{queryError}</div>}
            </div>
            <div className="epp-de-query-btns">
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? "Loading..." : "Load Data"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={clearAll} disabled={loading}>
                Clear
              </button>
              <OverlayTrigger placement="top" overlay={<Tooltip id="epp-de-changelog-tip">Change Log</Tooltip>}>
                <button
                  type="button"
                  className="btn epp-de-log-btn epp-de-icon-btn"
                  onClick={() => setAllLog(true)}
                  aria-label="Change Log"
                >
                  <i className="ti ti-history" />
                </button>
              </OverlayTrigger>
            </div>
          </form>

          {!meta && !loading && (
            <div className="epp-de-empty">
              <b>Type a SELECT and press Load Data</b>
              <span>
                e.g. <code>{SAMPLE}</code>. To change rows, select from one table and include its key columns.
              </span>
            </div>
          )}

          {meta && (
            <>
              <div className="epp-de-info">
                <span className="epp-de-table">
                  <i className="ti ti-table me-1" />
                  {meta.table}
                </span>
                <span className="epp-mst-count">{meta.total.toLocaleString()}</span>
                {meta.editable ? (
                  <span className="epp-de-badge is-ok">Editable · key {meta.keys.join(", ")}</span>
                ) : (
                  <span className="epp-de-badge is-view" title={meta.reason}>
                    View only · {meta.reason}
                  </span>
                )}
                <button type="button" className="btn btn-sm epp-de-log-btn" onClick={() => setLog(true)}>
                  <i className="ti ti-history me-1" />
                  Change History
                </button>
                <div className="epp-de-tools">
                  <SDLSearch value={searchText} onChange={setSearchText} placeholder="Search in these rows..." className="mb-0" />
                </div>
              </div>

              <SDLDataTable
                data={meta.rows}
                columns={columns}
                loading={loading}
                lazy
                paginator
                totalRecords={meta.filtered}
                first={view.first}
                rows={view.rows}
                rowsPerPageOptions={PAGE_SIZES}
                onPage={(event) => changeView({ first: event.first, rows: event.rows })}
                sortField={view.sortField || undefined}
                sortOrder={view.sortField ? (view.sortDesc ? -1 : 1) : 0}
                onSort={onSort}
                removableSort
                scrollHeight="calc(100vh - 380px)"
                tableStyle={{ minWidth: "900px" }}
                rowClassName={(row) => (meta.rows.indexOf(row) === flash ? "is-flash" : "")}
                onRowDoubleClick={(event) =>
                  meta.editable &&
                  setModal({
                    row: event.data,
                    index: meta.rows.indexOf(event.data),
                    focusColumn: "",
                  })
                }
                emptyMessage={view.search ? "No rows match the search." : "The query returned no rows."}
                className="epp-de-dt"
              />
              {meta.filtered !== meta.total && (
                <div className="epp-de-filtered">
                  {meta.filtered.toLocaleString()} of {meta.total.toLocaleString()} rows match the search.
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {log && meta && <DataEditableLogModal table={meta.table} onClose={() => setLog(false)} />}
      {allLog && <DataEditableChangeLogModal onClose={() => setAllLog(false)} />}

      {modal && meta && (
        <DataEditableRowModal
          query={run.query}
          meta={meta}
          row={modal.row}
          focusColumn={modal.focusColumn}
          onClose={() => setModal(null)}
          onSaved={onSaved}
        />
      )}
    </>
  );
};

export default EppDataEditable;
