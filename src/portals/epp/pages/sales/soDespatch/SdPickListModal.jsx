import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { handleError } from "../../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppModal from "../../../components/common/EppModal";
import { getDespOptions } from "../../../services/eppSoDespatchService";
import { ok } from "../../outward/outwardUtils";

const COLUMNS = [
  { header: "Item Description", body: (r) => `${r.descr} - ${r.itemCode}` },
  { field: "unit", header: "Unit", style: { width: "70px" }, className: "text-center" },
  { field: "lotNo", header: "Lot No", style: { width: "120px" } },
  { field: "binNo", header: "Bin No", style: { width: "100px" } },
  { field: "qty", header: "Quantity", style: { width: "100px" }, className: "text-end", alignHeader: "right" },
  { field: "rate", header: "Rate", style: { width: "100px" }, className: "text-end", alignHeader: "right" },
];

/* Show Pick List (old rep_disp_picklist): the despatch's lots to pick, with the clearing price list rate. */
const SdPickListModal = ({ despId, fromTask, onClose }) => {
  const [res, setRes] = useState(null);

  useEffect(() => {
    let live = true;
    getDespOptions("picklist", { id: despId, ...(fromTask ? { task: 1 } : {}) })
      .then((r) => live && setRes(ok(r, "Unable to load the pick list.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Pick List", fallback: "Unable to load the pick list." });
        onClose();
      });
    return () => {
      live = false;
    };
    // onClose is the parent's inline handler; loading again on every render isn't wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [despId, fromTask]);

  const h = res?.head;
  return (
    <EppModal title={`Pick List ${despId}`} subtitle={h ? formatDashDate(h.despDate) : ""} size="xl" onClose={onClose}>
      {!res ? (
        <SDLPageLoader />
      ) : (
        <>
          <div className="epp-sd-pick-head">
            <span>
              Site <b>{h.site}</b>
            </span>
            <span>
              Sale Order <b>{h.soNo}</b>
            </span>
            <span>
              Customer <b>{h.customer}</b>
            </span>
            {h.address && (
              <span>
                Delivery Address <b>{h.address}</b>
              </span>
            )}
            {h.phone && (
              <span>
                Telephone <b>{h.phone}</b>
              </span>
            )}
          </div>
          <SDLDataTable
            data={res.rows.map((r, i) => ({ ...r, key: i }))}
            columns={COLUMNS}
            dataKey="key"
            tableStyle={{ width: "100%", tableLayout: "fixed" }}
            emptyMessage="No lots on this despatch."
          />
        </>
      )}
    </EppModal>
  );
};

export default SdPickListModal;
