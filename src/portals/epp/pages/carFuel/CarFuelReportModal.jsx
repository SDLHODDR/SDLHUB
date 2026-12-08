import { useEffect, useState } from "react";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import { handleError } from "../../../../shared/services/errorHandler";
import EppModal from "../../components/common/EppModal";
import { getCarFuelReport } from "../../services/eppCarFuelService";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const showMonth = (ym) => {
  const [y, m] = String(ym).split("-");
  return MONTHS[Number(m) - 1] ? `${MONTHS[Number(m) - 1]}-${y}` : ym;
};
const money = (v) => (v === "" ? "" : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const Nil = () => <span className="text-muted">—</span>;

/*
 * Monthly fuel report of a car (old Fuel Log "Report"): per month the km run (first and
 * last reading of the car's daily log), the fuel bought, km per unit of fuel, the rates
 * and the amount. Latest month first.
 */
const CarFuelReportModal = ({ car, onClose }) => {
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    getCarFuelReport(car.value)
      .then((res) => {
        if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to load the report."), { data: res });
        if (active) setData(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Fuel report", fallback: "Unable to load the report." });
        setData({ failed: true, months: [] });
      });
    return () => {
      active = false;
    };
  }, [car.value]);

  const fuel = car.fuel || "Fuel";
  const num = { className: "text-end", headerClassName: "epp-cf-num-head" };
  const columns = [
    { field: "month", header: "Month", style: { whiteSpace: "nowrap" }, className: "fw-semibold", body: (m) => showMonth(m.month) },
    { field: "startKm", header: "Starting Km", ...num, body: (m) => m.startKm || <Nil /> },
    { field: "closeKm", header: "Closing Km", ...num, body: (m) => m.closeKm || <Nil /> },
    { field: "totalKm", header: "Total Km", ...num, body: (m) => m.totalKm || <Nil /> },
    { field: "quantity", header: `Total ${fuel}`, ...num },
    { field: "avgKm", header: "Avg Km per Ltr", ...num, body: (m) => m.avgKm || <Nil /> },
    { field: "rates", header: `${fuel} Rate`, ...num },
    { field: "amount", header: "Amount", ...num, body: (m) => money(m.amount) },
  ];

  return (
    <EppModal title="Fuel Report" subtitle={car.label} size="xl" onClose={onClose} footer={<CancelButton onClick={onClose}>Close</CancelButton>}>
      {!data ? (
        <div className="text-center text-muted py-4">Loading...</div>
      ) : (
        <>
          <div className="epp-cf-note mb-2">Km are from the car&apos;s daily log (first and last reading of each month).</div>
          <SDLDataTable
            data={data.months}
            columns={columns}
            dataKey="month"
            rows={12}
            tableStyle={{ minWidth: "860px" }}
            emptyMessage={data.failed ? "Unable to load the report." : "No fuel entries for this car."}
          />
        </>
      )}
    </EppModal>
  );
};

export default CarFuelReportModal;
