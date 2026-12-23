import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import UpdateButton from "../../../../../shared/components/buttons/UpdateButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppPageHeader from "../../../components/common/EppPageHeader";
import { listTicks, tickColumn, tickRows } from "../../../components/common/eppTickColumn";
import { ok } from "../../outward/outwardUtils";
import { getDispDate, saveDispDate } from "../../../services/eppDispDateService";
import "../../vendor/common/vendorMaster.css";
import "../../../components/common/eppGetData.css";
import "./dispDate.css";

const keyOf = (r) => r.despId;

/*
 * Sales > Transaction > Change Dispatch Date (old so_change_disp_date.php). Get Data lists a site's despatches of the
 * EPP year not yet authorized and without items; the ticked ones get today's date (the year's last day once it's over).
 */
const EppChangeDispDate = ({ entry }) => {
  const [data, setData] = useState(null);
  const [site, setSite] = useState("");
  const [siteError, setSiteError] = useState("");
  const [rows, setRows] = useState(null); // null: Get Data not pressed yet
  const [ticked, setTicked] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    let live = true;
    getDispDate()
      .then((res) => {
        if (!live) return;
        const d = ok(res, "Unable to load the page.");
        setData(d);
        setSite(d.site || "");
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Change Dispatch Date", fallback: "Unable to load the page." });
        setData({ failed: true, sites: [], date: "" });
      });
    return () => {
      live = false;
    };
  }, []);

  const getData = async () => {
    if (!site) {
      setSiteError("Please select the site.");
      return;
    }
    const mine = ++seq.current;
    setLoading(true);
    try {
      const d = ok(await getDispDate(site), "Unable to load the despatches.");
      if (mine !== seq.current) return;
      setData((prev) => ({ ...prev, date: d.date, canEdit: d.canEdit }));
      setRows(d.rows || []);
      setTicked([]);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Change Dispatch Date", fallback: "Unable to load the despatches." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const update = async () => {
    if (!ticked.length) return;
    const yes = await confirmAction(
      `Change the date of ${ticked.length} despatch(es)?`,
      `They get the despatch date ${formatDashDate(data.date)}.`,
    );
    if (!yes) return;
    setBusy(true);
    try {
      const res = await saveDispDate(site, ticked);
      const d = ok(res, "Unable to change the despatch date.");
      notifySuccess(res.message);
      setData((prev) => ({ ...prev, date: d.date }));
      setRows(d.rows || []);
      setTicked([]);
    } catch (error) {
      handleError(error, { context: "Change Dispatch Date", fallback: "Unable to change the despatch date." });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    seq.current++;
    setLoading(false);
    setSite(data?.site || "");
    setSiteError("");
    setRows(null);
    setTicked([]);
  };

  const pageTitle = entry?.screen.name || "Change Dispatch Date";
  if (data === null) return <SDLPageLoader />;
  const canEdit = Boolean(data.canEdit) && !data.failed;

  const ticks = listTicks({ rows, ticked, setTicked, keyOf });
  const columns = [
    ...(canEdit
      ? [
          tickColumn({
            ...ticks,
            allDisabled: ticks.allDisabled || busy,
            allLabel: "Tick every despatch",
            rowDisabled: () => busy,
            label: (r) => `Change ${r.despId}`,
          }),
        ]
      : []),
    { field: "site", header: "Site Code", style: { width: "110px" } },
    { field: "despId", header: "Desp ID", style: { width: "130px" }, className: "fw-semibold" },
    { header: "Desp Date", body: (r) => formatDashDate(r.date), style: { width: "120px" } },
    { field: "saleOrder", header: "Sales Order", style: { width: "130px" } },
    { field: "custCode", header: "Code", style: { width: "110px" } },
    { field: "custName", header: "Customer Name" },
  ];

  return (
    <>
      <EppPageHeader title={pageTitle} />

      <div className="card">
        <div className="card-body">
          <div className="epp-cdd-filter">
            <div className="epp-cdd-site">
              <label className="form-label">
                Site Code <span className="text-danger">*</span>
              </label>
              <SDLReactSelect
                value={site}
                options={data.sites || []}
                onChange={(next) => {
                  setSite(next || "");
                  setSiteError("");
                  setRows(null);
                  setTicked([]);
                }}
                hasError={Boolean(siteError)}
                isDisabled={data.failed || loading || busy}
              />
              {siteError && <div className="text-danger small mt-1">{siteError}</div>}
            </div>
            <div className="epp-cdd-date">
              <label className="form-label" htmlFor="epp-cdd-date">
                Dispatch Date <span className="text-danger">*</span>
              </label>
              <input
                id="epp-cdd-date"
                type="text"
                className="form-control"
                value={formatDashDate(data.date)}
                disabled
                title="The ticked despatches get this date (today)"
              />
            </div>
            <button
              type="button"
              className="btn btn-primary epp-get-btn"
              onClick={getData}
              disabled={data.failed || loading || busy}
            >
              Get Data
            </button>
          </div>

          {loading || busy ? (
            <div className="py-4 text-center">
              <SDLPageLoader />
            </div>
          ) : rows === null ? (
            <div className="epp-cdd-empty">
              Choose the site and press Get Data to list its despatches without items that aren't authorized.
            </div>
          ) : (
            <>
              <div className="epp-cdd-count text-muted">
                {rows.length} despatch(es){ticked.length > 0 && `, ${ticked.length} ticked`}
              </div>
              <SDLDataTable
                data={tickRows(rows, ticked, keyOf, { busy })}
                columns={columns}
                dataKey="despId"
                rows={25}
                className="epp-cdd-table"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage="No despatches without items for this site."
              />
            </>
          )}

          <div className="epp-vnd-form-actions">
            {canEdit && rows !== null && (
              <UpdateButton onClick={update} isSubmitting={busy} disabled={!ticked.length || loading} />
            )}
            <CancelButton onClick={reset} disabled={busy} />
          </div>
        </div>
      </div>
    </>
  );
};

export default EppChangeDispDate;
