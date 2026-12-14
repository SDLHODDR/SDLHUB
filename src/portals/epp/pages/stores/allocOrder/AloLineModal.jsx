import { useEffect, useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import {
  getAllocOrderEmpAddr,
  getAllocOrderLineOptions,
  saveAllocOrderLine,
} from "../../../services/eppAllocOrderService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qty2Error } from "./allocOrderUtils";

const EMPTY = { empCode: "", itemCode: "", quantity: "", remarks: "", lrNo: "", lrDate: "", address: "" };
const CONTEXT = "Allocation Order";

/*
 * Add Item (old item_issue_details.php flag=item): the employee, item (the site's, of the order's series), quantity,
 * remark, LR no / date and the employee's delivery address on this order (filled with the one already saved for the
 * employee). onSaved(data) gets { order, lines, issues, sfm }; the popup stays open for the next line.
 */
const AloLineModal = ({ order, sizes = {}, onClose, onSaved }) => {
  const [opts, setOpts] = useState(null); // { employees, items }
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const addrSeq = useRef(0);

  useEffect(() => {
    let live = true;
    getAllocOrderLineOptions(order.id)
      .then((res) => live && setOpts(ok(res, "Unable to load the choices.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: CONTEXT, fallback: "Unable to load the choices." });
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id]);

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
    // The employee's address already on the order.
    if (name === "empCode") {
      const mine = ++addrSeq.current;
      if (!value) return;
      getAllocOrderEmpAddr(order.id, value)
        .then((res) => {
          if (mine !== addrSeq.current) return;
          const address = ok(res, "").address || "";
          setForm((p) => ({ ...p, address }));
        })
        .catch(() => {});
    }
  };

  const save = async () => {
    if (busy) return;
    const next = {};
    if (!form.empCode) next.empCode = "Please select the employee.";
    if (!form.itemCode) next.itemCode = "Please select the item.";
    const qe = qty2Error(form.quantity);
    if (qe) next.quantity = qe;
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await saveAllocOrderLine({ id: order.id, ...form, quantity: String(form.quantity).trim() });
      const saved = ok(res, "Unable to add the line.");
      notifySuccess(res.message);
      onSaved(saved);
      // Ready for the next line of the same employee.
      setForm((p) => ({ ...EMPTY, empCode: p.empCode, lrNo: p.lrNo, lrDate: p.lrDate, address: p.address }));
      setErrors({});
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: CONTEXT, fallback: "Unable to add the line." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title="Add Item"
      subtitle={`Allocation Order ${order.id} - ${order.itemSer}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={busy} disabled={!opts}>
            Add
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy}>
            Close
          </CancelButton>
        </>
      }
    >
      {!opts ? (
        <SDLPageLoader />
      ) : (
        <>
          <VendorGrid
            fields={[
              ["empCode", "Employee", "select", opts.employees, true, "col-md-6"],
              ["itemCode", "Item Description", "select", opts.items, true, "col-md-6"],
              ["quantity", "Quantity", "number", null, true, "col-md-3"],
              ["remarks", "Remark", "text", null, false, "col-md-9"],
              ["lrNo", "LR No", "text", null, false, "col-md-6"],
              ["lrDate", "LR Date", "date", null, false, "col-md-6"],
              ["address", "Address", "textarea", null, false, "col-12"],
            ]}
            values={form}
            setField={setField}
            errors={errors}
            disabled={busy}
            sizes={{ remarks: sizes.lineRemarks, lrNo: sizes.lrNo, address: sizes.address, quantity: 14 }}
            idPrefix="epp-alo-line"
          />
          <div className="form-text">
            The address is the employee&apos;s on this order (for the letter and label); left blank, HRMS&apos;s address
            is printed.
          </div>
        </>
      )}
    </EppModal>
  );
};

export default AloLineModal;
