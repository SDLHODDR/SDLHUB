import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import EditButton from "../../../../shared/components/buttons/EditButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { getSysParams } from "../../services/eppSysParamService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import SysParamModal from "./sysParams/SysParamModal";
import "../../components/common/eppPickerLayout.css";
import "./sysParams/eppSysParams.css";

const PAGE_SIZES = [10, 25, 50, 100];
const ALL_SITES = "~"; // site filter: parameters common to every site (no site code)

/** Rows matching the filters: site ("" any, ALL_SITES common ones), status, search text. */
const filterRows = (rows, { search, site, status }) => {
  const query = search.trim().toLowerCase();
  return rows.filter((r) => {
    if (site && (site === ALL_SITES ? r.site !== "" : r.site !== site)) return false;
    if (status && r.status !== status) return false;
    if (!query) return true;
    return [r.key, r.description, r.value, r.site].some((v) => v.toLowerCase().includes(query));
  });
};

/*
 * EPP > System > Masters > System Params (BCS_SYS_PARAMS; the old EPP had no page for it).
 * Settings the EPP programs read by key, e.g. acct_rnd, MRP_PERIOD, LEAVE. A parameter can
 * be for one site or for every site (no site), and a key can have several rows.
 * Add New / Edit open a popup; rows are never deleted - set them Inactive instead. The
 * filters start empty: every parameter is listed until the user narrows it.
 */
const EppSysParams = ({ entry }) => {
  const [page, setPage] = useState(null); // {rows, sites, statuses, sizes}
  const [search, setSearch] = useState("");
  const [site, setSite] = useState("");
  const [status, setStatus] = useState("");
  const [paging, setPaging] = useState({ first: 0, rows: 25 });
  const [modal, setModal] = useState(null); // {param} (param null = add)
  const [highlight, setHighlight] = useState(""); // rid of the row just saved

  useEffect(() => {
    let active = true;
    getSysParams()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the parameters.");
        if (active) setPage(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load system params", fallback: "Unable to load the parameters." });
        setPage({ rows: [], sites: [], statuses: [], sizes: { key: 15, description: 50, value: 500 } });
      });
    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => page?.rows || [], [page]);
  const siteLabel = useMemo(
    () => Object.fromEntries((page?.sites || []).map((s) => [s.value, s.label])),
    [page],
  );
  const siteFilterOptions = useMemo(
    () => [{ value: ALL_SITES, label: "All sites (common)" }, ...(page?.sites || []).map((s) => ({ value: s.value, label: s.value }))],
    [page],
  );

  const visibleRows = useMemo(() => filterRows(rows, { search, site, status }), [rows, search, site, status]);

  const firstPage = () => setPaging((prev) => ({ ...prev, first: 0 }));

  const handleSaved = (data) => {
    setPage(data);
    setModal(null);
    setHighlight(data?.saved || "");
    // Show the saved row: drop the filters that would hide it and open its page.
    const saved = data?.rows?.find((r) => r.rid === data?.saved);
    if (!saved) return;
    const filters = {
      search: "",
      site: filterRows([saved], { search: "", site, status: "" }).length ? site : "",
      status: filterRows([saved], { search: "", site: "", status }).length ? status : "",
    };
    setSearch(filters.search);
    setSite(filters.site);
    setStatus(filters.status);
    const index = filterRows(data.rows, filters).indexOf(saved);
    setPaging((prev) => ({ ...prev, first: Math.floor(Math.max(index, 0) / prev.rows) * prev.rows }));
  };

  const columns = [
    {
      header: "#",
      body: (_row, options) => options.rowIndex + 1,
      style: { width: "60px" },
    },
    {
      field: "key",
      header: "Key",
      sortable: true,
      body: (row) => <span className="epp-sysp-key">{row.key}</span>,
      style: { width: "170px" },
    },
    { field: "description", header: "Description", sortable: true, style: { minWidth: "220px" } },
    {
      field: "value",
      header: "Value",
      sortable: true,
      body: (row) => <span className="epp-sysp-val">{row.value}</span>,
      style: { minWidth: "220px" },
    },
    {
      field: "site",
      header: "Site",
      sortable: true,
      body: (row) =>
        row.site ? (
          <span title={siteLabel[row.site] || row.site}>{row.site}</span>
        ) : (
          <span className="text-muted">All sites</span>
        ),
      style: { width: "110px" },
    },
    {
      field: "status",
      header: "Status",
      sortable: true,
      body: (row) =>
        row.status === "A" ? (
          <Badge text="Active" className="bg-success" />
        ) : (
          <Badge text="Inactive" className="bg-secondary" />
        ),
      style: { width: "100px" },
    },
    {
      header: "Action",
      alignHeader: "center",
      body: (row) => (
        <div className="d-flex justify-content-center">
          <EditButton onClick={() => setModal({ param: row })} ariaLabel={`Edit ${row.key}`} />
        </div>
      ),
      style: { width: "80px", textAlign: "center" },
    },
  ];

  const pageTitle = entry?.screen.name || "System Params";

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
              Parameters
              <span className="epp-mst-count">{visibleRows.length}</span>
            </h5>
            <div className="epp-mst-actions epp-sysp-actions">
              <EppChangeLogButton screen="edit_sys_params" />
              <div className="epp-sysp-filter">
                <SDLReactSelect
                  value={site}
                  options={siteFilterOptions}
                  onChange={(next) => {
                    setSite(next || "");
                    firstPage();
                  }}
                  placeholder="Site"
                />
              </div>
              <div className="epp-sysp-filter epp-sysp-filter-sm">
                <SDLReactSelect
                  value={status}
                  options={page.statuses}
                  onChange={(next) => {
                    setStatus(next || "");
                    firstPage();
                  }}
                  placeholder="Status"
                />
              </div>
              <SDLSearch
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  firstPage();
                }}
                placeholder="Search key, description, value..."
                className="mb-0"
              />
              <EppAddButton onClick={() => setModal({ param: null })} />
            </div>
          </div>

          <SDLDataTable
            data={visibleRows}
            columns={columns}
            rows={paging.rows}
            first={paging.first}
            onPage={(event) => setPaging({ first: event.first, rows: event.rows })}
            rowsPerPageOptions={PAGE_SIZES}
            paginator={visibleRows.length > PAGE_SIZES[0]}
            dataKey="rid"
            rowClassName={(row) => (row.rid === highlight ? "epp-sysp-saved" : "")}
            removableSort
            tableStyle={{ minWidth: "900px" }}
            emptyMessage={
              rows.length ? "No parameter matches the filters." : 'No parameters yet. Click "Add New" to add one.'
            }
          />
        </div>
      </div>

      {modal && (
        <SysParamModal
          param={modal.param}
          sites={page.sites}
          statuses={page.statuses}
          sizes={page.sizes}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </>
  );
};

export default EppSysParams;
