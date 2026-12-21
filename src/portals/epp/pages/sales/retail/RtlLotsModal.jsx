import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppModal from "../../../components/common/EppModal";
import { getRetailLots, retailAction } from "../../../services/eppRetailService";
import { ok } from "../../outward/outwardUtils";

const num = (v) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? 0 : Number(v));
const qtyText = (n) => String(Math.round(n * 1000) / 1000);

/* The lots of one retail line (old sales_order_retail_lot.php): bin CAYURVED's lots, less what other open lines picked. */
const RtlLotsModal = ({ lineId, canEdit, onClose, onSaved }) => {
  const [res, setRes] = useState(null);
  const [qty, setQty] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    getRetailLots(lineId)
      .then((r) => {
        if (!live) return;
        const d = ok(r, "Unable to load the lots.");
        setRes(d);
        setQty(Object.fromEntries((d.lots || []).map((l) => [l.lotNo, l.qty])));
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Retail Lots", fallback: "Unable to load the lots." });
        onClose();
      });
    return () => {
      live = false;
    };
    // onClose is the parent's inline handler; loading again on every render isn't wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineId]);

  const line = res?.line;
  const editable = canEdit && !!line?.canPick;
  const total = Object.values(qty).reduce((s, v) => s + num(v), 0);
  const need = num(line?.qty);
  const tallies = Math.abs(total - need) < 0.0005;

  const save = async () => {
    setSaving(true);
    try {
      const lots = Object.entries(qty)
        .filter(([, v]) => num(v) > 0)
        .map(([lotNo, v]) => ({ lotNo, qty: v }));
      const r = await retailAction("saveLots", { id: lineId, lots });
      ok(r, "Unable to save the lots.");
      notifySuccess(r.message || "Lots saved.");
      onSaved(lineId, r.data?.lots || []);
    } catch (error) {
      handleError(error, { context: "Retail Lots", fallback: "Unable to save the lots." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <EppModal
      title={line ? `Lots of ${line.descr || line.itemCode}` : "Lots"}
      subtitle={line ? `${line.tranNo} - ${line.custName}` : ""}
      size="lg"
      busy={saving}
      onClose={onClose}
      footer={
        res && (
          <>
            {editable && (
              <SaveButton onClick={save} isSubmitting={saving} disabled={!tallies}>
                Save
              </SaveButton>
            )}
            <CancelButton onClick={onClose} disabled={saving} />
          </>
        )
      }
    >
      {!res ? (
        <SDLPageLoader />
      ) : (
        <>
          <div className="epp-rtl-lot-head">
            <span>
              Item <b>{line.itemCode}</b>
            </span>
            <span>
              Order Quantity <b>{line.qty}</b>
            </span>
            <span className={tallies ? "text-success" : "text-danger"}>
              Lots <b>{qtyText(total)}</b>
            </span>
          </div>
          {!line.canPick && (
            <div className="alert alert-info py-2">This line has a sale order; its lots can't change.</div>
          )}
          {(res.lots || []).length === 0 ? (
            <div className="text-muted py-3 text-center">No stock of this item in bin CAYURVED.</div>
          ) : (
            <table className="table table-sm align-middle mb-0 epp-rtl-lot-table">
              <thead>
                <tr>
                  <th>Lot No</th>
                  <th className="text-center">Mfg Date</th>
                  <th className="text-center">Exp Date</th>
                  <th className="text-end">Rate</th>
                  <th className="text-end">Balance</th>
                  <th className="text-end" style={{ width: "130px" }}>
                    Quantity
                  </th>
                </tr>
              </thead>
              <tbody>
                {res.lots.map((l) => {
                  const over = num(qty[l.lotNo]) > num(l.balance) + 0.0005;
                  return (
                    <tr key={l.lotNo}>
                      <td>{l.lotNo}</td>
                      <td className="text-center">{formatDashDate(l.mfgDate)}</td>
                      <td className="text-center">{formatDashDate(l.expDate)}</td>
                      <td className="text-end">{l.rate}</td>
                      <td className="text-end">{l.balance}</td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className={`form-control form-control-sm text-end${over ? " is-invalid" : ""}`}
                          value={qty[l.lotNo] ?? ""}
                          disabled={!editable || saving}
                          onChange={(e) => setQty((q) => ({ ...q, [l.lotNo]: e.target.value }))}
                          aria-label={`Quantity of lot ${l.lotNo}`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {editable && !tallies && (
            <div className="form-text text-danger mt-2">The lots must add up to the order quantity {line.qty}.</div>
          )}
        </>
      )}
    </EppModal>
  );
};

export default RtlLotsModal;
