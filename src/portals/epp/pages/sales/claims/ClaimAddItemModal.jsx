import { useEffect, useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { claimAction, getClaimOptions } from "../../../services/eppClaimService";
import { money } from "./claimUtils";

const EMPTY = { item: "", lot: "", invoice: "", mfg: "", qty: "", mrp: "" };

/*
 * Store: Add Item (as the old page): an item despatched, its lot, the customer's invoice with it (or unknown), mfg month,
 * quantity and MRP. It is added at the login site, Not Salable, worth MRP x quantity; its site, rate and tax are then
 * set with Edit. onSaved(res) gets the claim reloaded.
 */
const ClaimAddItemModal = ({ claim, task, onClose, onSaved }) => {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [items, setItems] = useState(null);
  const [lots, setLots] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [lotBusy, setLotBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    getClaimOptions("addItems", { task: task.id })
      .then((res) => setItems(ok(res, "Unable to load the items.")))
      .catch((error) => {
        if (error?.cancelled) return;
        handleError(error, { context: "Claims", fallback: "Unable to load the items." });
        setItems([]);
      });
  }, [task.id]);

  // An item's lots / invoices (and a lot's mfg month).
  const loadLots = async (item, lot) => {
    const mine = ++seq.current;
    if (!item) {
      setLots([]);
      setInvoices([]);
      return;
    }
    setLotBusy(true);
    try {
      const o = ok(await getClaimOptions("addLots", { task: task.id, item, lot }), "Unable to load the lots.");
      if (mine !== seq.current) return;
      if (!lot) setLots(o.lots);
      setInvoices(o.invoices);
      setForm((p) => ({
        ...p,
        mfg: lot && o.mfg ? o.mfg : p.mfg,
        invoice: o.invoices.some((i) => i.value === p.invoice) ? p.invoice : "",
      }));
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Claims", fallback: "Unable to load the lots." });
    } finally {
      if (mine === seq.current) setLotBusy(false);
    }
  };

  const setField = (name, raw) => {
    const value = name === "qty" || name === "mrp" ? String(raw).replace(/[^\d.]/g, "") : raw;
    setErrors((p) => ({ ...p, [name]: "" }));
    if (name === "item") {
      setForm({ ...EMPTY, item: value });
      loadLots(value, "");
      return;
    }
    setForm((p) => ({ ...p, [name]: value }));
    if (name === "lot") loadLots(form.item, value);
  };

  const save = async () => {
    const next = {};
    if (!form.item) next.item = "Please select the item.";
    if (!(Number(form.qty) > 0)) next.qty = "Please enter the quantity (more than 0).";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await claimAction("addItem", task.id, form);
      notifySuccess(res.message);
      onSaved(ok(res, "Unable to add the item."));
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Claims", fallback: "Unable to add the item." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <EppModal
      title="Add Item"
      subtitle={`Claim ${claim.claimNo}`}
      size="lg"
      busy={saving}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} disabled={items === null}>
            Add Item
          </SaveButton>
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <VendorGrid
        fields={[
          ["item", "Product", "select", items || [], true, "col-md-12", { loading: items === null }],
          ["lot", "Batch No", "select", lots, false, "col-md-4", { disabled: !form.item, loading: lotBusy }],
          [
            "invoice",
            "Invoice",
            "select",
            [{ value: "", label: "Unknown invoice" }, ...invoices],
            false,
            "col-md-4",
            { disabled: !form.item },
          ],
          ["mfg", "Mfg Month", "month", null, false, "col-md-4"],
          ["qty", "Quantity", "number", null, true, "col-md-4"],
          ["mrp", "MRP", "number", null, false, "col-md-4"],
        ]}
        values={form}
        setField={setField}
        errors={errors}
        disabled={saving || items === null}
        idPrefix="epp-clm-add"
      />
      <div className="epp-clm-calc">
        <span>
          Total Value <b>{money(Number(form.qty || 0) * Number(form.mrp || 0))}</b>
        </span>
        <span className="text-muted">
          Added at site {task.site || "of your login"}; set its site, rate and tax with Edit.
        </span>
      </div>
    </EppModal>
  );
};

export default ClaimAddItemModal;
