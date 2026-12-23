import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import Badge from "../../../../../shared/components/Badge";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { handleError } from "../../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../../menu/eppMenuData";
import {
  confirmPriceList,
  getPriceListCategories,
  getPriceListSetup,
  getPriceListView,
} from "../../../services/eppAccountsService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import PlHeader from "./PlHeader";
import PlSlabsModal from "./PlSlabsModal";
import PlUploadModal from "./PlUploadModal";
import { LIST_TYPE_LABEL, amt, downloadPlCsv, showDate } from "./plUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLES = { base: "Price List", special: "Special Price List" };

/*
 * EPP > Accounts > Masters > Price List (old price_list.php, kind "base") and Special Price List
 * (old price_list_special.php, kind "special"). Pick (or add) the price list, then a division and
 * category and Get Data: each item with its latest slab. Edit opens all its slabs and adds a new one.
 * Download CSV File / Upload CSV File work on the division's items; Confirm makes the unconfirmed slabs
 * Active (a base list's new slabs wait for it; a special list's are Active at once).
 */
const EppPriceList = ({ entry, kind = "base" }) => {
  const [setup, setSetup] = useState(null); // { lists, divisions, listTypes, sizes }
  const [list, setList] = useState("");
  const [filters, setFilters] = useState({ division: "", category: "" });
  const [categories, setCategories] = useState({ division: "", list: [] }); // the categories of a division
  const [errors, setErrors] = useState({});
  const [items, setItems] = useState(null); // null = not fetched
  const [shownFor, setShownFor] = useState(null); // filters of the items shown
  const [busy, setBusy] = useState("");
  const [popup, setPopup] = useState(null); // { type: "slabs", item } | { type: "upload" }

  useEffect(() => {
    let active = true;
    getPriceListSetup(kind)
      .then((res) => active && setSetup(ok(res, "Unable to load the price lists.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLES[kind], fallback: "Unable to load the price lists." });
        setSetup({ lists: [], divisions: [], listTypes: [], sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, [kind]);

  useEffect(() => {
    if (!filters.division) return undefined;
    let active = true;
    const division = filters.division;
    getPriceListCategories(kind, division)
      .then((res) => active && setCategories({ division, list: ok(res, "Unable to load the categories.") }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Categories", fallback: "Unable to load the categories." });
        setCategories({ division, list: [] });
      });
    return () => {
      active = false;
    };
  }, [kind, filters.division]);

  const pageTitle = entry?.screen.name || TITLES[kind];
  if (setup === null) return <SDLPageLoader />;

  const current = setup.lists.find((l) => l.value === list) || null;
  const saved = Boolean(current?.saved);

  const pickList = (code) => {
    setList(code);
    setItems(null);
    setShownFor(null);
  };
  const setFilter = (name, value) => {
    setFilters((prev) => ({ ...prev, [name]: value, ...(name === "division" ? { category: "" } : {}) }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const fetchItems = async (f = filters) => {
    if (!f.division) {
      setErrors({ division: "Please select the division." });
      return;
    }
    setBusy("get");
    try {
      const res = await getPriceListView(kind, "items", { list, division: f.division, category: f.category });
      setItems(ok(res, "Unable to load the items.").items);
      setShownFor({ ...f });
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Get data", fallback: "Unable to load the items." });
    } finally {
      setBusy("");
    }
  };

  const download = async () => {
    setBusy("csv");
    try {
      const res = await getPriceListView(kind, "csv", { list, division: shownFor.division, category: shownFor.category });
      const rows = ok(res, "Unable to download.").rows;
      downloadPlCsv(
        rows,
        kind,
        `PriceList-${list}-${shownFor.division}${shownFor.category ? `-${shownFor.category}` : ""}.csv`,
      );
    } catch (error) {
      handleError(error, { context: "Download CSV", fallback: "Unable to download." });
    } finally {
      setBusy("");
    }
  };

  const pendingCount = (items || []).reduce((n, i) => n + i.pending, 0);
  const confirm = async () => {
    const yes = await confirmAction(
      "Confirm the price list?",
      `${pendingCount} unconfirmed slab${pendingCount === 1 ? "" : "s"} of ${shownFor.division}${shownFor.category ? ` / ${shownFor.category}` : ""} will become active.`,
    );
    if (!yes) return;
    setBusy("confirm");
    try {
      const res = await confirmPriceList(kind, list, shownFor.division, shownFor.category);
      ok(res, "Unable to confirm.");
      notifySuccess(res.message);
      await fetchItems(shownFor);
    } catch (error) {
      handleError(error, { context: "Confirm price list", fallback: "Unable to confirm." });
    } finally {
      setBusy("");
    }
  };

  const last = (i, key) => i.last?.[key] ?? "";
  const columns = [
    { field: "itemCode", header: "Item Code", sortable: true, style: { width: "110px" }, className: "fw-semibold" },
    { field: "descr", header: "Item Description", sortable: true },
    ...(kind === "special" ? [{ field: "itemSer", header: "Item Series", sortable: true, style: { width: "100px" } }] : []),
    { header: "List Type", style: { width: "90px" }, body: (i) => LIST_TYPE_LABEL[last(i, "listType")] || "" },
    { header: "Slab", style: { width: "70px" }, className: "text-center", body: (i) => last(i, "slab") },
    { header: "From Date", style: { width: "115px" }, body: (i) => showDate(last(i, "effFrom")) },
    { header: "To Date", style: { width: "115px" }, body: (i) => showDate(last(i, "effTo")) },
    { header: "From Lot", style: { width: "110px" }, body: (i) => last(i, "lotFrom") },
    { header: "To Lot", style: { width: "110px" }, body: (i) => last(i, "lotTo") },
    { header: "Rate", style: { width: "100px" }, className: "text-end", body: (i) => amt(last(i, "rate")) },
    ...(kind === "special" ? [{ header: "Unit", style: { width: "70px" }, body: (i) => last(i, "unit") || i.unit }] : []),
    {
      header: "Slabs",
      style: { width: "120px" },
      body: (i) => (
        <>
          {i.slabs || <span className="text-muted">none</span>}
          {i.pending > 0 && <Badge text={`${i.pending} unconfirmed`} className="bg-warning text-dark ms-1" />}
        </>
      ),
    },
    {
      header: "Action",
      style: { width: "80px" },
      body: (i) => <EditButton onClick={() => setPopup({ type: "slabs", item: i })} ariaLabel="Slabs" disabled={Boolean(busy)} />,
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
              kind={kind}
              lists={setup.lists}
              sizes={setup.sizes}
              value={list}
              onPick={pickList}
              onSaved={({ code, lists }) => {
                setSetup((prev) => ({ ...prev, lists }));
                setList(code);
              }}
            />
          )}

          {saved && (
            <>
              <h6 className="epp-ct-list-title mt-4">Price List Details</h6>
              <div className="row g-3 epp-pl-filters">
                <div className="col-xl-3 col-md-4 col-sm-6">
                  <label className="form-label">
                    Division<span className="text-danger ms-1">*</span>
                  </label>
                  <SDLReactSelect
                    value={filters.division}
                    options={setup.divisions}
                    onChange={(v) => setFilter("division", v || "")}
                    hasError={Boolean(errors.division)}
                    isDisabled={Boolean(busy)}
                  />
                  {errors.division && <div className="invalid-feedback d-block">{errors.division}</div>}
                </div>
                <div className="col-xl-3 col-md-4 col-sm-6">
                  <label className="form-label">Category</label>
                  <SDLReactSelect
                    value={filters.category}
                    options={filters.division && categories.division === filters.division ? categories.list : []}
                    onChange={(v) => setFilter("category", v || "")}
                    isLoading={Boolean(filters.division) && categories.division !== filters.division}
                    isDisabled={Boolean(busy) || !filters.division}
                    placeholder={filters.division ? "All categories" : "Select the division first"}
                  />
                </div>
                <div className="col-auto">
                  <button type="button" className="btn btn-primary" onClick={() => fetchItems()} disabled={Boolean(busy)}>
                    {busy === "get" ? "Processing..." : "Get Data"}
                  </button>
                </div>
              </div>

              {items !== null && (
                <>
                  <div className="epp-pl-grid-actions">
                    <div className="small text-muted">
                      {items.length} item{items.length === 1 ? "" : "s"} of {shownFor.division}
                      {shownFor.category ? ` / ${shownFor.category}` : ""}
                    </div>
                    <div className="epp-pl-buttons">
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={download} disabled={Boolean(busy) || !items.length}>
                        <i className="ti ti-download me-1" />
                        {busy === "csv" ? "Processing..." : "Download CSV File"}
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setPopup({ type: "upload" })} disabled={Boolean(busy)}>
                        <i className="ti ti-upload me-1" />
                        Upload CSV File
                      </button>
                      {pendingCount > 0 && (
                        <button type="button" className="btn btn-sm btn-warning" onClick={confirm} disabled={Boolean(busy)}>
                          {busy === "confirm" ? "Processing..." : `Confirm (${pendingCount})`}
                        </button>
                      )}
                    </div>
                  </div>
                  <SDLDataTable
                    data={items}
                    columns={columns}
                    dataKey="itemCode"
                    rows={25}
                    tableStyle={{ minWidth: kind === "special" ? "1400px" : "1250px" }}
                    emptyMessage="No items of this division."
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>

      {popup?.type === "slabs" && (
        <PlSlabsModal
          kind={kind}
          list={list}
          item={popup.item}
          listTypes={setup.listTypes}
          onClose={() => setPopup(null)}
          onSaved={(summary) => {
            const code = popup.item.itemCode;
            setItems((prev) => prev.map((i) => (i.itemCode === code ? { ...i, slabs: summary.slabs, pending: summary.pending, last: summary.last } : i)));
            setPopup(null);
          }}
        />
      )}
      {popup?.type === "upload" && (
        <PlUploadModal
          kind={kind}
          list={list}
          onClose={() => setPopup(null)}
          onSaved={() => {
            setPopup(null);
            if (shownFor) fetchItems(shownFor);
          }}
        />
      )}
    </>
  );
};

export default EppPriceList;
