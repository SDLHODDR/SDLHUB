/* Bulk batches or semi finished: work orders in progress / not in progress, batch and required quantity, stock, then No of Batch. */
const PpBatchTable = ({ rows, typed, errors, editable, disabled, onChange, empty }) => (
  <div className="epp-mrp-scroll">
    <table className="table epp-mrp-table">
      <thead>
        <tr>
          <th>Item Series</th>
          <th>Item Code</th>
          <th>Description</th>
          <th className="text-end">In Progress</th>
          <th className="text-end">Not In Progress</th>
          <th className="text-end">Batch Quantity</th>
          <th className="text-end">Required Quantity</th>
          <th className="text-end">Stock</th>
          <th className="text-end">No of Batch</th>
        </tr>
      </thead>
      <tbody>
        {rows.length ? (
          rows.map((r) => (
            <tr key={r.id} className={errors[r.id] ? "epp-mrp-bad" : ""}>
              <td>{r.series}</td>
              <td className="text-nowrap">{r.itemCode}</td>
              <td className="epp-mrp-descr">{r.descr}</td>
              <td className="text-end">{r.inProgress}</td>
              <td className="text-end">{r.notInProgress}</td>
              <td className="text-end">{r.batchQty}</td>
              <td className="text-end">{r.required}</td>
              <td className="text-end">{r.stock}</td>
              <td className="epp-mrp-num">
                <input
                  type="text"
                  inputMode="decimal"
                  className="form-control form-control-sm text-end"
                  aria-label={`No of batch of ${r.itemCode}`}
                  value={typed[r.id] ?? ""}
                  maxLength={15}
                  disabled={!editable || disabled}
                  onChange={(e) => onChange(r.id, e.target.value)}
                />
                {errors[r.id] && <div className="text-danger small">{errors[r.id]}</div>}
              </td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={9} className="text-center text-muted py-3">
              {empty}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

export default PpBatchTable;
