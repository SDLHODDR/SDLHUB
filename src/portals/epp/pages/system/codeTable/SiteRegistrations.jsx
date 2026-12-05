import { useEffect, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { handleError } from "../../../../../shared/services/errorHandler";
import { getSiteRegistrations } from "../../../services/eppCodeTableService";

/*
 * Sites: the open site's registrations (BCS_SITE_REGNO), listed as on the old site.php.
 * Read-only here: the old page's "Add Registrations" also raised an EPP task, not ported yet.
 */
const SiteRegistrations = ({ siteCode }) => {
  const [rows, setRows] = useState(null); // null = loading

  useEffect(() => {
    let active = true;
    getSiteRegistrations(siteCode)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the registrations.");
        if (active) setRows(res.data || []);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load site registrations", fallback: "Unable to load the registrations." });
        setRows([]);
      });
    return () => {
      active = false;
    };
  }, [siteCode]);

  const columns = [
    {
      header: "Reference Code",
      field: "refCode",
      sortable: true,
      body: (row) => (
        <>
          <b>{row.refCode}</b>
          {row.refName && <span className="text-muted ms-1">{row.refName}</span>}
        </>
      ),
      style: { minWidth: "200px" },
    },
    { header: "Registration No.", field: "regNo", sortable: true, style: { minWidth: "160px" } },
    { header: "Registration Date", field: "regDate", style: { width: "150px", whiteSpace: "nowrap" } },
    { header: "Description", field: "usage", style: { minWidth: "200px" } },
    { header: "Display", field: "display", style: { width: "90px", textAlign: "center" }, alignHeader: "center" },
  ];

  return (
    <div className="epp-ct-extra">
      <h6 className="epp-ct-section">
        <i className="ti ti-certificate" /> Registrations
        {rows && <span className="epp-mst-count">{rows.length}</span>}
      </h6>
      <SDLDataTable
        data={rows || []}
        columns={columns}
        loading={rows === null}
        dataKey="refCode"
        paginator={false}
        tableStyle={{ minWidth: "760px" }}
        emptyMessage="No registrations for this site."
      />
    </div>
  );
};

export default SiteRegistrations;
