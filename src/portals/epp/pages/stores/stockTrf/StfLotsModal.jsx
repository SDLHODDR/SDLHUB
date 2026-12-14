import { useEffect, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getStockTrfOptions, saveStockTrfLots } from "../../../services/eppStockTrfService";
import EppModal from "../../../components/common/EppModal";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import { amt2, qty3 } from "../adjIssue/adjIssueUtils";

const keyOf = (r) => `${r.lot}|${r.bin}`;
const CONTEXT = "Stock Transfer - Site";

/*
 * Transfer Details (old stock_transfer_details.php?flag=Transfer): pick the item (or `itemCode` to change one), then
 * tick its lots / bins with stock on the transfer's date, enter the quantity (up to the bin's stock) and choose the bin
 * it goes to at the site to. Saving replaces the item's lines. onSaved(data) gets { adj, lines }.
 */
const StfLotsModal = ({ adj, itemCode: fixedItem = "", itemLabel: fixedLabel = "", onClose, onSaved }) => {
  const [items, setItems] = useState(fixedItem ? [] : null); // [{ value, label }] | null while loading
  const [item, setItem] = useState(fixedItem);
  const [stock, setStock] = useState(null); // { unit, bins, lots } | null
  const [picked, setPicked] = useState({}); // key -> { quantity, binTo }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  // The item list (when adding).
  useEffect(() => {
    if (fixedItem) return undefined;
    let live = true;
    getStockTrfOptions(adj.tranId)
      .then((res) => live && setItems(ok(res, "Unable to load the items.").items))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: CONTEXT, fallback: "Unable to load the items." });
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adj.tranId, fixedItem]);

  // The chosen item's lots / bins (with what the transfer already has).
  useEffect(() => {
    if (!item) return undefined;
    let live = true;
    getStockTrfOptions(adj.tranId, item)
      .then((res) => {
        if (!live) return;
        const s = ok(res, "Unable to load the item's stock.");
        setStock(s);
        setPicked(
          Object.fromEntries(
            s.lots
              .filter((l) => l.quantity)
              .map((l) => [keyOf(l), { quantity: qty3(l.quantity), binTo: l.binTo || "NA" }]),
          ),
        );
        setErrors({});
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: CONTEXT, fallback: "Unable to load the item's stock." });
        setStock({ unit: "", bins: [], lots: [] });
      });
    return () => {
      live = false;
    };
  }, [adj.tranId, item]);

  // Loading while an item is chosen and its lots haven't come yet (chooseItem clears them).
  const loadingLots = Boolean(item) && !stock;

  const chooseItem = (next) => {
    setItem(next || "");
    setStock(null);
    setPicked({});
    setErrors({});
  };

  const toggle = (row, on) => {
    const k = keyOf(row);
    setPicked((p) => {
      const n = { ...p };
      // Ticking transfers the bin's whole stock to the same bin (when it is a stock bin, else NA); change as needed.
      const same = (stock?.bins || []).some((b) => b.value === row.bin);
      if (on) n[k] = { quantity: qty3(row.balance), binTo: same ? row.bin : "NA" };
      else delete n[k];
      return n;
    });
    setErrors((e) => ({ ...e, [k]: "", _: "" }));
  };

  const setValue = (row, name, value) => {
    const k = keyOf(row);
    setPicked((p) => ({ ...p, [k]: { ...p[k], [name]: value } }));
    setErrors((e) => ({ ...e, [k]: "", _: "" }));
  };

  const save = async () => {
    if (busy || !stock) return;
    if (!item) {
      setErrors({ _: "Please select the item." });
      return;
    }
    const next = {};
    stock.lots.forEach((l) => {
      const k = keyOf(l);
      const p = picked[k];
      if (!p) return;
      const e = qtyError(p.quantity);
      if (e) next[k] = e;
      else if (Number(p.quantity) > Number(l.balance)) next[k] = `Only ${qty3(l.balance)} in stock.`;
      else if (!p.binTo) next[k] = "Please select the bin to.";
    });
    if (!fixedItem && !Object.keys(picked).length) next._ = "Please tick the lots to transfer.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await saveStockTrfLots({
        id: adj.tranId,
        itemCode: item,
        lots: stock.lots
          .filter((l) => keyOf(l) in picked)
          .map((l) => {
            const p = picked[keyOf(l)];
            return { lot: l.lot, bin: l.bin, quantity: String(p.quantity).trim(), binTo: p.binTo };
          }),
      });
      const saved = ok(res, "Unable to save the item's lots.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: CONTEXT, fallback: "Unable to save the item's lots." });
    } finally {
      setBusy(false);
    }
  };

  const lots = stock?.lots || [];
  const rows = lots.map((l) => ({
    ...l,
    key: keyOf(l),
    on: keyOf(l) in picked,
    p: picked[keyOf(l)],
    err: errors[keyOf(l)] || "",
    busy,
  }));
  const total = rows.reduce((s, r) => s + (r.on ? Number(r.p.quantity) || 0 : 0), 0);
  const value = rows.reduce((s, r) => s + (r.on ? (Number(r.p.quantity) || 0) * (Number(r.rate) || 0) : 0), 0);

  const num = (header, body, width = "110px") => ({
    header,
    body,
    style: { width },
    className: "text-end",
    alignHeader: "right",
  });
  const input = (r, name, extra = {}) => (
    <input
      type="text"
      className={`form-control${extra.className || ""}${r.err ? " is-invalid" : ""}`}
      inputMode={extra.inputMode}
      maxLength={extra.maxLength}
      value={r.p?.[name] ?? ""}
      disabled={r.busy || !r.on}
      onChange={(e) => setValue(r, name, e.target.value)}
    />
  );

  const columns = [
    {
      header: "",
      style: { width: "36px" },
      className: "text-center",
      body: (r) => (
        <input
          type="checkbox"
          className="form-check-input"
          checked={r.on}
          disabled={r.busy}
          onChange={(e) => toggle(r, e.target.checked)}
        />
      ),
    },
    { field: "lot", header: "Lot No", style: { width: "105px" }, className: "fw-semibold" },
    { field: "bin", header: "Bin No", style: { width: "80px" } },
    num("Lot Qty", (r) => qty3(r.balance), "80px"),
    num("Rate", (r) => amt2(r.rate), "80px"),
    { header: "Mfg Date", body: (r) => formatDashDate(r.mfgDate), style: { width: "100px" } },
    { header: "Exp Date", body: (r) => formatDashDate(r.expDate), style: { width: "100px" } },
    {
      header: "Quantity",
      alignHeader: "right",
      style: { width: "120px" },
      body: (r) => (
        <div>
          {input(r, "quantity", { className: " text-end", inputMode: "decimal" })}
          {r.err && <div className="invalid-feedback d-block">{r.err}</div>}
        </div>
      ),
    },
    {
      header: "Bin No To",
      style: { width: "170px" },
      body: (r) => (
        <SDLReactSelect
          value={r.p?.binTo || ""}
          options={stock?.bins || []}
          onChange={(next) => setValue(r, "binTo", next || "")}
          isClearable={false}
          isDisabled={r.busy || !r.on}
        />
      ),
    },
  ];

  const itemLabel = fixedLabel || fixedItem || (items || []).find((o) => o.value === item)?.label || item;

  return (
    <EppModal
      title="Transfer Details"
      subtitle={`Stock Transfer ${adj.tranId} - ${formatDashDate(adj.tranDate)} - to ${adj.siteTo}`}
      size="xl"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy} disabled={!stock || loadingLots}>
            Save
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      {items === null ? (
        <SDLPageLoader />
      ) : (
        <>
          <div className="row g-3 mb-3 align-items-end">
            <div className="col-md-7">
              <label className="form-label">
                Item Description <span className="text-danger">*</span>
              </label>
              {fixedItem ? (
                <div className="form-control bg-light">{itemLabel}</div>
              ) : (
                <SDLReactSelect
                  value={item}
                  options={items}
                  onChange={chooseItem}
                  placeholder={`Select item (${items.length})`}
                  isDisabled={busy}
                  hasError={Boolean(errors._ && !item)}
                />
              )}
            </div>
            {stock && (
              <div className="col-md-5 text-md-end small text-muted">
                Unit <b>{stock.unit || "-"}</b> · To transfer <b>{qty3(total)}</b> · Value <b>{amt2(value)}</b>
              </div>
            )}
          </div>
          {errors._ && <div className="text-danger small mb-2">{errors._}</div>}
          {!item ? (
            <div className="text-muted small">Select the item to see its lots with stock on the transfer date.</div>
          ) : loadingLots || !stock ? (
            <SDLPageLoader />
          ) : (
            <SDLDataTable
              data={rows}
              columns={columns}
              dataKey="key"
              paginator={false}
              scrollable
              scrollHeight="420px"
              tableStyle={{ minWidth: "900px" }}
              emptyMessage="No stock of this item on the transfer date."
            />
          )}
          {fixedItem && (
            <div className="form-text">Untick every lot and save to take the item out of the transfer.</div>
          )}
        </>
      )}
    </EppModal>
  );
};

export default StfLotsModal;
