import { useEffect, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { allocOrderIssue, getAllocOrderStock } from "../../../services/eppAllocOrderService";
import EppModal from "../../../components/common/EppModal";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qty3 } from "../adjIssue/adjIssueUtils";
import { qty2, qty2Error } from "./allocOrderUtils";

const CONTEXT = "Allocation Order";
const keyOf = (l) => `${l.lot}|${l.bin}`;

/*
 * Allocate Lots (old item_issue_details.php flag=itemalloc): pick an item of the order and one of its lots / bins with
 * stock today (Net = the bin's stock less what is allocated on orders but not yet issued), then give the item's order
 * lines quantities from it (up to what's left on each line). Saved allocations are issued with Confirm Issue.
 * onSaved(data) gets the order's { order, lines, issues, sfm, task }.
 */
const AloAllocModal = ({ order, taskId, items, onClose, onSaved }) => {
  const [item, setItem] = useState(items.length === 1 ? items[0].value : "");
  const [stock, setStock] = useState(null); // { unit, lots, lines } | null
  const [lotKey, setLotKey] = useState("");
  const [qtys, setQtys] = useState({}); // lineId -> quantity
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!item) return undefined;
    let live = true;
    getAllocOrderStock(order.id, taskId, item)
      .then((res) => {
        if (!live) return;
        const s = ok(res, "Unable to load the item's stock.");
        setStock(s);
        setLotKey(s.lots.length === 1 ? keyOf(s.lots[0]) : "");
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: CONTEXT, fallback: "Unable to load the item's stock." });
        setStock({ unit: "", lots: [], lines: [] });
      });
    return () => {
      live = false;
    };
  }, [order.id, taskId, item]);

  const chooseItem = (next) => {
    setItem(next || "");
    setStock(null);
    setLotKey("");
    setQtys({});
    setErrors({});
  };

  const lot = (stock?.lots || []).find((l) => keyOf(l) === lotKey) || null;
  const open = (stock?.lines || []).filter((l) => Number(l.remaining) > 0);
  const total = open.reduce((s, l) => s + (Number(qtys[l.id]) || 0), 0);

  // Fills the lines in order with what's left on each, up to the lot's free stock.
  const fill = () => {
    if (!lot) return;
    let left = Number(lot.net) || 0;
    const next = {};
    open.forEach((l) => {
      const q = Math.min(Number(l.remaining) || 0, left);
      if (q > 0) {
        next[l.id] = qty2(Math.floor(q * 100) / 100);
        left -= Number(next[l.id]);
      }
    });
    setQtys(next);
    setErrors({});
  };

  const save = async () => {
    if (busy) return;
    const next = {};
    if (!item) next._ = "Please select the item.";
    else if (!lot) next._ = "Please select the lot / bin.";
    open.forEach((l) => {
      const v = String(qtys[l.id] ?? "").trim();
      if (!v) return;
      const e = qty2Error(v);
      if (e) next[l.id] = e;
      else if (Number(v) > Number(l.remaining)) next[l.id] = `Only ${qty2(l.remaining)} is left on this line.`;
    });
    if (!next._ && !Object.keys(next).length) {
      if (total <= 0) next._ = "Please enter the quantity for at least one line.";
      else if (total > Number(lot.net) + 0.0001) next._ = `Only ${qty3(lot.net)} of this lot / bin is free.`;
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await allocOrderIssue("allocate", order.id, taskId, {
        itemCode: item,
        lot: lot.lot,
        bin: lot.bin,
        lines: open
          .filter((l) => String(qtys[l.id] ?? "").trim())
          .map((l) => ({ lineId: l.id, quantity: String(qtys[l.id]).trim() })),
      });
      const saved = ok(res, "Unable to allocate.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: CONTEXT, fallback: "Unable to allocate." });
    } finally {
      setBusy(false);
    }
  };

  const lotOptions = (stock?.lots || []).map((l) => ({
    value: keyOf(l),
    label: `Lot ${l.lot} · Bin ${l.bin} · Free ${qty3(l.net)}${l.expDate ? ` · Exp ${formatDashDate(l.expDate)}` : ""}`,
  }));

  return (
    <EppModal
      title="Allocate Lots"
      subtitle={`Allocation Order ${order.id} - ${order.remarks}`}
      size="xl"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy} disabled={!stock || !lot}>
            Save
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <div className="row g-3 mb-3 align-items-end">
        <div className="col-md-6">
          <label className="form-label">
            Item Description <span className="text-danger">*</span>
          </label>
          <SDLReactSelect
            value={item}
            options={items}
            onChange={chooseItem}
            placeholder={`Select item (${items.length})`}
            isDisabled={busy}
            isClearable={false}
          />
        </div>
        <div className="col-md-6">
          <label className="form-label">
            Lot / Bin <span className="text-danger">*</span>
          </label>
          <SDLReactSelect
            value={lotKey}
            options={lotOptions}
            onChange={(v) => {
              setLotKey(v || "");
              setErrors({});
            }}
            placeholder={stock ? `Select lot (${lotOptions.length})` : "Select the item first"}
            isDisabled={busy || !stock}
            isClearable={false}
          />
        </div>
      </div>
      {lot && (
        <div className="epp-enq-info mb-2">
          <span>
            Lot Balance <b>{qty3(lot.balance)}</b>
          </span>
          <span>
            Allocated <b>{qty2(lot.allocated)}</b>
          </span>
          <span>
            Net <b>{qty3(lot.net)}</b>
          </span>
          <span>
            Unit <b>{stock.unit || "-"}</b>
          </span>
          <span>
            To allocate <b>{qty2(total)}</b>
          </span>
          <button type="button" className="btn btn-sm btn-outline-primary ms-auto" disabled={busy} onClick={fill}>
            Fill
          </button>
        </div>
      )}
      {errors._ && <div className="text-danger small mb-2">{errors._}</div>}
      {!item ? (
        <div className="text-muted small">Select the item to allocate its lots.</div>
      ) : !stock ? (
        <SDLPageLoader />
      ) : (
        <>
          {!stock.lots.length && <div className="text-danger small mb-2">No stock of this item today.</div>}
          <div className="table-responsive" style={{ maxHeight: 380 }}>
            <table className="table table-sm table-bordered align-middle mb-0">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>#</th>
                  <th>Employee</th>
                  <th>Remark</th>
                  <th className="text-end" style={{ width: 90 }}>
                    Ordered
                  </th>
                  <th className="text-end" style={{ width: 90 }}>
                    Issued
                  </th>
                  <th className="text-end" style={{ width: 90 }}>
                    Allocated
                  </th>
                  <th className="text-end" style={{ width: 90 }}>
                    Left
                  </th>
                  <th className="text-end" style={{ width: 140 }}>
                    Allocate Qty
                  </th>
                </tr>
              </thead>
              <tbody>
                {open.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-center text-muted">
                      Nothing is left to allocate for this item.
                    </td>
                  </tr>
                )}
                {open.map((l, i) => (
                  <tr key={l.id}>
                    <td>{i + 1}</td>
                    <td>
                      {l.empCode} - {l.empName}
                    </td>
                    <td>{l.remarks}</td>
                    <td className="text-end">{qty2(l.quantity)}</td>
                    <td className="text-end">{qty2(l.issued)}</td>
                    <td className="text-end">{qty2(l.pending)}</td>
                    <td className="text-end">{qty2(l.remaining)}</td>
                    <td>
                      <input
                        type="text"
                        inputMode="decimal"
                        maxLength={14}
                        className={`form-control form-control-sm text-end${errors[l.id] ? " is-invalid" : ""}`}
                        value={qtys[l.id] ?? ""}
                        disabled={busy || !lot}
                        onChange={(e) => {
                          const v = e.target.value;
                          setQtys((p) => ({ ...p, [l.id]: v }));
                          setErrors((p) => ({ ...p, [l.id]: "", _: "" }));
                        }}
                      />
                      {errors[l.id] && <div className="invalid-feedback d-block">{errors[l.id]}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </EppModal>
  );
};

export default AloAllocModal;
