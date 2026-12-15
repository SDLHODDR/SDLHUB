import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import EditButton from "../../../../shared/components/buttons/EditButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { isoToDate } from "../../../../shared/utils/formatUtils";
import { getSiteRegNos } from "../../services/eppSiteRegNoService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import SiteRegNoModal from "./siteRegNo/SiteRegNoModal";
import "../../components/common/eppPickerLayout.css";
import "./codeTable/eppCodeTable.css";
import "./siteRegNo/eppSiteRegNo.css";

const PAGE_SIZES = [10, 25, 50, 100];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-05" -> "05-Dec-2026" ("" stays ""). */
const showDate = (iso) => {
  const d = isoToDate(iso);
  return d ? `${String(d.getDate()).padStart(2, "0")}-${MONTHS[d.getMonth()]}-${d.getFullYear()}` : "";
};
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Rows matching the filters: company, site and search text. */
const filterRows = (rows, { company, site, search }) => {
  const query = search.trim().toLowerCase();
  return rows.filter((r) => {
    if (company && r.finEntity !== company) return false;
    if (site && r.siteCode !== site) return false;
    if (!query) return true;
    return [r.siteCode, r.siteName, r.refCode, r.refName, r.regNo, r.usage].some((v) =>
      String(v || "")
        .toLowerCase()
        .includes(query),
    );
  });
};

/*
 * EPP > System > FinEnt Master > Site Reg No. (BCS_SITE_REGNO; the old EPP had no page for it).
 * The sites' registration numbers (GSTIN, PAN, TAN, ...) with their dates. Filter by company
 * and site, search; Add New / Edit open a popup; rows are never deleted. A registration past
 * its valid-upto date is marked Expired. The filters start empty: every row is listed.
 */
const EppSiteRegNo = ({ entry }) => {
  const [page, setPage] = useState(null); // {rows, sites, companies, refCodes, sizes}
  const [company, setCompany] = useState("");
  const [site, setSite] = useState("");
  const [search, setSearch] = useState("");
  const [paging, setPaging] = useState({ first: 0, rows: 25 });
  const [modal, setModal] = useState(null); // {row} (row null = add)
  const [highlight, setHighlight] = useState("");

  useEffect(() => {
    let active = true;
    getSiteRegNos()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the registrations.");
        if (active) setPage(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load site registrations", fallback: "Unable to load the registrations." });
        setPage({ rows: [], sites: [], companies: [], refCodes: [], sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => page?.rows || [], [page]);
  const visibleRows = useMemo(() => filterRows(rows, { company, site, search }), [rows, company, site, search]);
  // Companies that have registrations or sites; sites of the chosen company.
  const companyOptions = useMemo(() => {
    const used = new Set([...rows.map((r) => r.finEntity), ...(page?.sites || []).map((s) => s.finEntity)]);
    return (page?.companies || []).filter((c) => used.has(c.value));
  }, [page, rows]);
  const siteOptions = useMemo(
    () => (page?.sites || []).filter((s) => !company || s.finEntity === company),
    [page, company],
  );
  const today = todayIso();

  const firstPage = () => setPaging((prev) => ({ ...prev, first: 0 }));

  const handleSaved = (data) => {
    setPage(data);
    setModal(null);
    setHighlight(data?.saved || "");
    const saved = data?.rows?.find((r) => r.id === data?.saved);
    if (!saved) return;
    // Keep the filters when they still show the saved row; otherwise clear the ones that hide it.
    const filters = {
      company: company && saved.finEntity !== company ? "" : company,
      site: site && saved.siteCode !== site ? "" : site,
      search: "",
    };
    setCompany(filters.company);
    setSite(filters.site);
    setSearch("");
    const index = filterRows(data.rows, filters).indexOf(saved);
    setPaging((prev) => ({ ...prev, first: Math.floor(Math.max(index, 0) / prev.rows) * prev.rows }));
  };

  const dateCol = (name, header) => ({
    header,
    field: name,
    sortable: true,
    body: (row) => showDate(row[name]) || <span className="text-muted">-</span>,
    style: { width: "125px", whiteSpace: "nowrap" },
  });

  const columns = [
    { header: "#", body: (_row, options) => options.rowIndex + 1, style: { width: "55px" } },
    {
      header: "Site",
      field: "siteCode",
      sortable: true,
      body: (row) => (
        <>
          <span className="epp-srn-strong">{row.siteCode}</span>
          {row.siteName && <div className="text-muted small">{row.siteName}</div>}
        </>
      ),
      style: { minWidth: "170px" },
    },
    { header: "Company", field: "finEntity", sortable: true, style: { width: "100px" } },
    {
      header: "Reference",
      field: "refCode",
      sortable: true,
      body: (row) => (
        <>
          {row.refCode}
          {row.refName && row.refName !== row.refCode && <div className="text-muted small">{row.refName}</div>}
        </>
      ),
      style: { minWidth: "120px" },
    },
    {
      header: "Registration No.",
      field: "regNo",
      sortable: true,
      body: (row) => <span className="epp-srn-strong">{row.regNo}</span>,
      style: { minWidth: "170px" },
    },
    dateCol("regDate", "Reg. Date"),
    {
      ...dateCol("validUpto", "Valid Upto"),
      body: (row) =>
        row.validUpto ? (
          <>
            {showDate(row.validUpto)}
            {row.validUpto < today && <Badge text="Expired" className="bg-danger ms-1" />}
          </>
        ) : (
          <span className="text-muted">-</span>
        ),
      style: { width: "170px", whiteSpace: "nowrap" },
    },
    dateCol("renewDate", "Renewal Date"),
    dateCol("renewApplied", "Renewal Applied"),
    {
      header: "Display",
      field: "display",
      body: (row) => (row.display === "Y" ? "Yes" : row.display === "N" ? "No" : <span className="text-muted">-</span>),
      style: { width: "85px" },
    },
    {
      header: "Status",
      field: "status",
      body: (row) =>
        row.status === "A" ? (
          <Badge text="Active" className="bg-success" />
        ) : (
          <Badge text={row.status === "t" ? "Pending" : row.status || "-"} className="bg-warning" />
        ),
      style: { width: "95px" },
    },
    {
      header: "Action",
      alignHeader: "center",
      body: (row) => (
        <div className="d-flex justify-content-center">
          <EditButton onClick={() => setModal({ row })} ariaLabel={`Edit ${row.siteCode} ${row.refCode}`} />
        </div>
      ),
      style: { width: "80px", textAlign: "center" },
    },
  ];

  const pageTitle = entry?.screen.name || "Site Reg No.";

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
            { text: entry?.menu.name || "FinEnt Master" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              Site Registrations
              <span className="epp-mst-count">{visibleRows.length}</span>
            </h5>
            <div className="epp-mst-actions epp-srn-actions">
              <EppChangeLogButton screen="edit_site_regno" disabled={page.failed} />
              <div className="epp-srn-filter">
                <SDLReactSelect
                  value={company}
                  options={companyOptions}
                  onChange={(next) => {
                    setCompany(next || "");
                    if (next && site && !page.sites.some((s) => s.value === site && s.finEntity === next)) setSite("");
                    firstPage();
                  }}
                  placeholder="All companies"
                />
              </div>
              <div className="epp-srn-filter">
                <SDLReactSelect
                  value={site}
                  options={siteOptions}
                  onChange={(next) => {
                    setSite(next || "");
                    firstPage();
                  }}
                  placeholder="All sites"
                />
              </div>
              <SDLSearch
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  firstPage();
                }}
                placeholder="Search registration..."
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
            rowClassName={(row) => (row.id === highlight ? "epp-srn-saved" : "")}
            removableSort
            tableStyle={{ minWidth: "1300px" }}
            emptyMessage={
              rows.length ? "No registration matches the filters." : 'No registrations yet. Click "Add New" to add one.'
            }
          />
        </div>
      </div>

      {modal && (
        <SiteRegNoModal
          row={modal.row}
          siteCode={modal.row ? undefined : site}
          page={page}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </>
  );
};

export default EppSiteRegNo;
