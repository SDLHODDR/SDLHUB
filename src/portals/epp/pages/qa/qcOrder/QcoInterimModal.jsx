import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import EppModal from "../../../components/common/EppModal";
import { showDate } from "../../attendance/attendanceUtils";

/* A work order lot's interim tests and their results (the old "Interim QC Result"). */
const QcoInterimModal = ({ order, tests, onClose }) => (
  <EppModal
    title="Interim QC Result"
    subtitle={`Work Order ${order.workOrder} - QC Order ${order.no}`}
    size="xl"
    onClose={onClose}
    footer={<CancelButton onClick={onClose}>Close</CancelButton>}
  >
    {tests.length ? (
      tests.map((t) => (
        <div key={t.id} className="mb-3">
          <div className="d-flex flex-wrap align-items-center gap-3 mb-1">
            <span>
              Request Date <b>{showDate(t.date) || "-"}</b>
            </span>
            <span>
              Request For <b>{t.requestFor || "-"}</b>
            </span>
            <Badge
              text={t.authorized ? "Authorized" : "Not Authorized"}
              className={t.authorized ? "bg-success" : "bg-warning"}
            />
          </div>
          <table className="table table-bordered table-sm mb-0">
            <thead>
              <tr>
                <th style={{ width: "12%" }}>Spec Code</th>
                <th style={{ width: "28%" }}>Description</th>
                <th style={{ width: "30%" }}>Expected Result</th>
                <th style={{ width: "30%" }}>Actual Result</th>
              </tr>
            </thead>
            <tbody>
              {t.specs.length ? (
                t.specs.map((s) => (
                  <tr key={s.specCode}>
                    <td>{s.specCode}</td>
                    <td>{s.descr || "-"}</td>
                    <td className="text-break">{s.expected || "-"}</td>
                    <td className="text-break">{s.actual || "-"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="text-center text-muted">
                    No specifications.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ))
    ) : (
      <div className="text-muted">This work order has no interim tests.</div>
    )}
  </EppModal>
);

export default QcoInterimModal;
