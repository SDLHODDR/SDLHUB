import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import {
  confirmAdjBulk,
  getAdjBulkGrid,
  getAdjBulkRecord,
  getAdjBulkSetup,
  saveAdjBulk,
} from "../../../services/eppAdjIssueService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { ADI_STATUS_BADGE, amt2, qty3 } from "./adjIssueUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const CONTEXT = "Adjustment Issue - Receipt";
const EMPTY = { tranDate: "", itemSer: "", loc: "" };
const keyOf = (r) => `${r.itemCode}|${r.lot}|${r.bin}`;
const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;

/** The adjustment a counted quantity gives: { type: "Issue" | "Receipt" | "", qty }. */
const adjOf = (balance, counted) => {
  const c = String(counted ?? "").trim();
  if (c === "" || !QTY_RE.test(c)) return { type: "", qty: "" };
  const diff = Math.round((Number(balance) - Number(c)) * 1000) / 1000;
  if (diff > 0) return { type: "Issue", qty: diff };
  if (diff < 0) return { type: "Receipt", qty: -diff };
  return { type: "", qty: "" };
};

/*
 * EPP > Stores > Transaction > Adjustment Issue - Receipt (old adj_issue_receipt.php): a stock count. Choose the date,
 * item series and location and Get Data: every lot / bin of the series' items at the location with stock on the date.
 * Enter the counted quantity; less than the balance becomes a bulk Adjustment Issue line, more a bulk Adjustment
 * Receipt line (Save). Confirm posts both (the stock goes out / comes in), with no task, as the old page.
 * The picker at the top right opens any adjustment of the year: a New bulk one in the count grid, others read-only.
 */
const EppAdjBulk = ({ entry }) => {
  const [setup, setSetup] = useState(null); // getAdjBulkSetup response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [grid, setGrid] = useState(null); // { issueNo, receiptNo, rows } for `criteria`
  const [criteria, setCriteria] = useState(null); // the form the grid is of
  const [counts, setCounts] = useState({}); // key -> counted quantity text
  const [rowErrors, setRowErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [record, setRecord] = useState(null); // { adj, lines } (read-only view)
  const [picked, setPicked] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    getAdjBulkSetup()
      .then((res) => {
        if (!live) return;
        const s = ok(res, "Unable to load the page.");
        setSetup(s);
        setForm({ ...EMPTY, tranDate: s.newDate });
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: CONTEXT, fallback: "Unable to load the page." });
        setSetup({ failed: true, itemSers: [], locations: [], adjs: [] });
      });
    return () => {
      live = false;
    };
  }, []);

  const applyGrid = (g, crit) => {
    setGrid(g);
    setCriteria(crit);
    setCounts(Object.fromEntries(g.rows.filter((r) => r.quantity !== "").map((r) => [keyOf(r), qty3(r.quantity)])));
    setRowErrors({});
    setDirty(false);
  };

  const reset = () => {
    setForm({ ...EMPTY, tranDate: setup?.newDate || "" });
    setFormErrors({});
    setGrid(null);
    setCriteria(null);
    setCounts({});
    setRowErrors({});
    setDirty(false);
    setRecord(null);
    setPicked("");
    setSearch("");
  };

  const fetchGrid = async (crit) => {
    setLoading(true);
    try {
      applyGrid(ok(await getAdjBulkGrid(crit), "Unable to load the stock."), crit);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: CONTEXT, fallback: "Unable to load the stock." });
    } finally {
      setLoading(false);
    }
  };

  const getData = () => {
    const next = {};
    if (!form.tranDate) next.tranDate = "Please enter the date.";
    else if (setup.minDate && form.tranDate < setup.minDate) next.tranDate = "The date must be in the chosen year.";
    else if (setup.maxDate && form.tranDate > setup.maxDate)
      next.tranDate = "The date can't be in the future or after the chosen year.";
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    if (!form.loc) next.loc = "Please select the location.";
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setRecord(null);
    setPicked("");
    fetchGrid({ ...form });
  };

  const openRecord = async (id) => {
    if (!id) return;
    setPicked(id);
    setLoading(true);
    try {
      const rec = ok(await getAdjBulkRecord(id), "Unable to load the adjustment.");
      if (rec.adj.bulk && rec.adj.loc) {
        // A New bulk adjustment: its count grid.
        const crit = { tranDate: rec.adj.tranDate, itemSer: rec.adj.itemSer, loc: rec.adj.loc };
        setForm(crit);
        setFormErrors({});
        setRecord(null);
        applyGrid(ok(await getAdjBulkGrid(crit), "Unable to load the stock."), crit);
      } else {
        setGrid(null);
        setCriteria(null);
        setRecord(rec);
      }
    } catch (error) {
      handleError(error, { context: CONTEXT, fallback: "Unable to load the adjustment." });
    } finally {
      setLoading(false);
    }
  };

  const setCount = (row, value) => {
    const k = keyOf(row);
    setCounts((p) => ({ ...p, [k]: value }));
    setRowErrors((e) => ({ ...e, [k]: "" }));
    setDirty(true);
  };

  const save = async () => {
    const errs = {};
    grid.rows.forEach((r) => {
      const v = String(counts[keyOf(r)] ?? "").trim();
      if (v !== "" && !QTY_RE.test(v)) errs[keyOf(r)] = "0 or more, up to 3 decimals.";
    });
    setRowErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const res = await saveAdjBulk({
        ...criteria,
        lines: grid.rows
          .filter((r) => String(counts[keyOf(r)] ?? "").trim() !== "")
          .map((r) => ({ itemCode: r.itemCode, lot: r.lot, bin: r.bin, quantity: String(counts[keyOf(r)]).trim() })),
      });
      const g = ok(res, "Unable to save the adjustment.");
      notifySuccess(res.message);
      applyGrid(g, criteria);
      refreshPicker();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setRowErrors(fe);
      else handleError(error, { context: `Save ${CONTEXT}`, fallback: "Unable to save the adjustment." });
    } finally {
      setSaving(false);
    }
  };

  const confirm = async () => {
    const nos = [grid.issueNo && `Issue ${grid.issueNo}`, grid.receiptNo && `Receipt ${grid.receiptNo}`]
      .filter(Boolean)
      .join(" and ");
    const yes = await confirmAction(
      "Confirm the adjustment?",
      `${nos} (every location of this date and item series) will be posted to the stock. This can't be undone.`,
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await confirmAdjBulk(criteria);
      const g = ok(res, "Unable to confirm the adjustment.");
      notifySuccess(res.message);
      applyGrid(g, criteria);
      refreshPicker();
    } catch (error) {
      handleError(error, { context: CONTEXT, fallback: "Unable to confirm the adjustment." });
    } finally {
      setSaving(false);
    }
  };

  // New numbers go into the picker.
  const refreshPicker = () => {
    getAdjBulkSetup()
      .then((res) => {
        const s = ok(res, "");
        setSetup((p) => ({ ...p, adjs: s.adjs }));
      })
      .catch(() => {});
  };

  const rows = useMemo(() => {
    if (!grid) return [];
    const q = search.trim().toLowerCase();
    return grid.rows
      .filter((r) => !q || `${r.itemCode} ${r.descr} ${r.lot} ${r.bin}`.toLowerCase().includes(q))
      .map((r) => {
        const count = counts[keyOf(r)] ?? "";
        return {
          ...r,
          key: keyOf(r),
          count,
          adj: adjOf(r.balance, count),
          err: rowErrors[keyOf(r)] || "",
          busy: saving,
        };
      });
  }, [grid, counts, search, rowErrors, saving]);

  const totals = useMemo(() => {
    const t = { Issue: 0, Receipt: 0 };
    (grid?.rows || []).forEach((r) => {
      const a = adjOf(r.balance, counts[keyOf(r)]);
      if (a.type) t[a.type] += a.qty * (Number(r.mrp) || 0);
    });
    return t;
  }, [grid, counts]);

  const pageTitle = entry?.screen.name || CONTEXT;
  if (setup === null) return <SDLPageLoader />;

  const locked = Boolean(grid) || loading || saving;
  const num = (header, body, width = "105px", extra = {}) => ({
    header,
    body,
    style: { width },
    className: "text-end",
    alignHeader: "right",
    ...extra,
  });

  const gridColumns = [
    { field: "itemCode", header: "Item Code", style: { width: "115px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { field: "lot", header: "Lot No", style: { width: "115px" } },
    { field: "bin", header: "Bin No", style: { width: "70px" } },
    num(`Bal ${formatDashDate(criteria?.tranDate)}`, (r) => qty3(r.balance), "120px"),
    // As the old page: marked when today's stock is below the date's balance.
    num("Bal Today", (r) => (
      <span className={Number(r.balance) > Number(r.nowBalance) ? "text-danger fw-semibold" : ""}>
        {qty3(r.nowBalance)}
      </span>
    )),
    {
      header: "Counted Qty",
      alignHeader: "right",
      style: { width: "130px" },
      body: (r) => (
        <div>
          <input
            type="text"
            inputMode="decimal"
            className={`form-control form-control-sm text-end${r.err ? " is-invalid" : ""}`}
            value={r.count}
            disabled={r.busy}
            onChange={(e) => setCount(r, e.target.value)}
          />
          {r.err && <div className="invalid-feedback d-block">{r.err}</div>}
        </div>
      ),
    },
    {
      header: "Adj Type",
      style: { width: "95px" },
      body: (r) =>
        r.adj.type ? <Badge text={r.adj.type} className={r.adj.type === "Issue" ? "bg-warning" : "bg-info"} /> : null,
    },
    num("Adj Qty", (r) => (r.adj.type ? qty3(r.adj.qty) : "")),
    num("MRP", (r) => amt2(r.mrp), "90px"),
  ];

  const recordColumns = [
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { field: "lot", header: "Lot No", style: { width: "120px" } },
    { field: "bin", header: "Bin No", style: { width: "80px" } },
    { field: "loc", header: "Location", style: { width: "90px" } },
    num("Bal Ason", (l) => qty3(l.balance)),
    num("Quantity", (l) => qty3(l.quantity)),
    num("Rate", (l) => amt2(l.rate)),
    num("MRP", (l) => amt2(l.mrp)),
    num("Amount", (l) => amt2(l.mrpAmount), "120px"),
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Stores" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{CONTEXT}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-enq-picker">
                <SDLReactSelect
                  value={picked}
                  options={setup.adjs || []}
                  onChange={(next) => next && next !== picked && openRecord(next)}
                  placeholder={`Adjustments (${(setup.adjs || []).length})`}
                  isClearable={false}
                  isDisabled={setup.failed || loading || saving}
                />
              </div>
            </div>
          </div>

          {record ? (
            <>
              <div className="epp-enq-info">
                <span>
                  {record.adj.typeText} No <b>{record.adj.tranId}</b>
                </span>
                <span>
                  Date <b>{formatDashDate(record.adj.tranDate)}</b>
                </span>
                <span>
                  Item Series <b>{record.adj.itemSerName}</b>
                </span>
                {record.adj.madeBy && (
                  <span>
                    Made By <b>{record.adj.madeBy}</b>
                  </span>
                )}
                <Badge text={record.adj.statusText} className={ADI_STATUS_BADGE[record.adj.status] || "bg-secondary"} />
              </div>
              {record.adj.remarks && <div className="small text-muted mb-2">Remark: {record.adj.remarks}</div>}
              <SDLDataTable
                data={record.lines.map((l) => ({ ...l, key: keyOf(l) }))}
                columns={recordColumns}
                dataKey="key"
                paginator={false}
                tableStyle={{ minWidth: "1000px" }}
                emptyMessage="No lines."
              />
              <div className="text-end small text-muted mt-2">
                Total {record.adj.typeText} MRP Value{" "}
                <b>{amt2(record.lines.reduce((s, l) => s + (Number(l.mrpAmount) || 0), 0))}</b>
              </div>
              <div className="epp-vnd-form-actions">
                <CancelButton onClick={reset} />
              </div>
            </>
          ) : (
            <>
              <form
                className="epp-vnd-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!locked) getData();
                }}
              >
                <VendorGrid
                  fields={[
                    ["tranDate", "Date", "date", null, true, "col-lg-3 col-md-4"],
                    ["itemSer", "Item Series", "select", setup.itemSers, true, "col-lg-4 col-md-8"],
                    ["loc", "Location", "select", setup.locations, true, "col-lg-5 col-md-12"],
                  ]}
                  values={form}
                  setField={(name, value) => {
                    setForm((p) => ({ ...p, [name]: value }));
                    setFormErrors((p) => ({ ...p, [name]: "" }));
                  }}
                  errors={formErrors}
                  disabled={setup.failed || locked}
                  idPrefix="epp-adb"
                />
                <div className="epp-vnd-form-actions">
                  {!grid && (
                    <button type="submit" className="btn btn-primary" disabled={setup.failed || loading}>
                      <i className="ti ti-database-search me-1" />
                      Get Data
                    </button>
                  )}
                  {/* Cancel: back to an empty form (as the old page). */}
                  <CancelButton onClick={reset} disabled={saving} />
                </div>
              </form>

              {loading && <SDLPageLoader />}

              {grid && !loading && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> Stock Balance List
                      <span className="epp-mst-count">{grid.rows.length}</span>
                    </h6>
                    <SDLSearch value={search} onChange={setSearch} placeholder="Search item / lot" />
                  </div>
                  {(grid.issueNo || grid.receiptNo) && (
                    <div className="epp-enq-info">
                      {grid.issueNo && (
                        <span>
                          Issue No <b>{grid.issueNo}</b>
                        </span>
                      )}
                      {grid.receiptNo && (
                        <span>
                          Receipt No <b>{grid.receiptNo}</b>
                        </span>
                      )}
                      <Badge text="New" className={ADI_STATUS_BADGE.N} />
                    </div>
                  )}
                  <SDLDataTable
                    data={rows}
                    columns={gridColumns}
                    dataKey="key"
                    paginator={false}
                    scrollable
                    scrollHeight="560px"
                    tableStyle={{ minWidth: "1100px" }}
                    emptyMessage="No stock of this item series at the location on the date."
                  />
                  <div className="d-flex justify-content-end gap-4 small text-muted mt-2">
                    <span>
                      Total Issue Value (MRP) <b>{amt2(totals.Issue)}</b>
                    </span>
                    <span>
                      Total Receipt Value (MRP) <b>{amt2(totals.Receipt)}</b>
                    </span>
                  </div>
                  <div className="form-text">
                    Enter the counted quantity; leave it blank when not counted. Less than the balance is issued, more
                    is received.
                  </div>

                  {grid.rows.length > 0 && (
                    <div className="epp-vnd-form-actions">
                      <SaveButton onClick={save} isSubmitting={saving}>
                        Save
                      </SaveButton>
                      {(grid.issueNo || grid.receiptNo) && (
                        <button
                          type="button"
                          className="btn btn-success"
                          disabled={saving || dirty}
                          title={dirty ? "Save the changes first" : undefined}
                          onClick={confirm}
                        >
                          <i className="ti ti-circle-check me-1" />
                          Confirm
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAdjBulk;
