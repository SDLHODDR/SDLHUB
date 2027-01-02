import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import {
  calcAssetSale,
  getAssetSale,
  saveAssetSale,
  searchAssetSaleCustomers,
} from "../../../services/eppAssetSaleService";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./asset.css";

const TITLE = "Asset Sales";
const FAILED = { failed: true, list: [], sale: null, assets: [], envs: [], accounts: [], costCentres: [] };
const EMPTY = { code: "", cust: "", date: "", env: "", sale: "", acctPl: "", cctrPl: "", acctLoss: "", cctrLoss: "" };
const NO_CALC = { chap: "", class: "", envs: [], book: "", tax: "", total: "", profit: "", loss: "" };
const AMOUNT_RE = /^\d{0,12}(\.\d{0,2})?$/;
const formOf = (s) => (s ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, s[k] ?? ""])) : EMPTY);
const calcOf = (s, envs) =>
  s
    ? { chap: s.chap, class: s.class, envs, book: s.book, tax: s.tax, total: s.total, profit: s.profit, loss: s.loss }
    : NO_CALC;
const calcKey = (f) => [f.code, f.cust, f.env, f.sale, f.date].join("|");
const money = (v) =>
  v === "" || v == null
    ? ""
    : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/*
 * EPP > Accounts > Asset > Asset Sales (old asset_sales.php): an asset's sale (one per asset). With nothing picked the
 * form adds one; pick a sale at the top right to change it. Tax Chapter / Class come from the asset's item and the
 * customer, the tax from the chosen environment (worked out on the server as the picks change), Profit / Loss against
 * the asset's book value (Residual Value Comp). Save only, as the old page.
 */
const EppAssetSale = ({ entry }) => {
  const [data, setData] = useState(null); // getAssetSale response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [calc, setCalc] = useState(NO_CALC);
  const [custOpts, setCustOpts] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | load | save
  const seq = useRef(0);
  const calcSeq = useRef(0);
  const timers = useRef({});
  const loaded = useRef(calcKey(EMPTY)); // the picks as loaded: a loaded sale shows its saved figures until one changes

  const show = (next) => {
    setData(next);
    setForm(formOf(next.sale));
    setCalc(calcOf(next.sale, next.envs || []));
    setCustOpts(next.sale?.cust ? [{ value: next.sale.cust, label: next.sale.custText || next.sale.cust }] : []);
    setErrors({});
    loaded.current = calcKey(formOf(next.sale));
    timers.current.custValue = next.sale?.cust || "";
    findCust("");
  };

  // The customer picker's matches for what is typed (the chosen one kept).
  function findCust(q) {
    clearTimeout(timers.current.cust);
    timers.current.cust = setTimeout(
      () => {
        const mine = (timers.current.custSeq || 0) + 1;
        timers.current.custSeq = mine;
        searchAssetSaleCustomers(q)
          .then((res) => {
            if (mine !== timers.current.custSeq || !res?.status) return;
            setCustOpts((p) => {
              const found = res.data || [];
              const chosen = p.filter(
                (o) => o.value === timers.current.custValue && !found.some((f) => f.value === o.value),
              );
              return [...chosen, ...found];
            });
          })
          .catch(() => {});
      },
      q ? 300 : 0,
    );
  }

  useEffect(() => {
    const mine = ++seq.current;
    getAssetSale()
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the asset sales.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the asset sales." });
        setData(FAILED);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Tax, total and profit / loss follow the picks (a moment after typing stops).
  const saleId = data?.sale?.id || "";
  useEffect(() => {
    if (calcKey(form) === loaded.current) return undefined;
    const t = setTimeout(() => {
      const mine = ++calcSeq.current;
      const { code, cust, env, sale, date } = form;
      calcAssetSale(saleId, { code, cust, env, sale, date })
        .then((res) => {
          if (mine !== calcSeq.current || !res?.status) return;
          const c = res.data || {};
          setCalc({ ...NO_CALC, ...c, envs: c.envs || [] });
          if ((c.env || "") !== env) setForm((p) => ({ ...p, env: c.env || "" }));
        })
        .catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [form.code, form.cust, form.env, form.sale, form.date, saleId]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return false;
      show(next);
      if (what !== "load") notifySuccess(res.message || "Saved.");
      return true;
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return false;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const sale = data?.sale || null;
  const editable = Boolean(data?.canEdit) && !data?.failed;

  const open = (id) => {
    if (busy) return;
    run("load", () => getAssetSale(id), "Unable to load the asset sale.").then((done) => done && id && setView("form"));
  };

  const setField = (name, value) => {
    const v = value ?? "";
    if (name === "sale" && !AMOUNT_RE.test(v)) return;
    if (name === "cust") timers.current.custValue = v;
    setForm((p) => ({ ...p, [name]: v }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const handleSave = () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.code) next.code = "Please select the asset.";
    if (!form.cust) next.cust = "Please select the customer.";
    if (!form.date) next.date = "Please enter the date.";
    if (form.sale === "") next.sale = "Please enter the sale amount.";
    if (!form.acctPl) next.acctPl = "Please select the Profit A/c.";
    if (!form.acctLoss) next.acctLoss = "Please select the Loss A/c.";
    setErrors(next);
    if (Object.keys(next).length) return;
    run("save", () => saveAssetSale(sale?.id || "", form), "Unable to save the asset sale.");
  };

  if (!data) return <SDLPageLoader />;

  const ro = { disabled: true };
  const q = "col-lg-3 col-md-6";
  const values = {
    ...form,
    chap: calc.chap,
    class: calc.class,
    tax: money(calc.tax),
    total: money(calc.total),
    profit: money(calc.profit),
    loss: money(calc.loss),
  };
  const fields = [
    [
      "code",
      "Asset Code",
      "select",
      data.assets,
      true,
      "col-lg-4 col-md-6",
      { placeholder: `Please Select (${data.assets.length})` },
    ],
    [
      "cust",
      "Customer",
      "select",
      custOpts,
      true,
      "col-lg-5 col-md-6",
      { onSearch: findCust, placeholder: "Type to search customers" },
    ],
    ["date", "Date", "date", null, true, "col-lg-3 col-md-6"],
    ["chap", "Tax Chapter", "formula", null, false, q, ro],
    ["class", "Tax Class", "formula", null, false, q, ro],
    ["env", "Tax Environment", "select", calc.envs, false, q],
    ["sale", "Sale Amount", "number", null, true, q],
    ["tax", "Tax Amount", "formula", null, false, q, ro],
    ["total", "Total Amount", "formula", null, false, q, ro],
    ["profit", "Profit Amount", "formula", null, false, q, ro],
    ["acctPl", "Profit A/c", "select", data.accounts, true, q],
    ["cctrPl", "Cost Center Profit", "select", data.costCentres, false, q],
    ["loss", "Loss Amount", "formula", null, false, q, ro],
    ["acctLoss", "Loss A/c", "select", data.accounts, true, q],
    ["cctrLoss", "Cost Center Loss", "select", data.costCentres, false, q],
  ];
  const label = (r) => r.label || r.code;
  const recordColumns = [
    { field: "tranId", header: "Sale No", style: { width: "8%" } },
    { field: "label", header: "Asset" },
    { field: "cust", header: "Customer", style: { width: "22%" } },
    { field: "date", header: "Date", style: { width: "11%" } },
    {
      field: "total",
      header: "Total Amount",
      style: { width: "12%" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.total),
    },
  ];

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={entry?.screen?.name || TITLE} meta={sale ? `Sale No ${sale.tranId}` : null}>
        <div className="epp-mst-actions epp-ct-actions">
          <EppChangeLogButton
            screen="asset_sales"
            code={sale?.id || ""}
            title={sale ? label(list.find((r) => r.id === sale.id) || sale) : ""}
            disabled={data.failed}
          />
          <div className="epp-ct-picker">
            <SDLReactSelect
              value={sale?.id || ""}
              options={list.map((r) => ({ value: r.id, label: label(r) }))}
              onChange={(id) => open(id || "")}
              placeholder={`Sales (${list.length})`}
              isDisabled={Boolean(busy) || data.failed}
              maxShown={200}
            />
          </div>
          <EppViewToggle
            view={view}
            onToggle={() => {
              if (busy) return;
              if (sale) open("");
              setView(view === "table" ? "form" : "table");
            }}
            disabled={Boolean(busy) || data.failed}
          />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {view === "table" ? (
            <EppRecordsTable
              rows={list.map((r) => ({ ...r, code: r.id }))}
              columns={recordColumns}
              openCode={sale?.id ?? null}
              disabled={Boolean(busy)}
              changedWidth="150px"
              onOpen={(id) => open(id)}
              monthBy="date"
              noun="sale(s)"
            />
          ) : data.failed ? (
            <div className="text-center text-muted py-5">Unable to load the asset sales. Please try again.</div>
          ) : (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                handleSave();
              }}
            >
              <VendorGrid
                fields={fields}
                values={values}
                setField={setField}
                errors={errors}
                disabled={Boolean(busy) || !editable}
                idPrefix="epp-asl"
              />
              <p className="text-muted small mt-3 mb-0 text-center">
                {form.code && calc.book !== ""
                  ? `Book value (Residual Value Comp): ${money(calc.book)}. Sale Amount above it is profit, below it is loss.`
                  : editable && !sale
                    ? "A new sale: pick the asset and customer. To change a sale, pick it at the top right."
                    : ""}
              </p>
              {editable && (
                <div className="epp-vnd-form-actions">
                  <SaveButton
                    type="submit"
                    onClick={undefined}
                    isSubmitting={busy === "save"}
                    disabled={Boolean(busy)}
                  />
                  <CancelButton onClick={() => open("")} disabled={Boolean(busy)} />
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAssetSale;
