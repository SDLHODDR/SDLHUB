import { useEffect, useRef, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import EppModal from "../../../components/common/EppModal";
import { getPoOptions, previewPoTax, savePoLines } from "../../../services/eppPurchaseOrderService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money, qtyError, rateError } from "./poUtils";

let rowKey = 0;
const newRow = () => ({
  key: ++rowKey,
  itemCode: "",
  unit: "",
  quantity: "",
  rate: "",
  taxEnv: "",
  taxEnvs: [],
  reqDate: "",
  amount: "",
  tax: "",
  total: "",
  loading: false,
  error: "",
});

/*
 * Add Item (old purchase_order_details.php?fl=multi): rows of item, quantity, rate, tax environment and
 * expected date. Choosing an item fills its unit, the supplier's price-list rate and tax environment; the
 * tax is worked out as the row is filled. Rows can be added / removed; each item only once.
 */
const PoAddItemsModal = ({ po, sizesHint, onClose, onSaved }) => {
  const [options, setOptions] = useState(null); // [{ value, label }] | null while loading
  const [rows, setRows] = useState(() => [newRow()]);
  const [busy, setBusy] = useState(false);
  const timers = useRef({});

  useEffect(() => {
    let live = true;
    getPoOptions("items", { po: po.poNo })
      .then((res) => live && setOptions(ok(res, "Unable to load the items.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Purchase Order", fallback: "Unable to load the items." });
        setOptions([]);
      });
    const t = timers.current;
    return () => {
      live = false;
      Object.values(t).forEach(clearTimeout);
    };
  }, [po.poNo]);

  const patch = (key, values) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...values } : r)));

  // Tax of a row, a moment after its last change.
  const workOut = (row) => {
    clearTimeout(timers.current[row.key]);
    if (!row.itemCode || qtyError(row.quantity) || rateError(row.rate)) {
      patch(row.key, { amount: "", tax: "", total: "" });
      return;
    }
    timers.current[row.key] = setTimeout(async () => {
      try {
        const res = await previewPoTax({
          po: po.poNo,
          itemCode: row.itemCode,
          taxEnv: row.taxEnv,
          quantity: row.quantity,
          rate: row.rate,
        });
        const t = ok(res, "Unable to work out the tax.");
        if (t) patch(row.key, { amount: t.amount, tax: t.tax, total: t.total, error: "" });
      } catch (error) {
        patch(row.key, {
          amount: "",
          tax: "",
          total: "",
          error: error?.data?.message || "Unable to work out the tax.",
        });
      }
    }, 400);
  };

  const setField = (row, name, value) => {
    const next = { ...row, [name]: value, error: "" };
    patch(row.key, { [name]: value, error: "" });
    workOut(next);
  };

  const chooseItem = async (row, itemCode) => {
    const base = { itemCode: itemCode || "", unit: "", taxEnvs: [], taxEnv: "", rate: "", error: "" };
    patch(row.key, { ...base, loading: Boolean(itemCode) });
    if (!itemCode) return workOut({ ...row, ...base });
    try {
      const d = ok(await getPoOptions("item", { po: po.poNo, item: itemCode }), "Unable to load the item.");
      const next = {
        ...row,
        ...base,
        unit: d.unit,
        rate: d.rate || "",
        taxEnv: d.taxEnv,
        taxEnvs: d.taxEnvs,
        loading: false,
      };
      patch(row.key, next);
      workOut(next);
    } catch (error) {
      patch(row.key, { loading: false });
      handleError(error, { context: "Purchase Order", fallback: "Unable to load the item." });
    }
  };

  const save = async () => {
    const used = rows.filter((r) => r.itemCode);
    if (!used.length) {
      setRows((rs) => rs.map((r, i) => (i === 0 ? { ...r, error: "Please select the item." } : r)));
      return;
    }
    const rowError = (r) =>
      qtyError(r.quantity) ||
      rateError(r.rate) ||
      (r.reqDate && r.reqDate < po.ordDate ? "The expected date can't be before the order date." : "");
    const errs = Object.fromEntries(used.map((r) => [r.key, rowError(r)]));
    if (Object.values(errs).some(Boolean)) {
      setRows((rs) => rs.map((r) => (r.itemCode ? { ...r, error: errs[r.key] } : r)));
      return;
    }
    setBusy(true);
    try {
      const res = await savePoLines({
        po: po.poNo,
        lines: used.map(({ itemCode, quantity, rate, taxEnv, reqDate }) => ({
          itemCode,
          quantity,
          rate,
          taxEnv,
          reqDate,
        })),
      });
      const saved = ok(res, "Unable to add the items.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setRows((rs) => {
          let i = -1;
          return rs.map((r) => {
            if (!r.itemCode) return r;
            i += 1;
            return fe[String(i)] ? { ...r, error: fe[String(i)] } : r;
          });
        });
      }
      handleError(error, { context: "Purchase Order", fallback: "Unable to add the items." });
    } finally {
      setBusy(false);
    }
  };

  const chosen = rows.map((r) => r.itemCode).filter(Boolean);
  const sum = (k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);

  return (
    <EppModal
      title="Add Item"
      subtitle={`Purchase Order ${po.poNo} - ${po.suppName}`}
      size="xl"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy} disabled={options === null}>
            Save
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <div className="table-responsive epp-po-rows">
        <table className="table table-bordered align-middle mb-2">
          <thead>
            <tr>
              <th style={{ width: 40 }}>#</th>
              <th style={{ minWidth: 260 }}>Item</th>
              <th style={{ width: 70 }}>Unit</th>
              <th style={{ width: 110 }}>Quantity</th>
              <th style={{ width: 120 }}>Rate</th>
              <th style={{ minWidth: 190 }}>Tax Environment</th>
              <th style={{ width: 150 }}>Expected Date</th>
              <th style={{ width: 110 }} className="text-end">
                Amount
              </th>
              <th style={{ width: 100 }} className="text-end">
                Tax
              </th>
              <th style={{ width: 110 }} className="text-end">
                Net
              </th>
              <th style={{ width: 44 }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key}>
                <td className="text-center fw-semibold">{i + 1}</td>
                <td>
                  <SDLReactSelect
                    value={r.itemCode}
                    options={(options || []).filter((o) => o.value === r.itemCode || !chosen.includes(o.value))}
                    onChange={(next) => chooseItem(r, next)}
                    placeholder={options === null ? "Loading..." : `Select item (${options.length})`}
                    isDisabled={busy || options === null}
                    isLoading={r.loading}
                    hasError={Boolean(r.error)}
                  />
                  {r.error && <div className="invalid-feedback d-block">{r.error}</div>}
                </td>
                <td className="text-center">{r.unit || "-"}</td>
                <td>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="form-control text-end"
                    value={r.quantity}
                    disabled={busy || !r.itemCode}
                    onChange={(e) => setField(r, "quantity", e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="form-control text-end"
                    value={r.rate}
                    disabled={busy || !r.itemCode}
                    onChange={(e) => setField(r, "rate", e.target.value)}
                  />
                </td>
                <td>
                  <SDLReactSelect
                    value={r.taxEnv}
                    options={r.taxEnvs}
                    onChange={(next) => setField(r, "taxEnv", next || "")}
                    placeholder="Select"
                    isDisabled={busy || !r.itemCode}
                  />
                </td>
                <td>
                  <SDLCalendar
                    value={isoToDate(r.reqDate)}
                    onChange={(date) => patch(r.key, { reqDate: date ? toISODate(date) : "" })}
                    minDate={isoToDate(po.ordDate)}
                    allowAllDates
                    showHolidays={false}
                    disabled={busy || !r.itemCode}
                  />
                </td>
                <td className="text-end">{money(r.amount)}</td>
                <td className="text-end">{money(r.tax)}</td>
                <td className="text-end fw-semibold">{money(r.total)}</td>
                <td className="text-center">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    title="Remove row"
                    disabled={busy || rows.length === 1}
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  >
                    <i className="ti ti-x" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={7}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  disabled={busy || rows.length >= 25}
                  onClick={() => setRows((rs) => [...rs, newRow()])}
                >
                  <i className="ti ti-plus me-1" />
                  Add Row
                </button>
                {sizesHint && <span className="ms-3 text-muted small">{sizesHint}</span>}
              </td>
              <td className="text-end fw-semibold">{money(sum("amount"))}</td>
              <td className="text-end fw-semibold">{money(sum("tax"))}</td>
              <td className="text-end fw-semibold">{money(sum("total"))}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </EppModal>
  );
};

export default PoAddItemsModal;
