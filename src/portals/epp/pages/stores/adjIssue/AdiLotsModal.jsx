import { useEffect, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getAdjIssueOptions, saveAdjIssueLots } from "../../../services/eppAdjIssueService";
import EppModal from "../../../components/common/EppModal";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import { amt2, qty3 } from "./adjIssueUtils";

const keyOf = (r) => `${r.lot}|${r.bin}`;

/*
 * Issue Item Details (old adj_issue_receipt_details.php?FLAG=I): pick the item (or `itemCode` to change one), then
 * tick its lots / bins with stock on the adjustment's date and enter the quantity to issue (up to the bin's stock).
 * Saving replaces the item's lines. onSaved(data) gets { adj, lines }.
 */
const AdiLotsModal = ({ adj, itemCode: fixedItem = "", itemLabel: fixedLabel = "", onClose, onSaved }) => {
  const [items, setItems] = useState(fixedItem ? [] : null); // [{ value, label }] | null while loading
  const [item, setItem] = useState(fixedItem);
  const [stock, setStock] = useState(null); // { unit, lots } | null
  const [picked, setPicked] = useState({}); // key -> quantity text
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  // The item list (when adding).
  useEffect(() => {
    if (fixedItem) return undefined;
    let live = true;
    getAdjIssueOptions(adj.tranId)
      .then((res) => live && setItems(ok(res, "Unable to load the items.").items))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Adjustment Issue", fallback: "Unable to load the items." });
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adj.tranId, fixedItem]);

  // The chosen item's lots / bins (with what the adjustment already has).
  useEffect(() => {
    if (!item) return undefined;
    let live = true;
    getAdjIssueOptions(adj.tranId, item)
      .then((res) => {
        if (!live) return;
        const s = ok(res, "Unable to load the item's stock.");
        setStock(s);
        setPicked(Object.fromEntries(s.lots.filter((l) => l.quantity).map((l) => [keyOf(l), qty3(l.quantity)])));
        setErrors({});
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Adjustment Issue", fallback: "Unable to load the item's stock." });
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
      if (on)
        n[k] = qty3(row.balance); // ticking issues the bin's whole stock; change it as needed
      else delete n[k];
      return n;
    });
    setErrors((e) => ({ ...e, [k]: "", _: "" }));
  };

  const setQty = (row, value) => {
    const k = keyOf(row);
    setPicked((p) => ({ ...p, [k]: value }));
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
      if (!(k in picked)) return;
      const e = qtyError(picked[k]);
      if (e) next[k] = e;
      else if (Number(picked[k]) > Number(l.balance)) next[k] = `Only ${qty3(l.balance)} in stock.`;
    });
    if (!fixedItem && !Object.keys(picked).length) next._ = "Please tick the lots to issue.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await saveAdjIssueLots({
        id: adj.tranId,
        itemCode: item,
        lots: stock.lots
          .filter((l) => keyOf(l) in picked)
          .map((l) => ({ lot: l.lot, bin: l.bin, quantity: String(picked[keyOf(l)]).trim() })),
      });
      const saved = ok(res, "Unable to save the item's lots.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Adjustment Issue", fallback: "Unable to save the item's lots." });
    } finally {
      setBusy(false);
    }
  };

  const lots = stock?.lots || [];
  const total = Object.values(picked).reduce((s, v) => s + (Number(v) || 0), 0);
  const rows = lots.map((l) => ({
    ...l,
    key: keyOf(l),
    on: keyOf(l) in picked,
    qty: picked[keyOf(l)] ?? "",
    err: errors[keyOf(l)] || "",
    busy,
  }));

  const columns = [
    {
      header: "",
      style: { width: "50px" },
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
    { field: "lot", header: "Lot No", style: { width: "130px" }, className: "fw-semibold" },
    { field: "bin", header: "Bin No", style: { width: "100px" } },
    {
      header: "Lot Qty",
      body: (r) => qty3(r.balance),
      style: { width: "110px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Rate",
      body: (r) => amt2(r.rate),
      style: { width: "110px" },
      className: "text-end",
      alignHeader: "right",
    },
    { header: "Mfg Date", body: (r) => formatDashDate(r.mfgDate), style: { width: "115px" } },
    { header: "Exp Date", body: (r) => formatDashDate(r.expDate), style: { width: "115px" } },
    {
      header: "Issue Qty",
      style: { width: "150px" },
      body: (r) => (
        <div>
          <input
            type="text"
            inputMode="decimal"
            className={`form-control text-end${r.err ? " is-invalid" : ""}`}
            value={r.qty}
            disabled={r.busy || !r.on}
            onChange={(e) => setQty(r, e.target.value)}
          />
          {r.err && <div className="invalid-feedback d-block">{r.err}</div>}
        </div>
      ),
    },
  ];

  const itemLabel = fixedLabel || fixedItem || (items || []).find((o) => o.value === item)?.label || item;

  return (
    <EppModal
      title="Issue Item Details"
      subtitle={`Adjustment Issue ${adj.tranId} - ${formatDashDate(adj.tranDate)}`}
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
            <div className="col-md-8">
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
              <div className="col-md-4 text-md-end small text-muted">
                Unit <b>{stock.unit || "-"}</b> · To issue <b>{qty3(total)}</b>
              </div>
            )}
          </div>
          {errors._ && <div className="text-danger small mb-2">{errors._}</div>}
          {!item ? (
            <div className="text-muted small">Select the item to see its lots with stock on the adjustment date.</div>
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
              emptyMessage="No stock of this item on the adjustment date."
            />
          )}
          {fixedItem && (
            <div className="form-text">Untick every lot and save to take the item out of the adjustment.</div>
          )}
        </>
      )}
    </EppModal>
  );
};

export default AdiLotsModal;
