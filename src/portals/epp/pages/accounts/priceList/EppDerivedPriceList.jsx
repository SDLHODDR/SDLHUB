import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../../shared/components/Badge";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { handleError } from "../../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../../menu/eppMenuData";
import {
  getPriceListCategories,
  getPriceListSetup,
  getPriceListView,
  recalcDerivedPriceList,
} from "../../../services/eppAccountsService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import PlHeader from "./PlHeader";
import { amt, showDate } from "./plUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const EMPTY = { base: "", division: "", category: "", ratio: "" };

/*
 * EPP > Accounts > Masters > Derived Price List (old derived_price_list.php, "Recalculate Derived Price
 * List"). Pick (or add) the derived list and its ratio; then a base list, division, category and ratio
 * and Get Data: the base slabs with the derived list's rate now and the rate the ratio gives. Tick the
 * items and Recalculate: each base slab valid today becomes base rate less ratio % in the derived list.
 */
const EppDerivedPriceList = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { lists, divisions, baseLists, sizes }
  const [list, setList] = useState("");
  const [f, setF] = useState(EMPTY);
  const [categories, setCategories] = useState([]);
  const [errors, setErrors] = useState({});
  const [rows, setRows] = useState(null);
  const [shownFor, setShownFor] = useState(null);
  const [ticked, setTicked] = useState(new Set());
  const [busy, setBusy] = useState("");
  const [box, setBox] = useState(null);

  useEffect(() => {
    let active = true;
    getPriceListSetup("derived")
      .then((res) => active && setSetup(ok(res, "Unable to load the price lists.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Derived Price List", fallback: "Unable to load the price lists." });
        setSetup({ lists: [], divisions: [], baseLists: [], sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!f.division) return undefined;
    let active = true;
    getPriceListCategories("derived", f.division)
      .then((res) => active && setCategories(ok(res, "Unable to load the categories.")))
      .catch((error) => active && !error?.cancelled && handleError(error, { context: "Categories", fallback: "Unable to load the categories." }));
    return () => {
      active = false;
    };
  }, [f.division]);

  const items = useMemo(() => [...new Set((rows || []).map((r) => r.itemCode))], [rows]);

  const pageTitle = entry?.screen.name || "Recalculate Derived Price List";
  if (setup === null) return <SDLPageLoader />;

  const current = setup.lists.find((l) => l.value === list) || null;
  const saved = Boolean(current?.saved);

  const pickList = (code) => {
    setList(code);
    setRows(null);
    setShownFor(null);
    setTicked(new Set());
    const l = setup.lists.find((x) => x.value === code);
    setF((prev) => ({ ...prev, ratio: l?.ratio || "" }));
  };
  const setField = (name, value) => {
    setF((prev) => ({ ...prev, [name]: value, ...(name === "division" ? { category: "" } : {}) }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const getData = async () => {
    const next = {};
    if (!f.base) next.base = "Please select the base price list.";
    if (!f.division) next.division = "Please select the division.";
    if (!String(f.ratio).trim()) next.ratio = "Please enter the ratio.";
    else if (!/^\d+(\.\d+)?$/.test(String(f.ratio).trim())) next.ratio = "Ratio must be a number.";
    if (Object.keys(next).length) {
      setErrors(next);
      setTimeout(() => focusFirstInvalid(box), 0);
      return;
    }
    setBusy("get");
    try {
      const res = await getPriceListView("derived", "derive", { list, ...f });
      setRows(ok(res, "Unable to load the slabs.").rows);
      setShownFor({ ...f });
      setTicked(new Set());
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Get data", fallback: "Unable to load the slabs." });
    } finally {
      setBusy("");
    }
  };

  const recalc = async () => {
    if (!ticked.size) return;
    const yes = await confirmAction(
      "Recalculate the derived price list?",
      `${ticked.size} item${ticked.size === 1 ? "" : "s"} of ${list} will be priced at ${shownFor.base} less ${shownFor.ratio}%.`,
    );
    if (!yes) return;
    setBusy("recalc");
    try {
      const res = await recalcDerivedPriceList(list, shownFor.base, shownFor.ratio, [...ticked]);
      ok(res, "Unable to recalculate.");
      notifySuccess(res.message);
      const again = await getPriceListView("derived", "derive", { list, ...shownFor });
      setRows(ok(again, "Unable to load the slabs.").rows);
      setTicked(new Set());
    } catch (error) {
      handleError(error, { context: "Recalculate", fallback: "Unable to recalculate." });
    } finally {
      setBusy("");
    }
  };

  const allTicked = items.length > 0 && items.every((c) => ticked.has(c));
  const tick = (code, on) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });

  const columns = [
    {
      header: (
        <input
          type="checkbox"
          className="form-check-input"
          checked={allTicked}
          onChange={(e) => setTicked(e.target.checked ? new Set(items) : new Set())}
          aria-label="Tick every item"
          disabled={Boolean(busy)}
        />
      ),
      style: { width: "44px" },
      // One tick per item, on its first slab (the rows hold `on`, so a tick re-renders them).
      body: (r) =>
        r.first && (
          <input
            type="checkbox"
            className="form-check-input"
            checked={r.on}
            onChange={(e) => tick(r.itemCode, e.target.checked)}
            aria-label={`Tick ${r.itemCode}`}
            disabled={Boolean(busy)}
          />
        ),
    },
    { field: "itemCode", header: "Item Code", sortable: true, style: { width: "110px" }, className: "fw-semibold" },
    { field: "descr", header: "Item Description", sortable: true },
    { field: "slab", header: "Slab", style: { width: "60px" }, className: "text-center" },
    { field: "lotFrom", header: "Lot From", style: { width: "105px" } },
    { field: "lotTo", header: "Lot To", style: { width: "105px" } },
    { header: "From Date", style: { width: "110px" }, body: (r) => showDate(r.effFrom) },
    { header: "To Date", style: { width: "110px" }, body: (r) => showDate(r.effTo) },
    { header: "MRP", style: { width: "90px" }, className: "text-end", body: (r) => amt(r.rate) },
    { header: "Ratio (%)", style: { width: "85px" }, className: "text-end", body: (r) => r.drvRatio },
    { header: "Rate", style: { width: "90px" }, className: "text-end", body: (r) => amt(r.drvRate) },
    { header: "Calc Ratio (%)", style: { width: "100px" }, className: "text-end", body: () => shownFor?.ratio },
    {
      header: "Calc Rate",
      style: { width: "120px" },
      className: "text-end",
      body: (r) => (
        <>
          <b>{r.calcRate}</b>
          {!r.current && (
            <div>
              <Badge text="Not valid today" className="bg-secondary" />
            </div>
          )}
        </>
      ),
    },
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
            { text: entry?.module.name || "Accounts" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          {!setup.failed && (
            <PlHeader
              kind="derived"
              lists={setup.lists}
              sizes={setup.sizes}
              value={list}
              onPick={pickList}
              onSaved={({ code, lists }) => {
                setSetup((prev) => ({ ...prev, lists }));
                setList(code);
                const l = lists.find((x) => x.value === code);
                setF((prev) => ({ ...prev, ratio: l?.ratio || prev.ratio }));
              }}
            />
          )}

          {saved && (
            <div ref={setBox}>
              <h6 className="epp-ct-list-title mt-4">Price List Details</h6>
              <div className="row g-3 epp-pl-filters">
                <div className="col-xl-3 col-md-4 col-sm-6">
                  <label className="form-label">
                    Base Price List<span className="text-danger ms-1">*</span>
                  </label>
                  <SDLReactSelect
                    value={f.base}
                    options={setup.baseLists}
                    onChange={(v) => setField("base", v || "")}
                    hasError={Boolean(errors.base)}
                    isDisabled={Boolean(busy)}
                  />
                  {errors.base && <div className="invalid-feedback d-block">{errors.base}</div>}
                </div>
                <div className="col-xl-2 col-md-4 col-sm-6">
                  <label className="form-label">
                    Division<span className="text-danger ms-1">*</span>
                  </label>
                  <SDLReactSelect
                    value={f.division}
                    options={setup.divisions}
                    onChange={(v) => setField("division", v || "")}
                    hasError={Boolean(errors.division)}
                    isDisabled={Boolean(busy)}
                  />
                  {errors.division && <div className="invalid-feedback d-block">{errors.division}</div>}
                </div>
                <div className="col-xl-3 col-md-4 col-sm-6">
                  <label className="form-label">Category</label>
                  <SDLReactSelect
                    value={f.category}
                    options={f.division ? categories : []}
                    onChange={(v) => setField("category", v || "")}
                    isDisabled={Boolean(busy) || !f.division}
                    placeholder={f.division ? "All categories" : "Select the division first"}
                  />
                </div>
                <div className="col-xl-2 col-md-4 col-sm-6">
                  <label className="form-label" htmlFor="epp-drv-ratio">
                    Ratio (%)<span className="text-danger ms-1">*</span>
                  </label>
                  <input
                    id="epp-drv-ratio"
                    type="text"
                    inputMode="decimal"
                    className={`form-control${errors.ratio ? " is-invalid" : ""}`}
                    value={f.ratio}
                    maxLength={15}
                    onChange={(e) => setField("ratio", e.target.value)}
                    disabled={Boolean(busy)}
                  />
                  {errors.ratio && <div className="invalid-feedback d-block">{errors.ratio}</div>}
                </div>
                <div className="col-auto">
                  <button type="button" className="btn btn-primary" onClick={getData} disabled={Boolean(busy)}>
                    {busy === "get" ? "Processing..." : "Get Data"}
                  </button>
                </div>
              </div>

              {rows !== null && (
                <>
                  <div className="epp-pl-grid-actions">
                    <div className="small text-muted">
                      {items.length} item{items.length === 1 ? "" : "s"}, {rows.length} slab{rows.length === 1 ? "" : "s"} of{" "}
                      {shownFor.base}. Only the slabs valid today are recalculated.
                    </div>
                    <div className="epp-pl-buttons">
                      <button type="button" className="btn btn-sm btn-primary" onClick={recalc} disabled={Boolean(busy) || !ticked.size}>
                        {busy === "recalc" ? "Processing..." : `Recalculate${ticked.size ? ` (${ticked.size})` : ""}`}
                      </button>
                    </div>
                  </div>
                  <SDLDataTable
                    data={rows.map((r, i) => ({
                      ...r,
                      key: `${r.itemCode}|${r.slab}`,
                      first: i === 0 || rows[i - 1].itemCode !== r.itemCode,
                      on: ticked.has(r.itemCode),
                    }))}
                    columns={columns}
                    dataKey="key"
                    rows={25}
                    tableStyle={{ minWidth: "1400px" }}
                    emptyMessage="No active slabs of these items in the base price list."
                  />
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppDerivedPriceList;
