import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { getS4Data, getS4Period, saveS4Data, searchS4Customers } from "../../../services/eppS4DataService";
import EppSearchSelect from "../../item/EppSearchSelect";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../purchase/eppPurchase.css";
import "../../qa/qualitySpec/qualitySpec.css";

const TITLE = "S4 Data";
const FAILED = { failed: true, periods: [], summary: [] };
const FIGURES = [
  ["clStock", "Closing Stock"],
  ["target", "Target"],
  ["crNote", "Credit Note"],
];
const NUM_RE = /^\d{1,13}(\.\d{1,2})?$/;
const SEQ_RE = /^\d{1,3}(\.\d{1,2})?$/;

const num = (field, header, width = "115px") => ({
  field,
  header,
  sortable: true,
  className: "text-end",
  alignHeader: "right",
  style: { width },
});
const SUMMARY_COLUMNS = [
  { field: "period", header: "Month", sortable: true, sortField: "code", className: "fw-semibold" },
  num("customers", "Customers", "100px"),
  num("clStock", "Closing Stock"),
  num("target", "Target"),
  num("crNote", "Credit Note"),
  num("order", "Order Book"),
  num("desp", "Dispatch"),
];

const typedOf = (rows) =>
  Object.fromEntries(
    rows.map((r) => [
      r.custCode,
      {
        seq: r.seq,
        flag: r.flag,
        clStock: r.carried || r.clStock === "0" ? "" : r.clStock,
        target: r.carried || r.target === "0" ? "" : r.target,
        crNote: r.carried || r.crNote === "0" ? "" : r.crNote,
      },
    ]),
  );
const fmt = (v) => (Number(v) || 0).toFixed(2);
const anyFigure = (t) => FIGURES.some(([k]) => Number(t?.[k] || 0) > 0);

/*
 * EPP > Sales > Masters > S4 Data (menu edit_s4_data.php; old s4_data.php): for a month of the EPP year and the
 * company's financial entity, each customer's closing stock, target and credit note (in lakhs), with its report order
 * and flag. The month lists its customers and, to carry the list on, the previous month's not on it yet; add more by
 * searching. Saving keeps a customer when any figure is above 0 and removes a saved one when all are 0 (kept when sales
 * orders / despatches have added to it). Order Book and Dispatch are added by those pages. No task: saved straight away.
 * The navy toggle lists the months with their totals.
 */
const EppS4Data = ({ entry }) => {
  const [data, setData] = useState(null); // getS4Data response | FAILED
  const [period, setPeriod] = useState("");
  const [sheet, setSheet] = useState(null); // { period, prev, rows }
  const [added, setAdded] = useState([]); // customers added here, not saved yet
  const [typed, setTyped] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // load | save
  const [view, setView] = useState("form");
  const [pick, setPick] = useState(null);
  const seq = useRef(0);

  const show = (res) => {
    setSheet(res);
    setAdded([]);
    setTyped(typedOf(res.rows || []));
    setErrors({});
  };

  const open = async (p) => {
    const mine = ++seq.current;
    setPeriod(p);
    setErrors({});
    if (!p) {
      setSheet(null);
      return;
    }
    setBusy("load");
    try {
      const res = ok(await getS4Period(p), "Unable to load the month.");
      if (mine === seq.current) show(res);
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to load the month." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  useEffect(() => {
    let live = true;
    getS4Data()
      .then((res) => {
        if (!live) return;
        const d = ok(res, "Unable to load the S4 data.");
        setData(d);
        if (d.period) open(d.period);
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the S4 data." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = useMemo(() => [...(sheet?.rows || []), ...added], [sheet, added]);
  const summary = useMemo(() => lastChangedFirst(data?.summary || []), [data]);
  const editable = Boolean(data?.canEdit && !data.failed);
  const locked = !editable || Boolean(busy);

  const setCell = (cust, name, value) => {
    setTyped((p) => ({ ...p, [cust]: { ...p[cust], [name]: value } }));
    setErrors((p) => ({ ...p, [`${name}.${cust}`]: "" }));
  };

  const addCustomer = (value, option) => {
    setPick(null);
    if (!value) return;
    if (rows.some((r) => r.custCode === value)) return notifyError(`${value} is already on the sheet.`);
    const nextSeq = Math.floor(Math.max(0, ...rows.map((r) => Number(typed[r.custCode]?.seq) || 0))) + 1;
    setAdded((p) => [
      ...p,
      {
        custCode: value,
        custName: option?.name || option?.label || value,
        order: "0",
        desp: "0",
        saved: false,
        carried: false,
        added: true,
      },
    ]);
    setTyped((p) => ({
      ...p,
      [value]: { seq: nextSeq <= 999 ? String(nextSeq) : "", flag: "", clStock: "", target: "", crNote: "" },
    }));
  };

  const save = async () => {
    if (busy || !editable || !sheet) return;
    const next = {};
    rows.forEach((r) => {
      const t = typed[r.custCode] || {};
      if (t.seq && !SEQ_RE.test(String(t.seq).trim()))
        next[`seq.${r.custCode}`] = `The sequence of ${r.custCode} can be up to 3 digits and 2 decimals.`;
      if (t.flag && !/^\d{1,10}$/.test(String(t.flag).trim()))
        next[`flag.${r.custCode}`] = `The flag of ${r.custCode} must be a whole number.`;
      FIGURES.forEach(([k]) => {
        if (t[k] && !NUM_RE.test(String(t[k]).trim()))
          next[`${k}.${r.custCode}`] = `Please enter a number (up to 2 decimals) for ${r.custCode}.`;
      });
    });
    setErrors(next);
    const first = Object.values(next)[0];
    if (first) return notifyError(first);
    const mine = ++seq.current;
    setBusy("save");
    try {
      const payload = rows.map((r) => {
        const t = typed[r.custCode] || {};
        return {
          custCode: r.custCode,
          seq: String(t.seq ?? "").trim(),
          flag: String(t.flag ?? "").trim(),
          clStock: String(t.clStock ?? "").trim(),
          target: String(t.target ?? "").trim(),
          crNote: String(t.crNote ?? "").trim(),
        };
      });
      const res = await saveS4Data(sheet.period, payload);
      const saved = ok(res, "Unable to save the S4 data.");
      if (mine !== seq.current) return;
      notifySuccess(res.message);
      setData((p) => ({ ...p, summary: saved.summary }));
      show(saved);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback: "Unable to save the S4 data." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const toggleView = () => {
    if (busy) return;
    setView(view === "table" ? "form" : "table");
  };
  const openFromTable = (code) => {
    open(code);
    setView("form");
  };

  if (data === null) return <SDLPageLoader />;
  const pageTitle = entry?.screen.name || TITLE;
  const periodLabel = (data.periods || []).find((p) => p.value === period)?.label || period;
  const prevLabel = sheet?.prev || "";

  const input = (r, name, width, mode = "decimal") => {
    const err = r.errs[name];
    return editable ? (
      <input
        type="text"
        inputMode={mode}
        className={`form-control text-end${err ? " is-invalid" : ""}`}
        style={{ minWidth: 0, width: width || "100%" }}
        aria-label={`${name} of ${r.custCode}`}
        title={err || undefined}
        value={r[`t_${name}`]}
        disabled={r.locked}
        onChange={(e) => setCell(r.custCode, name, e.target.value.replace(mode === "numeric" ? /\D/g : /[^\d.]/g, ""))}
      />
    ) : (
      r[`t_${name}`] || "-"
    );
  };

  const columns = [
    {
      field: "custCode",
      header: "Customer",
      className: "epp-qsp-wrap",
      body: (r) => (
        <>
          {r.custCode} - {r.custName}
          {r.carried && <Badge text={`From ${prevLabel}`} className="ms-2 bg-secondary" />}
          {r.added && <Badge text="New" className="ms-2 bg-info" />}
        </>
      ),
    },
    { field: "seq", header: "Seq", className: "epp-qsp-wrap", style: { width: "80px" }, body: (r) => input(r, "seq") },
    {
      field: "flag",
      header: "Flag",
      className: "epp-qsp-wrap",
      style: { width: "80px" },
      body: (r) => input(r, "flag", undefined, "numeric"),
    },
    ...FIGURES.map(([k, label]) => ({
      field: k,
      header: label,
      className: "epp-qsp-wrap",
      alignHeader: "right",
      style: { width: "120px" },
      body: (r) => input(r, k),
    })),
    { ...num("order", "Order Book", "100px"), sortable: false, body: (r) => fmt(r.order) },
    { ...num("desp", "Dispatch", "95px"), sortable: false, body: (r) => fmt(r.desp) },
    {
      ...num("pending", "Pending", "95px"),
      sortable: false,
      body: (r) => fmt((Number(r.order) || 0) - (Number(r.desp) || 0)),
    },
  ];

  const total = (k) => rows.reduce((s, r) => s + (Number(typed[r.custCode]?.[k]) || 0), 0);
  const totalOf = (k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const keep = rows.filter((r) => anyFigure(typed[r.custCode])).length;

  return (
    <>
      {busy === "save" && <SDLPageLoader />}
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Sales" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table" ? `Months of the Year (${summary.length})` : periodLabel || TITLE}
              {data.site && (
                <span className="text-muted fw-normal ms-2 small">
                  Company {data.site} ({data.finEntity})
                </span>
              )}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton screen="edit_s4_data" title={TITLE} disabled={data.failed} />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={period}
                  options={data.periods || []}
                  onChange={(next) => next && (next !== period || view === "table") && openFromTable(next)}
                  placeholder="Month"
                  isClearable={false}
                  isDisabled={Boolean(busy) || data.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={summary}
              columns={SUMMARY_COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={openFromTable}
              disabled={Boolean(busy)}
              view={!editable}
            />
          )}

          {view === "form" && (
            <>
              {busy === "load" && <SDLPageLoader />}
              <div className="text-muted small mb-3">
                Closing Stock, Target and Credit Note are in lakhs; Order Book and Dispatch are added by sales orders
                and despatches once the customer is on the month.
                {prevLabel && ` Customers of ${prevLabel} not on this month yet are listed to carry on.`} A customer is
                saved when any figure is above 0; a saved one with all 0 is removed.
              </div>

              {editable && sheet && (
                <div className="row g-3 align-items-end mb-3">
                  <div className="col-lg-6 col-md-12">
                    <label className="form-label">Add Customer</label>
                    <EppSearchSelect
                      key={`${sheet.period}-${rows.length}`}
                      value={pick?.value || ""}
                      current={pick}
                      search={(q) =>
                        searchS4Customers(
                          q,
                          rows.map((r) => r.custCode),
                        )
                      }
                      onChange={addCustomer}
                      placeholder="Type the customer code or name"
                      isDisabled={locked}
                    />
                  </div>
                </div>
              )}

              {sheet && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-users" /> Customers
                      <span className="epp-mst-count">{rows.length}</span>
                    </h6>
                  </div>
                  <SDLDataTable
                    data={rows.map((r) => ({
                      ...r,
                      // On the rows, so the table redraws them as they change.
                      t_seq: typed[r.custCode]?.seq ?? "",
                      t_flag: typed[r.custCode]?.flag ?? "",
                      t_clStock: typed[r.custCode]?.clStock ?? "",
                      t_target: typed[r.custCode]?.target ?? "",
                      t_crNote: typed[r.custCode]?.crNote ?? "",
                      errs: Object.fromEntries(
                        ["seq", "flag", ...FIGURES.map(([k]) => k)].map((k) => [k, errors[`${k}.${r.custCode}`] || ""]),
                      ),
                      locked,
                    }))}
                    columns={columns}
                    dataKey="custCode"
                    paginator={false}
                    tableStyle={{ width: "100%", tableLayout: "fixed" }}
                    emptyMessage={`No customers on ${periodLabel}${prevLabel ? ` or ${prevLabel}` : ""}. Add them above.`}
                  />
                  {rows.length > 0 && (
                    <div className="d-flex flex-wrap justify-content-end gap-4 small mt-2">
                      <span>
                        To be saved: <b>{keep}</b> of {rows.length}
                      </span>
                      {FIGURES.map(([k, label]) => (
                        <span key={k}>
                          {label}: <b>{fmt(total(k))}</b>
                        </span>
                      ))}
                      <span>
                        Order Book: <b>{fmt(totalOf("order"))}</b>
                      </span>
                      <span>
                        Dispatch: <b>{fmt(totalOf("desp"))}</b>
                      </span>
                    </div>
                  )}
                  {Object.values(errors).find(Boolean) && (
                    <div className="text-danger small mt-2">{Object.values(errors).find(Boolean)}</div>
                  )}
                </>
              )}

              <div className="d-flex justify-content-center gap-2 mt-4">
                {editable && sheet && rows.length > 0 && (
                  <SaveButton onClick={save} isSubmitting={busy === "save"} disabled={Boolean(busy)} />
                )}
                {sheet && <CancelButton onClick={() => open(period)} disabled={Boolean(busy)} />}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppS4Data;
