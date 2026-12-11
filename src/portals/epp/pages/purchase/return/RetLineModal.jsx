import { useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getPoRetOptions, savePoReturnLine } from "../../../services/eppPoReturnService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError, qtyText } from "../po/poUtils";

/*
 * Add a lot to return (old Add Item popup): item and lot of the GRN, return quantity; shows the lot's received and
 * already returned quantity and the item's stock at the approved location.
 */
const RetLineModal = ({ ret, lots, onClose, onSaved }) => {
  const [values, setValues] = useState({ itemCode: "", lotNo: "", quantity: "" });
  const [stock, setStock] = useState({ item: "", value: null, loading: false });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const itemOptions = [
    ...new Map(lots.map((l) => [l.itemCode, { value: l.itemCode, label: `${l.itemCode} - ${l.descr}` }])).values(),
  ];
  const lotOptions = lots
    .filter((l) => l.itemCode === values.itemCode)
    .map((l) => ({ value: l.lotNo, label: l.lotNo }));
  const lot = lots.find((l) => l.itemCode === values.itemCode && l.lotNo === values.lotNo) || null;
  const left = lot ? Math.round((Number(lot.rcvQty) - Number(lot.retQty)) * 1000) / 1000 : null;

  const setField = (name, value) => {
    setErrors((p) => ({ ...p, [name]: "" }));
    if (name === "itemCode") {
      const ofItem = lots.filter((l) => l.itemCode === value);
      setValues({ itemCode: value || "", lotNo: ofItem.length === 1 ? ofItem[0].lotNo : "", quantity: "" });
      if (value) {
        setStock({ item: value, value: null, loading: true });
        getPoRetOptions("stock", { item: value })
          .then((res) => {
            const s = ok(res, "Unable to read the stock.");
            setStock((p) =>
              p.item === value ? { item: value, value: s.stock === "" ? null : s.stock, loading: false } : p,
            );
          })
          .catch(() => setStock((p) => (p.item === value ? { ...p, loading: false } : p)));
      } else setStock({ item: "", value: null, loading: false });
      return;
    }
    setValues((p) => ({ ...p, [name]: value }));
  };

  const save = async () => {
    const next = {};
    if (!values.itemCode) next.itemCode = "Please select the item.";
    if (!values.lotNo) next.lotNo = "Please select the lot.";
    const qe = qtyError(values.quantity);
    if (qe) next.quantity = qe;
    else if (left !== null && Number(values.quantity) > left)
      next.quantity = `At most ${qtyText(left)} can be returned.`;
    else if (stock.value !== null && Number(values.quantity) > Number(stock.value))
      next.quantity = `The stock at the approved location is only ${qtyText(stock.value)}.`;
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await savePoReturnLine({ tranId: ret.tranId, ...values, quantity: String(values.quantity).trim() });
      const saved = ok(res, "Unable to add the item.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Purchase Return", fallback: "Unable to add the item." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title="Add Item"
      subtitle={`Return ${ret.tranId} - GRN ${ret.grnNo}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy}>
            Save
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <VendorGrid
        fields={[
          ["itemCode", "Item Description", "select", itemOptions, true, "col-md-8"],
          ["lotNo", "Lot No", "select", lotOptions, true, "col-md-4"],
          ["quantity", `Return Quantity${lot?.unit ? ` (${lot.unit})` : ""}`, "number", null, true, "col-md-4"],
        ]}
        values={values}
        setField={setField}
        errors={errors}
        disabled={busy}
        idPrefix="epp-ret-line"
      />
      {!lots.length && <div className="form-text text-danger">Every lot of this receipt is already on the return.</div>}
      <div className="epp-po-calc">
        <span>
          Receipt Qty <b>{lot ? qtyText(lot.rcvQty) : "-"}</b>
        </span>
        <span>
          Already Returned <b>{lot ? qtyText(lot.retQty) || 0 : "-"}</b>
        </span>
        <span>
          Can Return <b>{left !== null ? qtyText(Math.max(0, left)) : "-"}</b>
        </span>
        <span>
          Current Stock{" "}
          <b>{stock.loading ? "..." : values.itemCode ? (stock.value !== null ? qtyText(stock.value) : "n/a") : "-"}</b>
        </span>
      </div>
    </EppModal>
  );
};

export default RetLineModal;
