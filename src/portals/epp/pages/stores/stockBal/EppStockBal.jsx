import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import {
  getStockBal,
  getStockBalCctrs,
  getStockBalItems,
  getStockBalLots,
  saveStockBal,
} from "../../../services/eppStockBalService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import { amt2, qty3 } from "../adjIssue/adjIssueUtils";
import StockBalList from "./StockBalList";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Stock Balance";
const RATE_RE = /^\d{1,12}(\.\d{1,4})?$/;
const LOT = { lot: "", bin: "NA", quantity: "", allocQty: "", rate: "", mfgDate: "", expDate: "" };
const EMPTY = { itemSer: "", itemCode: "", date: "", loc: "", ...LOT, acct: "", cctr: "", siteMfg: "" };

const num = (field, header, format, width = "120px") => ({
  field,
  header,
  body: (r) => format(r[field]),
  style: { width },
  className: "text-end",
  alignHeader: "right",
});
const day = (field, header) => ({
  field,
  header,
  body: (r) => formatDashDate(r[field]),
  style: { width: "120px" },
  className: "text-nowrap",
});

/*
 * EPP > Stores > Transaction > Stock Balance (old stock_balance.php, "Stock Balance Maintenance"): adds stock of an
 * item's lot by hand, e.g. opening stock. Pick the item series and item (the location fills with the item's approved
 * one); its lots there are listed below, and Use copies one's lot, bin, rate and dates to the form. Confirm adds the
 * quantity to the lot's stock at once - there is no authorization - and keeps the item, so another lot can be added.
 * Cancel goes back to an empty form. The toggle at the top right swaps the form for the present stock of an item
 * series; Edit there opens the form on that lot.
 */
const EppStockBal = ({ entry }) => {
  const [data, setData] = useState(null); // getStockBal response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [items, setItems] = useState([]);
  const [cctrs, setCctrs] = useState([]);
  const [lots, setLots] = useState({ key: "", rows: [] }); // rows of "item|loc|date"
  const [pending, setPending] = useState(""); // items | cctrs while loading
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("form"); // form | list
  const [filter, setFilter] = useState({ itemSer: "", date: "" }); // of the list
  const itemSeq = useRef(0);
  const cctrSeq = useRef(0);

  useEffect(() => {
    let live = true;
    getStockBal()
      .then((res) => {
        if (!live) return;
        const loaded = ok(res, "Unable to load the stock balance.");
        setData(loaded);
        setForm({ ...EMPTY, date: loaded.newDate });
        setFilter({ itemSer: loaded.itemSers[0]?.value || "", date: loaded.newDate });
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the stock balance." });
        setData({ failed: true });
      });
    return () => {
      live = false;
    };
  }, []);

  // The item's lots at the location on the date.
  const lotsKey = form.itemCode && form.loc && form.date ? `${form.itemCode}|${form.loc}|${form.date}` : "";
  useEffect(() => {
    if (!lotsKey) return undefined;
    let live = true;
    const [item, loc, date] = lotsKey.split("|");
    getStockBalLots(item, loc, date)
      .then((res) => live && setLots({ key: lotsKey, rows: ok(res, "Unable to load the item's lots.") }))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the item's lots." });
        setLots({ key: lotsKey, rows: [] });
      });
    return () => {
      live = false;
    };
  }, [lotsKey]);

  const loadItems = async (itemSer) => {
    const mine = ++itemSeq.current;
    setItems([]);
    setPending((p) => (itemSer ? "items" : p === "items" ? "" : p));
    if (!itemSer) return;
    try {
      const res = ok(await getStockBalItems(itemSer), "Unable to load the items.");
      if (mine === itemSeq.current) setItems(res);
    } catch (error) {
      if (mine === itemSeq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to load the items." });
    } finally {
      if (mine === itemSeq.current) setPending((p) => (p === "items" ? "" : p));
    }
  };

  const loadCctrs = async (acct) => {
    const mine = ++cctrSeq.current;
    setCctrs([]);
    if (!acct) return;
    try {
      const res = ok(await getStockBalCctrs(acct), "Unable to load the cost centers.");
      if (mine === cctrSeq.current) setCctrs(res);
    } catch (error) {
      if (mine === cctrSeq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to load the cost centers." });
    }
  };

  const setField = (name, value) => {
    const next = { [name]: value || "" };
    if (name === "itemSer" && value !== form.itemSer) {
      Object.assign(next, { itemCode: "", loc: "", ...LOT });
      loadItems(value);
    }
    if (name === "itemCode" && value !== form.itemCode) {
      Object.assign(next, { loc: items.find((i) => i.value === value)?.loc || "", ...LOT });
    }
    if (name === "acct" && value !== form.acct) {
      next.cctr = "";
      loadCctrs(value);
    }
    setForm((p) => ({ ...p, ...next }));
    setErrors((p) => ({ ...p, ...Object.fromEntries(Object.keys(next).map((k) => [k, ""])) }));
  };

  const applyLot = (row) => {
    setForm((p) => ({
      ...p,
      lot: row.lot,
      bin: row.bin,
      rate: row.rate,
      mfgDate: row.mfgDate,
      expDate: row.expDate,
    }));
    setErrors((p) => ({ ...p, lot: "", bin: "", rate: "", mfgDate: "", expDate: "" }));
  };

  // The list opens on the form's item series.
  const toggleView = () => {
    if (view === "form" && form.itemSer) setFilter((p) => ({ ...p, itemSer: form.itemSer }));
    setView(view === "form" ? "list" : "form");
  };

  // Edit in the list: the form on that lot; the date and account fields stay as they were.
  const editLot = (row) => {
    if (filter.itemSer !== form.itemSer || !items.length) loadItems(filter.itemSer);
    setForm((p) => ({
      ...p,
      ...LOT,
      itemSer: filter.itemSer,
      itemCode: row.itemCode,
      loc: row.loc,
      lot: row.lot,
      bin: row.bin,
      rate: row.rate,
      mfgDate: row.mfgDate,
      expDate: row.expDate,
    }));
    setErrors({});
    setView("form");
  };

  const startNew = () => {
    itemSeq.current++;
    cctrSeq.current++;
    setItems([]);
    setCctrs([]);
    setPending("");
    setForm({ ...EMPTY, date: data.newDate });
    setErrors({});
  };

  const check = () => {
    const next = {};
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    if (!form.itemCode) next.itemCode = "Please select the item.";
    if (!form.date) next.date = "Please enter the date.";
    else if (data.minDate && form.date < data.minDate) next.date = "The date must be in the chosen year.";
    else if (data.maxDate && form.date > data.maxDate)
      next.date = "The date can't be in the future or after the chosen year.";
    if (!form.loc) next.loc = "Please select the location.";
    if (!form.lot.trim()) next.lot = "Please enter the lot number.";
    if (!form.bin) next.bin = "Please select the bin.";
    const q = qtyError(form.quantity);
    if (q) next.quantity = q;
    if (form.allocQty.trim() && Number(form.allocQty) !== 0 && qtyError(form.allocQty))
      next.allocQty = "Please enter a quantity with up to 3 decimals.";
    if (!RATE_RE.test(form.rate.trim())) next.rate = "Please enter the rate (up to 4 decimals).";
    if (form.mfgDate && form.expDate && form.expDate <= form.mfgDate)
      next.expDate = "The expiry date must be after the manufacturing date.";
    if (!form.acct) next.acct = "Please select the account.";
    return next;
  };

  const rows = lots.key === lotsKey ? lots.rows : [];
  const loadingLots = Boolean(lotsKey) && lots.key !== lotsKey;
  const unit = items.find((i) => i.value === form.itemCode)?.unit || "";

  const save = async () => {
    if (saving) return;
    const next = check();
    setErrors(next);
    if (Object.keys(next).length) return;
    const lot = form.lot.trim();
    const now = rows.find((r) => r.bin === form.bin && r.lot.toUpperCase() === lot.toUpperCase());
    const yes = await confirmAction(
      "Add this stock?",
      `${qty3(form.quantity)} ${unit} will be added at once to lot ${lot.toUpperCase()}, bin ${form.bin}` +
        `${now ? ` (balance now ${qty3(now.balance)})` : " (a new lot / bin)"}. It can't be undone from this page.`,
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await saveStockBal(
        Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])),
      );
      const saved = ok(res, "Unable to add the stock.");
      notifySuccess(res.message);
      setLots({ key: lotsKey, rows: saved.lots });
      // The item stays, so its next lot can be added.
      setForm((p) => ({ ...p, ...LOT }));
      setErrors({});
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to add the stock." });
    } finally {
      setSaving(false);
    }
  };

  if (data === null) return <SDLPageLoader />;

  const pageTitle = entry?.screen.name || TITLE;
  // A lot taken with Use can be in a bin that isn't in the bin list.
  const bins = data.failed
    ? []
    : !form.bin || data.bins.some((b) => b.value === form.bin)
      ? data.bins
      : [...data.bins, { value: form.bin, label: form.bin }];
  const col = "col-lg-3 col-md-6";
  const fields = [
    ["itemSer", "Item Series", "select", data.itemSers, true, col],
    ["itemCode", "Item Code", "select", items, true, col, { disabled: !form.itemSer, loading: pending === "items" }],
    ["date", "As On Date", "date", null, true, col],
    ["loc", "Location", "select", data.locations, true, col],
    ["lot", "Lot Number", "text", null, true, col],
    ["bin", "Bin No", "select", bins, true, col],
    ["quantity", `Quantity to Add${unit ? ` (${unit})` : ""}`, "number", null, true, col],
    ["allocQty", "Allocate Quantity", "number", null, false, col],
    ["rate", "Rate", "number", null, true, col],
    ["mfgDate", "Manufacturing Date", "date", null, false, col],
    ["expDate", "Expiry Date", "date", null, false, col],
    ["acct", "A/c Code", "select", data.accounts, true, col],
    ["cctr", "Cost Center", "select", cctrs, false, col, { disabled: !form.acct }],
    ["siteMfg", "Manufacturing Site", "select", data.sites, false, col],
  ];

  const columns = [
    { field: "lot", header: "Lot No", sortable: true, className: "fw-semibold" },
    { field: "bin", header: "Bin No", sortable: true, style: { width: "110px" } },
    num("balance", "Balance", qty3),
    num("allocated", "Allocated", qty3),
    num("rate", "Rate", amt2, "100px"),
    day("mfgDate", "Mfg Date"),
    day("expDate", "Exp Date"),
    day("asOn", "Last Changed"),
    {
      key: "use",
      header: "Action",
      style: { width: "90px" },
      body: (r) => (
        <button
          type="button"
          className="btn btn-sm btn-outline-primary"
          title="Copy this lot to the form"
          onClick={() => applyLot(r)}
        >
          Use
        </button>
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
            { text: entry?.module.name || "Stores" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{view === "list" ? "Present Stock" : "Stock Balance Maintenance"}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppViewToggle
                view={view === "list" ? "table" : "form"}
                onToggle={toggleView}
                disabled={data.failed || saving}
              />
            </div>
          </div>

          {data.failed ? (
            <div className="text-muted">Unable to load the page. Please refresh to try again.</div>
          ) : view === "list" ? (
            <StockBalList
              itemSers={data.itemSers}
              itemSer={filter.itemSer}
              date={filter.date}
              onFilter={(next) => setFilter((p) => ({ ...p, ...next }))}
              onEdit={editLot}
            />
          ) : (
            <form
              className="epp-vnd-inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
            >
              <VendorGrid
                fields={fields}
                values={form}
                setField={setField}
                errors={errors}
                disabled={saving}
                sizes={{ lot: data.sizes.lot }}
                idPrefix="epp-sbl"
              />
              <div className="form-text mt-2">
                The quantity is added to the lot&apos;s present stock as soon as you confirm; there is no authorization.
              </div>
              <div className="epp-vnd-form-actions">
                <SaveButton onClick={save} isSubmitting={saving}>
                  Confirm
                </SaveButton>
                <CancelButton onClick={startNew} disabled={saving} />
              </div>

              {lotsKey && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> Present Stock at {form.loc} on {formatDashDate(form.date)}
                      <span className="epp-mst-count">{rows.length}</span>
                    </h6>
                  </div>
                  {loadingLots ? (
                    <SDLPageLoader />
                  ) : (
                    <SDLDataTable
                      data={rows}
                      columns={columns}
                      dataKey="key"
                      emptyMessage="No stock of this item at this location yet."
                    />
                  )}
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </>
  );
};

export default EppStockBal;
