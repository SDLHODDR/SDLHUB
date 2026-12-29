import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { handleError } from "../../../../../shared/services/errorHandler";
import { exportPayList, getPayListPage, getPayListParties, getPayListSetup } from "../../../services/eppPayListService";
import EppPageHeader from "../../../components/common/EppPageHeader";
import TickBox from "../../../components/common/EppTickBox";
import VendorField from "../../vendor/common/VendorField";
import { ok } from "../../outward/outwardUtils";
import { money } from "../opbal/opBalUtils";
import "../../../components/common/eppGetData.css";
import "./payList.css";

const TITLE = "Payment";
const PAGE_SIZES = [25, 50, 100];
const num = { className: "text-end", alignHeader: "right" };
// The list's columns (the keys the server sorts and searches by), as the old list.
const COLS = [
  { field: "id", header: "ID", style: { width: "7%" } },
  { field: "tranId", header: "Transaction ID", style: { width: "13%" } },
  { field: "tranDate", header: "Transaction Date", style: { width: "10%" } },
  { field: "payAmt", header: "Payment Net Amt", style: { width: "10%" }, ...num },
  { field: "debAmt", header: "Debit Net Amt", style: { width: "10%" }, ...num },
  { field: "refNo", header: "Reference No", style: { width: "12%" } },
  { field: "refDate", header: "Reference Date", style: { width: "9%" } },
  { field: "billNo", header: "Bill No", style: { width: "11%" } },
  { field: "billDate", header: "Bill Date", style: { width: "9%" } },
  { field: "dueDate", header: "Due Date", style: { width: "9%" } },
];
const ALL_COLS = COLS.map((c) => c.field);

/*
 * EPP > Accounts > Lists/Reports > Payment (old list_payment.php "Payment Voucher"): a sundry's payment vouchers in a
 * date range, one row per bill paid. Paged, sorted and searched on the server (the search looks in the ticked
 * columns); Export gives every row of the search as Excel.
 */
const EppPaymentList = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [form, setForm] = useState({ type: "", code: "", from: "", to: "" });
  const [errors, setErrors] = useState({});
  const [parties, setParties] = useState([]);
  const [partiesLoading, setPartiesLoading] = useState(false);
  const [cols, setCols] = useState(ALL_COLS); // columns the search looks in
  const [query, setQuery] = useState(null); // the filters of the shown list (null: none asked yet)
  const [view, setView] = useState({ first: 0, rows: PAGE_SIZES[0], sortField: "", sortOrder: 1, search: "" });
  const [search, setSearch] = useState(""); // as typed (the list follows after a pause)
  const [page, setPage] = useState(null); // { rows, total, vouchers, payAmt, debAmt }
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const seq = useRef(0);
  const searchTimer = useRef(null);

  useEffect(() => {
    let live = true;
    getPayListSetup()
      .then((res) => {
        if (!live) return;
        const s = ok(res, "Unable to load the page.");
        setSetup(s);
        setForm((p) => ({ ...p, from: s.from, to: s.to }));
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the page." });
        setSetup({ failed: true, types: [] });
      });
    return () => {
      live = false;
    };
  }, []);

  // Loads a page of the list: q = filters, v = page / sort / search, c = the columns searched.
  const load = (q, v, c) => {
    const mine = ++seq.current;
    setQuery(q);
    setView(v);
    setCols(c);
    setLoading(true);
    getPayListPage({ ...q, ...v, cols: c.join(",") })
      .then((res) => mine === seq.current && setPage(ok(res, "Unable to load the payments.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the payments." });
      })
      .finally(() => mine === seq.current && setLoading(false));
  };

  // Typing in the search box: the list follows after a pause, from its first page.
  const typeSearch = (text) => {
    setSearch(text);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      if (query && text.trim() !== view.search) load(query, { ...view, search: text.trim(), first: 0 }, cols);
    }, 450);
  };

  const setField = async (name, value) => {
    setErrors((p) => ({ ...p, [name]: "" }));
    setForm((p) => ({ ...p, [name]: value ?? "", ...(name === "type" ? { code: "" } : {}) }));
    if (name !== "type") return;
    setParties([]);
    if (!value) return;
    setPartiesLoading(true);
    try {
      setParties(ok(await getPayListParties(value), "Unable to load the names.").parties || []);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the names." });
    } finally {
      setPartiesLoading(false);
    }
  };

  const getData = (event) => {
    event.preventDefault();
    const next = {};
    if (!form.type) next.type = "Please select the sundry type.";
    if (!form.code) next.code = "Please select the sundry name.";
    if (!form.from) next.from = "Please enter the from date.";
    if (!form.to) next.to = "Please enter the to date.";
    else if (form.from && form.to < form.from) next.to = "The to date can't be before the from date.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setPage(null);
    load({ ...form }, { ...view, first: 0 }, cols);
  };

  const cancel = () => {
    seq.current++;
    clearTimeout(searchTimer.current);
    setForm({ type: "", code: "", from: setup?.from || "", to: setup?.to || "" });
    setParties([]);
    setErrors({});
    setQuery(null);
    setPage(null);
    setSearch("");
    setCols(ALL_COLS);
    setView({ first: 0, rows: PAGE_SIZES[0], sortField: "", sortOrder: 1, search: "" });
    setLoading(false);
  };

  const exportAll = async () => {
    if (!query || exporting) return;
    setExporting(true);
    try {
      await exportPayList({
        ...query,
        search: view.search,
        cols: cols.join(","),
        sortField: view.sortField,
        sortOrder: view.sortOrder,
      });
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to export the payments." });
    } finally {
      setExporting(false);
    }
  };

  if (setup === null) return <SDLPageLoader />;

  const toggleCol = (field, on) => {
    const next = on ? ALL_COLS.filter((c) => c === field || cols.includes(c)) : cols.filter((c) => c !== field);
    // The ticked columns only matter while something is searched.
    if (query && view.search) load(query, { ...view, first: 0 }, next);
    else setCols(next);
  };
  const partyLabel = parties.find((p) => p.value === query?.code)?.label || query?.code;
  const columns = COLS.map((c) => ({
    ...c,
    sortable: true,
    ...(c.field === "payAmt" || c.field === "debAmt" ? { body: (r) => money(r[c.field]) } : {}),
  }));

  return (
    <>
      <EppPageHeader title={entry?.screen.name || TITLE} />
      <div className="card">
        <div className="card-body">
          <form className="row g-3 align-items-start" noValidate onSubmit={getData}>
            <div className="col-lg-2 col-md-6">
              <VendorField
                type="select"
                name="type"
                label="Sundry Type"
                value={form.type}
                options={setup.types || []}
                onChange={setField}
                required
                error={errors.type}
                disabled={setup.failed}
                idPrefix="epp-pyl"
              />
            </div>
            <div className="col-lg-4 col-md-6">
              <VendorField
                type="select"
                name="code"
                label="Sundry Name"
                value={form.code}
                options={parties}
                onChange={setField}
                required
                error={errors.code}
                disabled={!form.type}
                isLoading={partiesLoading}
                placeholder={form.type ? "Please Select" : "Select the type first"}
                idPrefix="epp-pyl"
              />
            </div>
            <div className="col-lg-2 col-md-4">
              <VendorField
                type="date"
                name="from"
                label="From Date"
                value={form.from}
                onChange={setField}
                required
                error={errors.from}
                idPrefix="epp-pyl"
              />
            </div>
            <div className="col-lg-2 col-md-4">
              <VendorField
                type="date"
                name="to"
                label="To Date"
                value={form.to}
                onChange={setField}
                required
                error={errors.to}
                idPrefix="epp-pyl"
              />
            </div>
            <div className="col-lg-2 col-md-4">
              <label className="form-label d-none d-md-block">&nbsp;</label>
              <div className="epp-pyl-btns">
                <button type="submit" className="btn btn-primary epp-get-btn" disabled={loading || setup.failed}>
                  {loading && !page ? "Loading..." : "Get Data"}
                </button>
                <button type="button" className="btn btn-secondary" onClick={cancel}>
                  Cancel
                </button>
              </div>
            </div>
          </form>

          <div className="epp-pyl-cols">
            <b>Search in:</b>
            {COLS.map((c) => (
              <label key={c.field}>
                <TickBox
                  checked={cols.includes(c.field)}
                  onChange={(on) => toggleCol(c.field, on)}
                  label={`Search in ${c.header}`}
                />
                {c.header}
              </label>
            ))}
          </div>

          {query && (
            <>
              <div className="epp-pyl-bar">
                <span className="text-muted small">
                  {partyLabel}: {page ? `${page.total} row(s), ${page.vouchers} voucher(s)` : "loading..."}
                  {page && page.total > 0 && (
                    <>
                      {" "}
                      · Payment total <b>{money(page.payAmt)}</b> · Debit total <b>{money(page.debAmt)}</b>
                    </>
                  )}
                </span>
                <div className="epp-pyl-tools">
                  <input
                    type="search"
                    className="form-control epp-pyl-search"
                    placeholder="Search the ticked columns"
                    value={search}
                    onChange={(event) => typeSearch(event.target.value)}
                    aria-label="Search payments"
                  />
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={exportAll}
                    disabled={exporting || !page || page.total === 0}
                  >
                    <i className="ti ti-file-spreadsheet me-1" />
                    {exporting ? "Exporting..." : "Export Excel"}
                  </button>
                </div>
              </div>
              <SDLDataTable
                className="epp-pyl-table"
                data={page?.rows || []}
                columns={columns}
                dataKey="key"
                loading={loading}
                lazy
                paginator
                totalRecords={page?.total || 0}
                first={view.first}
                rows={view.rows}
                rowsPerPageOptions={PAGE_SIZES}
                onPage={(e) => load(query, { ...view, first: e.first, rows: e.rows }, cols)}
                sortField={view.sortField || undefined}
                sortOrder={view.sortOrder}
                onSort={(e) =>
                  load(query, { ...view, sortField: e.sortField || "", sortOrder: e.sortOrder || 1, first: 0 }, cols)
                }
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage={view.search ? `No payment matches "${view.search}".` : "No payments in these dates."}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppPaymentList;
