import { useEffect, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import EppModal from "../../../components/common/EppModal";
import { getSoOptions } from "../../../services/eppSalesOrderService";
import { ok } from "../../outward/outwardUtils";

/* Add Address (old so_address.php): pick one of the deliver-to customer's addresses for the delivery address. */
const SoAddressModal = ({ cust, custLabel, onClose, onPick }) => {
  const [list, setList] = useState(null);
  const [picked, setPicked] = useState("");

  useEffect(() => {
    getSoOptions("addresses", { cust })
      .then((res) => setList(ok(res, "Unable to load the addresses.")))
      .catch((error) => {
        handleError(error, { context: "Sales Order", fallback: "Unable to load the addresses." });
        setList([]);
      });
  }, [cust]);

  const choose = () => {
    const a = (list || []).find((x) => x.id === picked);
    if (a) onPick(a.fields);
  };

  return (
    <EppModal
      title="Delivery Address"
      subtitle={custLabel}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={choose} disabled={!picked}>
            Add
          </SaveButton>
          <CancelButton onClick={onClose} />
        </>
      }
    >
      {list === null ? (
        <SDLPageLoader />
      ) : !list.length ? (
        <div className="text-muted">This customer has no addresses.</div>
      ) : (
        <div className="row g-3">
          {list.map((a, i) => (
            <div className="col-md-6" key={a.id}>
              <label className={`epp-so-addr${picked === a.id ? " is-picked" : ""}`}>
                <input
                  type="radio"
                  name="epp-so-addr"
                  className="form-check-input me-2"
                  checked={picked === a.id}
                  onChange={() => setPicked(a.id)}
                />
                <b>Address {i + 1}</b>
                {a.bill && <span className="badge bg-light text-dark ms-2">Billing</span>}
                <div>{a.text}</div>
                {a.extra && <div className="text-muted small">{a.extra}</div>}
              </label>
            </div>
          ))}
        </div>
      )}
    </EppModal>
  );
};

export default SoAddressModal;
