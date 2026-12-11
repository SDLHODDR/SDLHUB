import { useEffect, useMemo, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { isoToDate } from "../../../../../shared/utils/formatUtils";
import { getSiteRegNos } from "../../../services/eppSiteRegNoService";
import EppAddButton from "../../../components/common/EppAddButton";
import SiteRegNoModal from "./SiteRegNoModal";
import "./eppSiteRegNo.css";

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

/*
 * Sites > Registration Details tab: the open site's registrations (BCS_SITE_REGNO: GSTIN, PAN, TAN, ...),
 * with Add New / Edit in the Site Reg No. popup (the Site Reg No. screen merged into Sites). Rows are
 * never deleted; a registration past its valid-upto date is marked Expired.
 */
const SiteRegDetails = ({ siteCode }) => {
  const [page, setPage] = useState(null); // {rows, sites, companies, refCodes, sizes}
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

  const rows = useMemo(() => (page?.rows || []).filter((r) => r.siteCode === siteCode), [page, siteCode]);
  const today = todayIso();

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
    { header: "Description", field: "usage", body: (row) => row.usage || "-", style: { minWidth: "150px" } },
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
          <EditButton onClick={() => setModal({ row })} ariaLabel={`Edit ${row.refCode}`} />
        </div>
      ),
      style: { width: "80px", textAlign: "center" },
    },
  ];

  return (
    <>
      <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
        <h6 className="epp-ct-section mb-0">
          <i className="ti ti-certificate" /> Registrations of {siteCode}
          {page && <span className="epp-mst-count">{rows.length}</span>}
        </h6>
        <EppAddButton onClick={() => setModal({ row: null })} disabled={!page || page.failed} />
      </div>
      <SDLDataTable
        data={rows}
        columns={columns}
        loading={page === null}
        dataKey="id"
        paginator={false}
        rowClassName={(row) => (row.id === highlight ? "epp-srn-saved" : "")}
        removableSort
        tableStyle={{ minWidth: "1250px" }}
        emptyMessage='No registrations for this site. Click "Add New" to add one.'
      />

      {modal && page && (
        <SiteRegNoModal
          row={modal.row}
          siteCode={modal.row ? undefined : siteCode}
          page={page}
          onClose={() => setModal(null)}
          onSaved={(data) => {
            setPage(data);
            setModal(null);
            setHighlight(data?.saved || "");
          }}
        />
      )}
    </>
  );
};

export default SiteRegDetails;
