import { useEffect, useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { previewPoTax, savePoLines } from "../../../services/eppPurchaseOrderService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money, qtyError, rateError } from "./poUtils";

/*
 * Change one line (old purchase_order_details.php?fl=single): tax chapter / class / environment, quantity,
 * rate and expected date; the tax is worked out again as they change.
 */
const PoLineModal = ({ po, line, setup, onClose, onSaved }) => {
  const [values, setValues] = useState({
    taxChap: line.taxChap,
    taxClass: line.taxClass,
    taxEnv: line.taxEnv,
    quantity: line.quantity,
    rate: line.rate,
    reqDate: line.reqDate,
  });
  const [calc, setCalc] = useState({ amount: line.amount, tax: line.taxAmt, total: line.total, error: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const workOut = (v) => {
    clearTimeout(timer.current);
    if (qtyError(v.quantity) || rateError(v.rate)) {
      setCalc({ amount: "", tax: "", total: "", error: "" });
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const t = ok(
          await previewPoTax({
            po: po.poNo,
            itemCode: line.itemCode,
            taxChap: v.taxChap,
            taxClass: v.taxClass,
            taxEnv: v.taxEnv,
            quantity: v.quantity,
            rate: v.rate,
          }),
          "Unable to work out the tax.",
        );
        if (t) setCalc({ amount: t.amount, tax: t.tax, total: t.total, error: "" });
      } catch (error) {
        setCalc({ amount: "", tax: "", total: "", error: error?.data?.message || "Unable to work out the tax." });
      }
    }, 400);
  };

  const setField = (name, value) => {
    const next = { ...values, [name]: value };
    setValues(next);
    setErrors((p) => ({ ...p, [name]: "" }));
    if (name !== "reqDate") workOut(next);
  };

  const save = async () => {
    const next = {};
    const qe = qtyError(values.quantity);
    if (qe) next.quantity = qe;
    const re = rateError(values.rate);
    if (re) next.rate = re;
    if (values.reqDate && values.reqDate < po.ordDate)
      next.reqDate = "The expected date can't be before the order date.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await savePoLines({ po: po.poNo, lineId: line.id, ...values });
      const saved = ok(res, "Unable to save the item.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Purchase Order", fallback: "Unable to save the item." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title="Edit Item"
      subtitle={`${line.itemCode} - ${line.descr}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy}>
            Update
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <VendorGrid
        fields={[
          ["taxChap", "Tax Chapter", "select", setup.taxChaps, false, "col-md-4"],
          ["taxClass", "Tax Class", "select", setup.taxClasses, false, "col-md-4"],
          ["taxEnv", "Tax Environment", "select", setup.taxEnvs, false, "col-md-4"],
          ["quantity", `Quantity${line.unit ? ` (${line.unit})` : ""}`, "number", null, true, "col-md-4"],
          ["rate", "Rate", "number", null, true, "col-md-4"],
          ["reqDate", "Expected Date", "date", null, false, "col-md-4"],
        ]}
        values={values}
        setField={setField}
        errors={errors}
        disabled={busy}
        idPrefix="epp-po-line"
      />
      <div className="epp-po-calc">
        <span>
          Amount <b>{money(calc.amount) || "-"}</b>
        </span>
        <span>
          Tax Amount <b>{money(calc.tax) || "-"}</b>
        </span>
        <span>
          Net Amount <b>{money(calc.total) || "-"}</b>
        </span>
      </div>
      {calc.error && <div className="text-danger small mt-2">{calc.error}</div>}
    </EppModal>
  );
};

export default PoLineModal;
