import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { getSretOptions, sretAction } from "../../../services/eppSaleReturnService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { num, sdQtyError } from "../soDespatch/sdUtils";

// The scheme discount as the server works it out: ((qty x rate) / (charged + free)) x free.
const disc = (q, rate, factor, perF) => (factor > 0 ? Math.round(((q * rate) / factor) * perF * 100) / 100 : 0);

/* Partial return: the invoice's lots of one item, with the quantity returned and the bin each goes back to. */
const SrItemModal = ({ returnId, item, itemLabel, bins, onClose, onSaved }) => {
  const [lots, setLots] = useState(null);
  const [form, setForm] = useState({}); // detId -> { qty, binNo }
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    getSretOptions("lots", { id: returnId, item })
      .then((r) => {
        if (!live) return;
        const d = ok(r, "Unable to load the lots.");
        setLots(d);
        setForm(Object.fromEntries(d.map((l) => [l.detId, { qty: l.qty, binNo: l.binNo }])));
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Sale Return", fallback: "Unable to load the lots." });
        onClose();
      });
    return () => {
      live = false;
    };
    // onClose is the parent's inline handler; loading again on every render isn't wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnId, item]);

  const set = (detId, key, value) => {
    setForm((f) => ({ ...f, [detId]: { ...f[detId], [key]: value } }));
    setErrors((e) => ({ ...e, [detId]: undefined }));
  };

  const rowError = (l) => {
    const v = form[l.detId] || {};
    if (sdQtyError(v.qty)) return sdQtyError(v.qty);
    if (num(v.qty) > num(l.balance) + 0.0005) return `At most ${l.balance}.`;
    if (num(v.qty) > 0 && !v.binNo) return "Select the bin.";
    return errors[l.detId] || "";
  };

  const save = async () => {
    if ((lots || []).some(rowError)) return;
    setSaving(true);
    try {
      const payload = lots.map((l) => ({
        detId: l.detId,
        qty: form[l.detId]?.qty || "",
        binNo: form[l.detId]?.binNo || "",
      }));
      const r = await sretAction("saveItem", returnId, { item, lots: payload });
      const d = ok(r, "Unable to save the item.");
      notifySuccess(r.message || "Saved.");
      onSaved(d);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: "Sale Return", fallback: "Unable to save the item." });
    } finally {
      setSaving(false);
    }
  };

  const totals = (lots || []).reduce(
    (t, l) => {
      const q = num(form[l.detId]?.qty);
      const rate = num(String(l.rate).replace(/,/g, ""));
      return { qty: t.qty + q, amount: t.amount + q * rate, scheme: t.scheme + disc(q, rate, l.factor, l.perF) };
    },
    { qty: 0, amount: 0, scheme: 0 },
  );

  return (
    <EppModal
      title={`Return of ${itemLabel || item}`}
      subtitle={returnId}
      size="xl"
      busy={saving}
      onClose={onClose}
      footer={
        lots && (
          <>
            <SaveButton onClick={save} isSubmitting={saving}>
              Save
            </SaveButton>
            <CancelButton onClick={onClose} disabled={saving} />
          </>
        )
      }
    >
      {!lots ? (
        <SDLPageLoader />
      ) : lots.length === 0 ? (
        <div className="text-muted py-3 text-center">This item has no lots on the invoice.</div>
      ) : (
        <>
          <table className="table table-sm align-middle mb-2 epp-sr-lot-table">
            <thead>
              <tr>
                <th>Lot No</th>
                <th style={{ width: "170px" }}>Bin No</th>
                <th className="text-end">Rate</th>
                <th className="text-end">Despatched</th>
                <th className="text-end">Can Return</th>
                <th className="text-end" style={{ width: "130px" }}>
                  Return Qty
                </th>
                <th className="text-end">Total</th>
                <th className="text-end">Scheme Disc.</th>
              </tr>
            </thead>
            <tbody>
              {lots.map((l) => {
                const v = form[l.detId] || {};
                const q = num(v.qty);
                const rate = num(String(l.rate).replace(/,/g, ""));
                const err = rowError(l);
                return (
                  <tr key={l.detId}>
                    <td>{l.lotNo}</td>
                    <td>
                      <select
                        className="form-select form-select-sm"
                        value={v.binNo || ""}
                        onChange={(e) => set(l.detId, "binNo", e.target.value)}
                        disabled={saving}
                        aria-label={`Bin of lot ${l.lotNo}`}
                      >
                        <option value="">Select</option>
                        {bins.map((b) => (
                          <option key={b.value} value={b.value}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="text-end">{money(l.rate)}</td>
                    <td className="text-end">{l.despQty}</td>
                    <td className="text-end">{l.balance}</td>
                    <td>
                      <input
                        type="text"
                        inputMode="decimal"
                        className={`form-control form-control-sm text-end${err ? " is-invalid" : ""}`}
                        value={v.qty ?? ""}
                        onChange={(e) => set(l.detId, "qty", e.target.value)}
                        disabled={saving}
                        aria-label={`Return quantity of lot ${l.lotNo}`}
                      />
                      {err && <div className="invalid-feedback d-block">{err}</div>}
                    </td>
                    <td className="text-end">{q ? money(q * rate) : ""}</td>
                    <td className="text-end">{q ? money(disc(q, rate, l.factor, l.perF)) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="epp-sr-modal-tot">
            <span>
              Return Qty <b>{Math.round(totals.qty * 1000) / 1000}</b>
            </span>
            <span>
              Total <b>{money(totals.amount)}</b>
            </span>
            <span>
              Scheme Discount <b>{money(totals.scheme)}</b>
            </span>
            <span className="text-muted">Tax is worked out when you save.</span>
          </div>
        </>
      )}
    </EppModal>
  );
};

export default SrItemModal;
