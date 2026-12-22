import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { saveAccountUdf } from "../../../services/eppAccountsService";
import { requireFields, useCoaForm } from "./coaUtils";

/* An account's extra field (BCS_ACCOUNTS_UDF): add one (`udf` null) or change one. */
const CoaUdfModal = ({ acct, udf, nextSeq, options, onClose, onSaved }) => {
  const [f, bindForm] = useCoaForm(
    {
      UDF_SEQ: udf?.seq || String(nextSeq),
      UDF_LBL: udf?.label || "",
      UDF_TYPE: udf?.type || "",
      UDF_LNTH: udf?.length || "",
      UDF_REQ: udf?.required || "N",
    },
    (v) => ({
      ...requireFields(v, {
        UDF_SEQ: "Please enter the sequence.",
        UDF_LBL: "Please enter the label.",
        UDF_TYPE: "Please select the type.",
        UDF_LNTH: "Please enter the length.",
        UDF_REQ: "Please select whether it is mandatory.",
      }),
      ...(v.UDF_SEQ && !/^\d+$/.test(v.UDF_SEQ.trim()) ? { UDF_SEQ: "Sequence can have digits only." } : {}),
      ...(v.UDF_LNTH && !/^\d+$/.test(v.UDF_LNTH.trim()) ? { UDF_LNTH: "Length can have digits only." } : {}),
    }),
    "Save field",
  );
  const submit = () => f.save((v) => saveAccountUdf(acct, udf?.id || "", v), onSaved);

  return (
    <EppModal
      title={udf ? "Change Field" : "Add Field"}
      subtitle={`Account ${acct}`}
      busy={f.saving}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(udf)} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-coa-udf"
          fields={[
            ["UDF_SEQ", "Sequence", "number", null, true, "col-sm-4"],
            ["UDF_LBL", "Label", "formula", null, true, "col-sm-8"],
            ["UDF_TYPE", "Type", "select", options.udfTypes, true, "col-sm-4"],
            ["UDF_LNTH", "Length", "number", null, true, "col-sm-4"],
            ["UDF_REQ", "Mandatory", "select", options.yesNo, true, "col-sm-4"],
          ]}
          values={f.values}
          setField={f.setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ UDF_SEQ: 2, UDF_LBL: 30, UDF_LNTH: 5 }}
        />
      </div>
    </EppModal>
  );
};

export default CoaUdfModal;
