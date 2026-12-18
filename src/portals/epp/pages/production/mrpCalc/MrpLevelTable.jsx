import { fmt3, toNum } from "./mrpCalcUtils";

/*
 * A level's rows (one per item and BOM): stock, work orders in progress / not in progress, the BOM and its max batch qty,
 * the required quantity and WO of the level above, then WO planned (typed in `typed`) and its quantity (x the BOM's batch qty).
 */
const MrpLevelTable = ({ rows, typed, errors, editable, disabled, onChange }) => (
  <div className="epp-mrp-scroll">
    <table className="table epp-mrp-table">
      <thead>
        <tr>
          <th className="text-center">No</th>
          <th>Item Series</th>
          <th>Item Code</th>
          <th>Description</th>
          <th className="text-center">Unit</th>
          <th className="text-end">Stock</th>
          <th className="text-end">In Progress</th>
          <th className="text-end">Not In Progress</th>
          <th>BOM</th>
          <th className="text-end">Max Batch Qty</th>
          <th className="text-end">Req Qty FP</th>
          <th className="text-end">Req WO</th>
          <th className="text-end">WO Planned</th>
          <th className="text-end">WO Planned Qty</th>
        </tr>
      </thead>
      <tbody>
        {rows.length ? (
          rows.map((r, i) => {
            const v = typed[r.key] ?? "";
            return (
              <tr key={r.key} className={errors[r.key] ? "epp-mrp-bad" : ""}>
                <td className="text-center">{i + 1}</td>
                <td>{r.series}</td>
                <td className="text-nowrap">{r.itemCode}</td>
                <td className="epp-mrp-descr">{r.descr}</td>
                <td className="text-center">{r.unit}</td>
                <td className="text-end">{r.stock}</td>
                <td className="text-end">{r.inProgress}</td>
                <td className="text-end">{r.notInProgress}</td>
                <td className="epp-mrp-descr">{r.bomText}</td>
                <td className="text-end">{r.maxBatch}</td>
                <td className="text-end">{r.required}</td>
                <td className="text-end">{r.reqWo}</td>
                <td className="epp-mrp-num">
                  <input
                    type="text"
                    inputMode="numeric"
                    className="form-control form-control-sm text-end"
                    aria-label={`WO planned of ${r.itemCode}`}
                    value={v}
                    maxLength={14}
                    disabled={!editable || disabled}
                    onChange={(e) => onChange(r.key, e.target.value)}
                  />
                  {errors[r.key] && <div className="text-danger small">{errors[r.key]}</div>}
                </td>
                <td className="text-end">{String(v).trim() === "" ? "" : fmt3(toNum(v) * toNum(r.batchQty))}</td>
              </tr>
            );
          })
        ) : (
          <tr>
            <td colSpan={14} className="text-center text-muted py-3">
              No items in this level.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

export default MrpLevelTable;
