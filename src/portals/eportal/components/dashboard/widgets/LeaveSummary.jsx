import { useEffect, useState } from "react";
import { Card } from "react-bootstrap";
import { getLeaveSummary } from "../../../services/dashboardService";
import "./leaveSummary.css";

/*
 * Dashboard > Leave tab: the leave balances. The year filter (this year / last year) shows that year's consumed /
 * balance; the year of the latest balances is the dashboard's own data.
 */
const LeaveSummary = ({ data = [] }) => {
  const [years, setYears] = useState([]);
  const [current, setCurrent] = useState(null); // the latest year (the dashboard data)
  const [year, setYear] = useState(null); // the year picked; null = current
  const [yearData, setYearData] = useState(null); // that year's rows (null while loading)

  useEffect(() => {
    let live = true;
    getLeaveSummary({ years: 1 })
      .then((res) => {
        if (!live || !res?.status) return;
        setYears(res.data?.years || []);
        setCurrent(res.data?.current ?? null);
      })
      .catch(() => {}); // without the list the filter is hidden: the latest year still shows
    return () => {
      live = false;
    };
  }, []);

  const pickYear = (value) => {
    const next = Number(value);
    if (next === current) {
      setYear(null);
      return;
    }
    setYear(next);
    setYearData(null);
    getLeaveSummary({ year: next })
      .then((res) => setYearData(res?.status ? res.data || [] : []))
      .catch(() => setYearData([]));
  };

  const rows = year === null ? data : yearData;
  if (!data?.length && !years.length) return null;

  return (
    <Card className="dashboard-card shadow-sm border-0 h-100">
      <Card.Header className="d-flex justify-content-between align-items-center py-1">
        <h6 className="mb-0 fw-semibold">
          Leave Summary
        </h6>
        {years.length > 1 && (
          <div className="ls-year-switch" role="group" aria-label="Leave year">
            {[...years].sort().map((y) => {
              const active = (year ?? current) === y;
              return (
                <button
                  key={y}
                  type="button"
                  className={active ? "active" : ""}
                  aria-pressed={active}
                  onClick={() => !active && pickYear(y)}
                >
                  {y}
                </button>
              );
            })}
          </div>
        )}
      </Card.Header>

      <div className="leave-summary">
        {rows === null && <div className="text-muted small px-2 py-3">Loading...</div>}
        {rows !== null && !rows.length && (
          <div className="text-muted small px-2 py-3">No leave balances for this year.</div>
        )}
        {(rows || []).map((item) => {
          const consumed = Number(item.consumed || 0);

          // LWP has no balance: only the days taken, without a bar.
          if (item.balance === null) {
            return (
              <div key={item.type} className="leave-item mb-2 px-2 py-1">
                <div className="d-flex justify-content-between mb-1">
                  <span className="fw-medium">{item.type}</span>
                  <span className="text-muted small">
                    {consumed} {consumed > 1 ? "days" : "day"}
                  </span>
                </div>
                <div className="small text-muted">Leave without pay, {year === null ? "this year" : year}</div>
              </div>
            );
          }

          const balance = Number(item.balance || 0);

          const total = consumed + balance;

          const consumedPercent =
            total > 0
              ? Math.round((consumed / total) * 100)
              : 0;

          return (
            <div
              key={item.type}
              className="leave-item mb-2 px-2 py-1"
            >
              <div className="d-flex justify-content-between mb-1">
                <span className="fw-medium">
                  {item.type}
                </span>

                <span className="text-muted small">
                  {consumed} / {total}
                </span>
              </div>

              <div
                className="progress"
                style={{ height: "8px" }}
              >
                <div
                  className="progress-bar bg-primary"
                  style={{
                    width: `${Math.min(
                      consumedPercent,
                      100
                    )}%`,
                  }}
                />
              </div>

              <div className="d-flex justify-content-between mt-1 small text-muted">
                <span>
                  Consumed: {consumed}
                </span>

                <span>
                  Balance: {balance}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

export default LeaveSummary;