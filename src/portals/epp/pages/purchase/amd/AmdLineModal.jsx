import { useEffect, useMemo, useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { savePoAmdLine } from "../../../services/eppPoAmendmentService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money, qtyError, qtyText, rateError } from "../po/poUtils";

/*
 * Add / change one amendment line (old purchase_amd_details.php): an item of the order, its new quantity,
 * rate and tax environment; amount, tax and net are worked out as they change. The quantity can't go below
 * what was already received.
 */
const AmdLineModal = ({ amendment, line, lines, orderLines, taxEnvs, onClose, onSaved }) => {
  const editing = Boolean(line);
  const [values, setValues] = useState({
    itemCode: line?.itemCode || "",
    quantity: line?.quantity || "",
    rate: line?.rate || "",
    taxEnv: line?.taxEnv || "",
  });
  const [calc, setCalc] = useState({
    amount: line?.amount || "",
    tax: line?.taxAmt || "",
    total: line?.total || "",
    error: "",
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const taken = new Set(lines.filter((l) => l.id !== line?.id).map((l) => l.itemCode));
  const itemOptions = orderLines
    .filter((o) => !taken.has(o.itemCode))
    .map((o) => ({ value: o.itemCode, label: `${o.itemCode} - ${o.descr}` }));
  const pod = orderLines.find((o) => o.itemCode === values.itemCode) || null;

  const envOptions = useMemo(() => {
    const list = [...taxEnvs];
    [pod?.taxEnv, line?.taxEnv].forEach((env) => {
      if (env && !list.some((o) => o.value === env)) list.push({ value: env, label: env });
    });
    return list;
  }, [taxEnvs, pod?.taxEnv, line?.taxEnv]);

  const workOut = (v) => {
    clearTimeout(timer.current);
    if (!v.itemCode || qtyError(v.quantity) || rateError(v.rate)) {
      setCalc({ amount: "", tax: "", total: "", error: "" });
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const t = ok(
          await savePoAmdLine({
            amd: amendment.amdNo,
            itemCode: v.itemCode,
            quantity: v.quantity,
            rate: v.rate,
            taxEnv: v.taxEnv,
            preview: true,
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
    let next = { ...values, [name]: value };
    if (name === "itemCode") {
      // A new item starts from what is on the order.
      const o = orderLines.find((x) => x.itemCode === value);
      next = { itemCode: value || "", quantity: o?.quantity || "", rate: o?.rate || "", taxEnv: o?.taxEnv || "" };
      setErrors({});
    } else setErrors((p) => ({ ...p, [name]: "" }));
    setValues(next);
    workOut(next);
  };

  const save = async () => {
    const next = {};
    if (!values.itemCode) next.itemCode = "Please select the item.";
    const qe = qtyError(values.quantity);
    if (qe) next.quantity = qe;
    else if (pod && Number(values.quantity) < Number(pod.dlvQty || 0))
      next.quantity = `The quantity can't be below the ${qtyText(pod.dlvQty)} already received.`;
    const re = rateError(values.rate);
    if (re) next.rate = re;
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await savePoAmdLine({ amd: amendment.amdNo, ...(editing ? { id: line.id } : {}), ...values });
      const saved = ok(res, "Unable to save the item.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "PO Amendment", fallback: "Unable to save the item." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title={editing ? "Edit Item" : "Add Item"}
      subtitle={`${amendment.amdNo} - PO ${amendment.poNo}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy}>
            {editing ? "Update" : "Save"}
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <VendorGrid
        fields={[
          ["itemCode", "Item Description", "select", itemOptions, true, "col-12", { disabled: editing }],
          ["quantity", `Quantity${pod?.unit ? ` (${pod.unit})` : ""}`, "number", null, true, "col-md-4"],
          ["rate", "Rate", "number", null, true, "col-md-4"],
          ["taxEnv", "Tax Environment", "select", envOptions, false, "col-md-4"],
        ]}
        values={values}
        setField={setField}
        errors={errors}
        disabled={busy}
        idPrefix="epp-pam-line"
      />
      {pod && (
        <div className="form-text">
          On the order: quantity <b>{qtyText(pod.quantity)}</b>, rate <b>{pod.rate}</b>, tax environment{" "}
          <b>{pod.taxEnv || "-"}</b>, received <b>{qtyText(pod.dlvQty) || "0"}</b>.
        </div>
      )}
      {!editing && !itemOptions.length && (
        <div className="form-text text-danger">Every item of this order is already in the amendment.</div>
      )}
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

export default AmdLineModal;
