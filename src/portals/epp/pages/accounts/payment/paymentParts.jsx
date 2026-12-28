import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { requireFields, useCoaForm } from "../chart/coaUtils";

/* The Change Cheque No popup, shared by the Payment Voucher and Direct Payment pages. */

/** Change Cheque No of an authorized cheque / electronic payment: a new reference no and remark (old saveRefNo). */
export const RefModal = ({ title, payment, onSave, onSaved, onClose }) => {
  const [f, bindForm] = useCoaForm(
    { refNo: "", remarks: "" },
    (v) => requireFields(v, { refNo: "Please enter the new reference no." }),
    title,
  );
  return (
    <EppModal
      title="Change Cheque No"
      subtitle={`${title} ${payment.id}`}
      busy={f.saving}
      onClose={onClose}
      onSubmit={() => f.save((values) => onSave(payment.id, values), onSaved)}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <div className="epp-mv-facts mb-3">
          <div>
            <span className="text-muted">Old Reference No</span>
            <strong>{payment.refNo || "-"}</strong>
          </div>
          <div>
            <span className="text-muted">Old Remark</span>
            <strong>{payment.remarks || "-"}</strong>
          </div>
        </div>
        <VendorGrid
          idPrefix="epp-pref"
          fields={[
            ["refNo", "New Reference No", "text", null, true, "col-md-5"],
            ["remarks", "New Remark", "text", null, false, "col-md-7"],
          ]}
          values={f.values}
          setField={f.setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ refNo: 20, remarks: 60 }}
        />
      </div>
    </EppModal>
  );
};
