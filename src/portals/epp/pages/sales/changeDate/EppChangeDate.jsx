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
import { getChangeDate, saveChangeDate } from "../../../services/eppChangeDateService";
import "../../vendor/common/vendorMaster.css";
import "../../../components/common/eppGetData.css";
import "./changeDate.css";

const keyOf = (r) => r.id;

/*
 * Sales > Transaction > Change Dispatch Date / Change Order Date (EppChangeDispDate, EppChangeOrderDate). Get Data
 * lists the chosen site's records of the EPP year that can still be re-dated (the backend's kind decides which); the
 * ticked ones get today's date (the year's last day once it's over). No site is chosen when the page opens.
 *   kind       "desp" | "order" (getChangeDate.php)
 *   title      the page title when the menu has none; dateLabel the date field's label
 *   noun       "despatch(es)"; emptyHint / emptyText the text before Get Data / for no rows
 *   columns    the table's columns after the tick column (rows: {id, site, date, saleOrder, custCode, custName})
 */
const EppChangeDate = ({ entry, kind, title, dateLabel, noun, emptyHint, emptyText, columns: cols }) => {
  const pageTitle = entry?.screen.name || title;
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
    getChangeDate(kind)
      .then((res) => {
        if (!live) return;
        setData(ok(res, "Unable to load the page."));
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: pageTitle, fallback: "Unable to load the page." });
        setData({ failed: true, sites: [], date: "" });
      });
    return () => {
      live = false;
    };
    // The page loads once; kind is fixed per page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getData = async () => {
    if (!site) {
      setSiteError("Please select the site.");
      return;
    }
    const mine = ++seq.current;
    setLoading(true);
    try {
      const d = ok(await getChangeDate(kind, site), `Unable to load the ${noun}.`);
      if (mine !== seq.current) return;
      setData((prev) => ({ ...prev, date: d.date, canEdit: d.canEdit }));
      setRows(d.rows || []);
      setTicked([]);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: pageTitle, fallback: `Unable to load the ${noun}.` });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const update = async () => {
    if (!ticked.length) return;
    const yes = await confirmAction(
      `Change the date of ${ticked.length} ${noun}?`,
      `They get the ${dateLabel.toLowerCase()} ${formatDashDate(data.date)}.`,
    );
    if (!yes) return;
    setBusy(true);
    try {
      const res = await saveChangeDate(kind, site, ticked);
      const d = ok(res, "Unable to change the date.");
      notifySuccess(res.message);
      setData((prev) => ({ ...prev, date: d.date }));
      setRows(d.rows || []);
      setTicked([]);
    } catch (error) {
      handleError(error, { context: pageTitle, fallback: "Unable to change the date." });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    seq.current++;
    setLoading(false);
    setSite("");
    setSiteError("");
    setRows(null);
    setTicked([]);
  };

  if (data === null) return <SDLPageLoader />;
  const canEdit = Boolean(data.canEdit) && !data.failed;

  const ticks = listTicks({ rows, ticked, setTicked, keyOf });
  const columns = [
    ...(canEdit
      ? [
          tickColumn({
            ...ticks,
            allDisabled: ticks.allDisabled || busy,
            allLabel: "Tick all",
            rowDisabled: () => busy,
            label: (r) => `Change ${r.id}`,
          }),
        ]
      : []),
    ...cols,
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
                {dateLabel} <span className="text-danger">*</span>
              </label>
              <input
                id="epp-cdd-date"
                type="text"
                className="form-control"
                value={formatDashDate(data.date)}
                disabled
                title={`The ticked ${noun} get this date (today)`}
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
            <div className="epp-cdd-empty">{emptyHint}</div>
          ) : (
            <>
              <div className="epp-cdd-count text-muted">
                {rows.length} {noun}
                {ticked.length > 0 && `, ${ticked.length} ticked`}
              </div>
              <SDLDataTable
                data={tickRows(rows, ticked, keyOf, { busy })}
                columns={columns}
                dataKey="id"
                rows={25}
                className="epp-cdd-table"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage={emptyText}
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

export default EppChangeDate;
