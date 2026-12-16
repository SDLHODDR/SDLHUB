import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import EditButton from "../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { getR4Targets } from "../../services/eppR4TargetService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import R4TargetModal from "./targetCapturing/R4TargetModal";
import "../../components/common/eppPickerLayout.css";
import "./codeTable/eppCodeTable.css";
import "./targetCapturing/eppTargetCapturing.css";

const PAGE_SIZES = [10, 25, 50, 100];
const money = (value) =>
  value === "" || value == null
    ? ""
    : Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Rows matching the filters: MIS flag and search text. */
const filterRows = (rows, { search, flag }) => {
  const query = search.trim().toLowerCase();
  return rows.filter((r) => {
    if (flag && r.values.MIS_FLAG !== flag) return false;
    if (!query) return true;
    return [r.values.STATE_CODE, r.values.DESCR, r.stateName].some((v) => String(v || "").toLowerCase().includes(query));
  });
};

/*
 * EPP > System > Masters > Target Capturing (BCS_R4_TGT; the old EPP had no page for it).
 * The regional targets of the R4 sales report: one row per state, grouped there by MIS flag,
 * with the target value in lakhs. Add New / Edit open a popup; rows are never deleted.
 * The filters start empty: every region is listed until the user narrows it.
 */
const EppTargetCapturing = ({ entry }) => {
  const [page, setPage] = useState(null); // {rows, fields, states}
  const [search, setSearch] = useState("");
  const [flag, setFlag] = useState("");
  const [paging, setPaging] = useState({ first: 0, rows: 50 });
  const [modal, setModal] = useState(null); // {row} (row null = add)
  const [highlight, setHighlight] = useState("");

  useEffect(() => {
    let active = true;
    getR4Targets()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the targets.");
        if (active) setPage(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load R4 targets", fallback: "Unable to load the targets." });
        setPage({ rows: [], fields: [], states: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => page?.rows || [], [page]);
  const visibleRows = useMemo(() => filterRows(rows, { search, flag }), [rows, search, flag]);
  const flagOptions = useMemo(
    () =>
      [...new Set(rows.map((r) => r.values.MIS_FLAG).filter(Boolean))]
        .sort()
        .map((f) => ({ value: f, label: `MIS Flag ${f}` })),
    [rows],
  );
  const total = useMemo(() => visibleRows.reduce((sum, r) => sum + (Number(r.values.TGT_VAL) || 0), 0), [visibleRows]);
  const has = useMemo(() => new Set((page?.fields || []).map((f) => f.name)), [page]);

  const firstPage = () => setPaging((prev) => ({ ...prev, first: 0 }));

  const handleSaved = (data) => {
    setPage(data);
    setModal(null);
    setHighlight(data?.saved || "");
    const saved = data?.rows?.find((r) => r.id === data?.saved);
    if (!saved) return;
    const filters = { search: "", flag: flag && saved.values.MIS_FLAG !== flag ? "" : flag };
    setSearch("");
    setFlag(filters.flag);
    const index = filterRows(data.rows, filters).indexOf(saved);
    setPaging((prev) => ({ ...prev, first: Math.floor(Math.max(index, 0) / prev.rows) * prev.rows }));
  };

  const num = (name, header, width) =>
    has.has(name) && {
      header,
      field: `values.${name}`,
      sortable: true,
      alignHeader: "right",
      body: (row) => <span className="epp-r4-num">{money(row.values[name])}</span>,
      style: { width, textAlign: "right" },
    };
  const plain = (name, header, width) =>
    has.has(name) && { header, field: `values.${name}`, sortable: true, style: { width, whiteSpace: "nowrap" } };

  const columns = [
    { header: "#", body: (_row, options) => options.rowIndex + 1, style: { width: "55px" } },
    plain("MIS_FLAG", "MIS Flag", "110px"),
    plain("SR_NO", "Seq", "70px"),
    {
      header: "State",
      field: "values.STATE_CODE",
      sortable: true,
      body: (row) => (
        <>
          <span className="epp-r4-state">{row.values.STATE_CODE}</span>
          {row.stateName && <span className="text-muted ms-1">{row.stateName}</span>}
        </>
      ),
      style: { minWidth: "180px" },
    },
    plain("DESCR", "Description", "120px"),
    num("TGT_VAL", "Target (lakhs)", "140px"),
    num("OP_PENDING", "Op. Pending", "120px"),
    plain("PRD_CODE", "Period", "90px"),
    plain("MTH", "Month", "80px"),
    {
      header: "Action",
      alignHeader: "center",
      body: (row) => (
        <div className="d-flex justify-content-center">
          <EditButton onClick={() => setModal({ row })} ariaLabel={`Edit ${row.values.STATE_CODE}`} />
        </div>
      ),
      style: { width: "80px", textAlign: "center" },
    },
  ].filter(Boolean);

  const pageTitle = entry?.screen.name || "Target Capturing";

  if (page === null) return <SDLPageLoader />;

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
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              Regional Targets
              <span className="epp-mst-count">{visibleRows.length}</span>
              <span className="epp-r4-total">
                Total <b>{money(total)}</b> lakhs
              </span>
            </h5>
            <div className="epp-mst-actions epp-r4-actions">
              <EppChangeLogButton screen="edit_target_capturing" disabled={page.failed} />
              <div className="epp-r4-filter">
                <SDLReactSelect
                  value={flag}
                  options={flagOptions}
                  onChange={(next) => {
                    setFlag(next || "");
                    firstPage();
                  }}
                  placeholder="MIS Flag"
                />
              </div>
              <SDLSearch
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  firstPage();
                }}
                placeholder="Search state or description..."
                className="mb-0"
              />
              <EppAddButton onClick={() => setModal({ row: null })} disabled={page.failed} />
            </div>
          </div>

          <SDLDataTable
            data={visibleRows}
            columns={columns}
            rows={paging.rows}
            first={paging.first}
            onPage={(event) => setPaging({ first: event.first, rows: event.rows })}
            rowsPerPageOptions={PAGE_SIZES}
            paginator={visibleRows.length > PAGE_SIZES[1]}
            dataKey="id"
            rowClassName={(row) => (row.id === highlight ? "epp-r4-saved" : "")}
            removableSort
            tableStyle={{ minWidth: "900px" }}
            emptyMessage={rows.length ? "No target matches the filters." : 'No targets yet. Click "Add New" to add one.'}
          />
        </div>
      </div>

      {modal && (
        <R4TargetModal
          row={modal.row}
          fields={page.fields}
          states={page.states}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </>
  );
};

export default EppTargetCapturing;
