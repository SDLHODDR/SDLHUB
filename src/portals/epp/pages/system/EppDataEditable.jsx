import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import EditButton from "../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getDataEditableRows } from "../../services/eppDataEditableService";
import DataEditableRowModal from "./dataEditable/DataEditableRowModal";
import { typeLabel } from "./dataEditable/dataEditableUtils";
import "../../components/common/eppPickerLayout.css";
import "./codeTable/eppCodeTable.css";
import "./dataEditable/eppDataEditable.css";

const PAGE_SIZES = [10, 25, 50, 100];
const SAMPLE = "SELECT * FROM BCS_WORK_ORDER WHERE SITE_CODE = 'OPLBG'";

/** Page numbers around the current one: [1, "…", 4, 5, 6, "…", 20]. */
const pageList = (current, count) => {
  const pages = new Set([1, count, current - 1, current, current + 1].filter((p) => p >= 1 && p <= count));
  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i && p - sorted[i - 1] > 1 ? ["…", p] : [p]));
};

/*
 * EPP > System > Data Process > Editable (old data_editable.php): type a SELECT on an EPP
 * table, browse its rows (paged, searched and sorted on the server) and correct a row in a
 * popup (Edit, or double-click a row). Rows can be changed only when the query reads one
 * table with its primary key; the server says why not otherwise. Password / OTP columns are
 * never shown. Every change is logged (BCS_INLINE_LOG).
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

  const sortBy = (name) =>
    changeView(
      view.sortField !== name
        ? { sortField: name, sortDesc: false, first: 0 }
        : view.sortDesc
          ? { sortField: "", sortDesc: false, first: 0 }
          : { sortDesc: true, first: 0 },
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
  const pageCount = meta ? Math.max(1, Math.ceil(meta.filtered / view.rows)) : 1;
  const currentPage = Math.floor(view.first / view.rows) + 1;
  const from = meta?.filtered ? view.first + 1 : 0;
  const to = meta ? Math.min(view.first + view.rows, meta.filtered) : 0;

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
                rows={3}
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
                  <span className="epp-de-badge is-ok">
                    Editable · key {meta.keys.join(", ")}
                  </span>
                ) : (
                  <span className="epp-de-badge is-view" title={meta.reason}>
                    View only · {meta.reason}
                  </span>
                )}
                <div className="epp-de-tools">
                  <label className="epp-de-size">
                    Show
                    <select
                      className="form-select form-select-sm"
                      value={view.rows}
                      onChange={(event) => changeView({ rows: Number(event.target.value), first: 0 })}
                    >
                      {PAGE_SIZES.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <input
                    type="search"
                    className="form-control form-control-sm epp-de-search"
                    placeholder="Search in these rows..."
                    value={searchText}
                    onChange={(event) => setSearchText(event.target.value)}
                    aria-label="Search"
                  />
                </div>
              </div>

              <div className={`epp-de-table-wrap${loading ? " is-loading" : ""}`}>
                <table className="table epp-de-grid">
                  <thead>
                    <tr>
                      {meta.editable && <th className="epp-de-act" aria-label="Edit" />}
                      {meta.columns.map((c) => {
                        const sorted = view.sortField === c.name;
                        return (
                          <th key={c.name} title={`${c.name} · ${typeLabel(c)}`} aria-sort={sorted ? (view.sortDesc ? "descending" : "ascending") : "none"}>
                            <button type="button" className="epp-de-sort" onClick={() => !c.secret && sortBy(c.name)} disabled={c.secret}>
                              {c.key && <i className="ti ti-key me-1" />}
                              {c.name}
                              <i
                                className={`ti ms-1 ${sorted ? (view.sortDesc ? "ti-arrow-down" : "ti-arrow-up") : "ti-arrows-sort epp-de-sort-idle"}`}
                              />
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {meta.rows.map((row, index) => (
                      <tr
                        key={`${view.first}-${index}`}
                        className={index === flash ? "is-flash" : ""}
                        onDoubleClick={(event) =>
                          meta.editable &&
                          setModal({ row, index, focusColumn: event.target.closest("td")?.dataset.col || "" })
                        }
                      >
                        {meta.editable && (
                          <td className="epp-de-act">
                            <EditButton
                              onClick={() => setModal({ row, index, focusColumn: "" })}
                              ariaLabel={`Edit row ${view.first + index + 1}`}
                            />
                          </td>
                        )}
                        {meta.columns.map((c) => {
                          const v = row[c.name];
                          const numeric = ["NUMBER", "FLOAT"].includes(c.type);
                          return (
                            <td
                              key={c.name}
                              data-col={c.name}
                              className={`${numeric ? "text-end" : ""}${c.key ? " is-key" : ""}`}
                              title={v && v.length > 30 ? v : undefined}
                            >
                              {c.secret ? (
                                <span className="epp-de-null">hidden</span>
                              ) : v === "" || v == null ? (
                                <span className="epp-de-null">—</span>
                              ) : c.type === "DATE" && v.endsWith(" 00:00:00") ? (
                                v.slice(0, 10)
                              ) : (
                                v
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {!meta.rows.length && (
                      <tr>
                        <td colSpan={meta.columns.length + 1} className="text-center text-muted py-4">
                          {view.search ? "No rows match the search." : "The query returned no rows."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="epp-de-pager">
                <span>
                  Showing {from.toLocaleString()} to {to.toLocaleString()} of {meta.filtered.toLocaleString()} rows
                  {meta.filtered !== meta.total && ` (filtered from ${meta.total.toLocaleString()})`}
                </span>
                <nav aria-label="Pages">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={currentPage <= 1 || loading}
                    onClick={() => changeView({ first: view.first - view.rows })}
                  >
                    Previous
                  </button>
                  {pageList(currentPage, pageCount).map((p, i) =>
                    p === "…" ? (
                      <span key={`gap-${i}`} className="epp-de-gap">
                        …
                      </span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        className={`btn btn-sm${p === currentPage ? " is-current" : ""}`}
                        disabled={loading}
                        onClick={() => p !== currentPage && changeView({ first: (p - 1) * view.rows })}
                      >
                        {p.toLocaleString()}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={currentPage >= pageCount || loading}
                    onClick={() => changeView({ first: view.first + view.rows })}
                  >
                    Next
                  </button>
                </nav>
              </div>
            </>
          )}
        </div>
      </div>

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
