import { useEffect, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getDestructOptions, saveDestructLots } from "../../../services/eppDestructService";
import EppModal from "../../../components/common/EppModal";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import { amt2, qty3 } from "../adjIssue/adjIssueUtils";

const keyOf = (r) => `${r.lot}|${r.bin}`;
const CONTEXT = "Destruction Stock";

/*
 * Stock Destruction Details (old stock_transfer_details.php?flag=Destruction): pick the item (or `itemCode` to change
 * one), then tick its lots / bins with stock on the destruction's date and enter the quantity to destroy (up to the
 * bin's stock), the actual quantity and the reason. A bin with stock movements after the date can't be ticked.
 * Saving replaces the item's lines. onSaved(data) gets { adj, lines }.
 */
const DstLotsModal = ({
  adj,
  itemCode: fixedItem = "",
  itemLabel: fixedLabel = "",
  reasonMax = 100,
  onClose,
  onSaved,
}) => {
  const [items, setItems] = useState(fixedItem ? [] : null); // [{ value, label }] | null while loading
  const [item, setItem] = useState(fixedItem);
  const [stock, setStock] = useState(null); // { unit, lots } | null
  const [picked, setPicked] = useState({}); // key -> { quantity, actQty, reason }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  // The item list (when adding).
  useEffect(() => {
    if (fixedItem) return undefined;
    let live = true;
    getDestructOptions(adj.tranId)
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

  // The chosen item's lots / bins (with what the destruction already has).
  useEffect(() => {
    if (!item) return undefined;
    let live = true;
    getDestructOptions(adj.tranId, item)
      .then((res) => {
        if (!live) return;
        const s = ok(res, "Unable to load the item's stock.");
        setStock(s);
        setPicked(
          Object.fromEntries(
            s.lots
              .filter((l) => l.quantity)
              .map((l) => [
                keyOf(l),
                { quantity: qty3(l.quantity), actQty: l.actQty ? qty3(l.actQty) : "", reason: l.reason || "" },
              ]),
          ),
        );
        setErrors({});
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: CONTEXT, fallback: "Unable to load the item's stock." });
        setStock({ unit: "", lots: [] });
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
      // Ticking destroys the bin's whole stock; change it as needed.
      if (on) n[k] = { quantity: qty3(row.balance), actQty: qty3(row.balance), reason: "" };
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
      const act = String(p.actQty).trim();
      if (e) next[k] = e;
      else if (Number(p.quantity) > Number(l.balance)) next[k] = `Only ${qty3(l.balance)} in stock.`;
      else if (act && Number(act) !== 0 && qtyError(act)) next[k] = `Actual quantity: ${qtyError(act)}`;
      else if (act && Number(act) > Number(l.balance)) next[k] = `Actual quantity can't be above ${qty3(l.balance)}.`;
      else if (p.reason.trim().length > reasonMax) next[k] = `Reason can be at most ${reasonMax} characters.`;
    });
    if (!fixedItem && !Object.keys(picked).length) next._ = "Please tick the lots to destroy.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await saveDestructLots({
        id: adj.tranId,
        itemCode: item,
        lots: stock.lots
          .filter((l) => keyOf(l) in picked)
          .map((l) => {
            const p = picked[keyOf(l)];
            return {
              lot: l.lot,
              bin: l.bin,
              quantity: String(p.quantity).trim(),
              actQty: String(p.actQty).trim(),
              reason: p.reason.trim(),
            };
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
      body: (r) =>
        r.locked ? (
          <i className="ti ti-lock text-muted" title="Stock moved after the destruction date" />
        ) : (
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
    { field: "bin", header: "Bin No", style: { width: "60px" } },
    num("Lot Qty", (r) => qty3(r.balance), "80px"),
    num("Rate", (r) => amt2(r.rate), "65px"),
    num("MRP", (r) => amt2(r.mrp), "65px"),
    { header: "Mfg Date", body: (r) => formatDashDate(r.mfgDate), style: { width: "90px" } },
    { header: "Exp Date", body: (r) => formatDashDate(r.expDate), style: { width: "90px" } },
    {
      header: "Quantity",
      alignHeader: "right",
      style: { width: "100px" },
      body: (r) => input(r, "quantity", { className: " text-end", inputMode: "decimal" }),
    },
    {
      header: "Actual Qty",
      alignHeader: "right",
      style: { width: "100px" },
      body: (r) => input(r, "actQty", { className: " text-end", inputMode: "decimal" }),
    },
    {
      header: "Reason",
      style: { minWidth: "130px" },
      body: (r) => (
        <div>
          {input(r, "reason", { maxLength: reasonMax })}
          {r.err && <div className="invalid-feedback d-block">{r.err}</div>}
        </div>
      ),
    },
  ];

  const itemLabel = fixedLabel || fixedItem || (items || []).find((o) => o.value === item)?.label || item;

  return (
    <EppModal
      title="Stock Destruction Details"
      subtitle={`Destruction ${adj.tranId} - ${formatDashDate(adj.tranDate)}`}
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
                Unit <b>{stock.unit || "-"}</b> · To destroy <b>{qty3(total)}</b> · Value <b>{amt2(value)}</b>
              </div>
            )}
          </div>
          {errors._ && <div className="text-danger small mb-2">{errors._}</div>}
          {!item ? (
            <div className="text-muted small">Select the item to see its lots with stock on the destruction date.</div>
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
              className="epp-dst-lots"
              tableStyle={{ minWidth: "900px" }}
              emptyMessage="No stock of this item on the destruction date."
            />
          )}
          {rows.some((r) => r.locked) && (
            <div className="form-text">
              <i className="ti ti-lock" /> Lots with stock movements after the destruction date can't be picked.
            </div>
          )}
          {fixedItem && (
            <div className="form-text">Untick every lot and save to take the item out of the destruction.</div>
          )}
        </>
      )}
    </EppModal>
  );
};

export default DstLotsModal;
