import { useEffect, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getIndentOptions, saveIndentLine } from "../../../services/eppIndentService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { EMPTY_LINE, qtyError } from "./indentUtils";

/*
 * Indent Details popup (old indent.php's): add a line to the indent, or change `line`. Item (the site's items of
 * the indent's series not in it yet), Priority, Quantity; Supplier, Packing, Required Date; Instruction, Remark.
 * onSaved(data) gets the reloaded indent { indent, lines }.
 */
const IndentLineModal = ({ indent, line, textMax = 120, onClose, onSaved }) => {
  const [options, setOptions] = useState(null); // { items, priorities, suppliers, packings, defaultPriority }
  const [values, setValues] = useState(() =>
    line ? { ...EMPTY_LINE, ...line } : { ...EMPTY_LINE, reqDate: indent.indDate || "" },
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getIndentOptions(indent.indNo, line?.itemCode || "")
      .then((res) => {
        const opts = ok(res, "Unable to load the items.");
        if (!active) return;
        setOptions(opts);
        // A new line starts on the default priority (as the old popup).
        if (!line) setValues((v) => ({ ...v, priority: v.priority || opts.defaultPriority || "" }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Indent", fallback: "Unable to load the items." });
        onClose();
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indent.indNo, line?.itemCode]);

  const setField = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: "" }));
  };

  const save = async () => {
    if (saving) return;
    const next = {};
    if (!values.itemCode) next.itemCode = "Please select the item.";
    if (!values.priority) next.priority = "Please select the priority.";
    const qe = qtyError(values.quantity);
    if (qe) next.quantity = qe;
    if (!values.reqDate) next.reqDate = "Please enter the required date.";
    else if (indent.indDate && values.reqDate < indent.indDate)
      next.reqDate = "The required date can't be before the indent date.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveIndentLine({
        ind: indent.indNo,
        ...values,
        quantity: String(values.quantity).trim(),
        instruction: values.instruction.trim(),
        remarks: values.remarks.trim(),
      });
      const saved = ok(res, "Unable to save the item.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Indent", fallback: "Unable to save the item." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <EppModal
      title="Indent Details"
      subtitle={`Indent ${indent.indNo} - ${indent.itemSerName || indent.itemSer}`}
      size="lg"
      busy={saving}
      onClose={onClose}
      onSubmit={save}
      footer={
        options && (
          <>
            <SaveButton onClick={save} isSubmitting={saving}>
              {line ? "Update" : "Save"}
            </SaveButton>
            <CancelButton onClick={onClose} disabled={saving} />
          </>
        )
      }
    >
      {options === null ? (
        <SDLPageLoader />
      ) : (
        <VendorGrid
          fields={[
            ["itemCode", `Item Description (${options.items.length})`, "select", options.items, true, "col-md-4"],
            ["priority", "Priority", "select", options.priorities, true, "col-md-4"],
            ["quantity", "Quantity", "number", null, true, "col-md-4"],
            ["suppCode", "Supplier", "select", options.suppliers, false, "col-md-4"],
            ["packCode", "Packing", "select", options.packings, false, "col-md-4"],
            ["reqDate", "Required Date", "date", null, true, "col-md-4"],
            ["instruction", "Instruction", "text", null, false, "col-md-6"],
            ["remarks", "Remark", "text", null, false, "col-md-6"],
          ]}
          values={values}
          setField={setField}
          errors={errors}
          disabled={saving}
          sizes={{ instruction: textMax, remarks: textMax }}
          idPrefix="epp-ind-line"
        />
      )}
    </EppModal>
  );
};

export default IndentLineModal;
