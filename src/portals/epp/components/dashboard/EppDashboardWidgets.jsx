import Chart from "react-apexcharts";
import { formatAmount, formatCount } from "./eppDashboardFormat";

/* Building blocks of the EPP dashboard (see Dashboard.jsx). */

// Bucket colours from "recent" to "oldest".
const BUCKET_COLORS = ["#1aa874", "#12a6c9", "#e9a019", "#f07c3a", "#e0465b"];
const DONUT_COLORS = [
  "#d81b60",
  "#3c8dbc",
  "#f56954",
  "#00a6c8",
  "#f39c12",
  "#00a65a",
];

/** "As on" stamp: refresh time (hourly figures) or date (daily figures). */
export const AsOn = ({ asOn }) => {
  if (!asOn?.text) return null;
  const isTime = asOn.kind === "time";
  return (
    <span
      className="epd-ason"
      title={isTime ? `Updated at ${asOn.text}` : `As on ${asOn.text}`}
    >
      <i className={isTime ? "ti ti-clock" : "ti ti-calendar"} />
      {asOn.text}
    </span>
  );
};

export const DashCard = ({
  title,
  asOn,
  tone = "primary",
  children,
  className = "",
}) => (
  <div className={`epd-card epd-tone-${tone} ${className}`}>
    <div className="epd-card-head">
      <h6>{title}</h6>
      <AsOn asOn={asOn} />
    </div>
    <div className="epd-card-body">{children}</div>
  </div>
);

export const KpiTile = ({ tile }) => (
  <div className={`epd-tile epd-tone-${tile.tone}`}>
    <div className="epd-tile-icon">
      <i className={tile.icon} />
    </div>
    <div className="epd-tile-body">
      <div className="epd-tile-value">
        {tile.type === "amount"
          ? formatAmount(tile.value)
          : formatCount(tile.value)}
      </div>
      <div className="epd-tile-label">{tile.label}</div>
      <AsOn asOn={tile.asOn} />
    </div>
  </div>
);

export const NoData = ({ text = "No data available" }) => (
  <div className="epd-nodata">
    <i className="ti ti-database-off" />
    {text}
  </div>
);

const Num = ({ value }) => (
  <span className={value ? "" : "epd-zero"}>{formatCount(value)}</span>
);

/** Period wise GRN status table. */
export const GrnStatusCard = ({ data }) => {
  const columns = [
    ["grn", "GRN"],
    ["qcOrder", "QC Order"],
    ["qcPass", "QC Pass"],
    ["qcFail", "QC Fail"],
    ["qcPending", "QC Pending"],
    ["voucherPending", "Voucher Pending"],
    ["voucher", "Voucher"],
    ["paidVoucher", "Paid Voucher"],
  ];
  return (
    <DashCard title={data.label} asOn={data.asOn} tone="primary">
      {!data.rows.length ? (
        <NoData />
      ) : (
        <div className="epd-table-scroll">
          <table className="epd-table">
            <thead>
              <tr>
                <th>Period</th>
                {columns.map(([key, label]) => (
                  <th key={key} className="num">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.period}>
                  <td className="fw-semibold">{row.period}</td>
                  {columns.map(([key]) => (
                    <td key={key} className="num">
                      <Num value={row[key]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashCard>
  );
};

/** Ageing / yield buckets: a proportion bar and one box per bucket plus the total. */
export const BucketCard = ({ data, tone, unitLabel }) => {
  const total = data.total || 0;
  return (
    <DashCard title={data.label} asOn={data.asOn} tone={tone}>
      <div className="epd-bar" aria-hidden="true">
        {data.buckets.map((bucket, index) =>
          bucket.value ? (
            <span
              key={bucket.label}
              style={{
                width: `${(bucket.value / total) * 100}%`,
                background:
                  BUCKET_COLORS[
                    Math.round(
                      (index * (BUCKET_COLORS.length - 1)) /
                        Math.max(data.buckets.length - 1, 1),
                    )
                  ],
              }}
              title={`${bucket.label}: ${bucket.value}`}
            />
          ) : null,
        )}
      </div>
      <div className="epd-buckets">
        {data.buckets.map((bucket) => (
          <div className="epd-bucket" key={bucket.label}>
            <div className="epd-bucket-value">
              <Num value={bucket.value} />
            </div>
            <div className="epd-bucket-label">
              {unitLabel ? unitLabel(bucket.label) : bucket.label}
            </div>
          </div>
        ))}
        <div className="epd-bucket epd-bucket-total">
          <div className="epd-bucket-value">{formatCount(total)}</div>
          <div className="epd-bucket-label">Total</div>
        </div>
      </div>
    </DashCard>
  );
};

export const PendingLeaveCard = ({ data }) => {
  const employees = data.rows.reduce((sum, row) => sum + row.employees, 0);
  const days = data.rows.reduce((sum, row) => sum + row.days, 0);
  return (
    <DashCard title={data.label} asOn={data.asOn} tone="info">
      {!data.rows.length ? (
        <NoData text="No pending leave applications" />
      ) : (
        <div className="epd-table-tall">
          <table className="epd-table">
            <thead>
              <tr>
                <th>Site</th>
                <th className="num">Employees</th>
                <th className="num">Days</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.site}>
                  <td>{row.site}</td>
                  <td className="num">{formatCount(row.employees)}</td>
                  <td className="num">{formatCount(row.days)}</td>
                </tr>
              ))}
            </tbody>
            {data.rows.length > 1 && (
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num">{formatCount(employees)}</td>
                  <td className="num">{formatCount(days)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </DashCard>
  );
};

export const GatepassDueCard = ({ data }) => (
  <DashCard title={data.label} asOn={data.asOn} tone="danger">
    <div className="epd-table-tall">
      <table className="epd-table">
        <thead>
          <tr>
            <th>Supplier</th>
            <th className="num">Due</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.code}>
              <td>{row.name}</td>
              <td className="num">{formatCount(row.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </DashCard>
);

/*
 * TEMPORARY: sample break-ups for the payables donuts while this database has no
 * payables figures (figures from the old EPP dashboard). Remove once real data flows.
 */
const SAMPLE_PAYABLES = {
  PAY_TODAY: [{ label: "Supplier", value: 4364236 }],
  PAY_DAYS: [
    { label: "Supplier", value: 17332181 },
    { label: "Tax Authority", value: -855494 },
    { label: "Transporter", value: 45738 },
  ],
  NOT_PAY_DAYS: [
    { label: "Employee", value: 512340 },
    { label: "Supplier", value: 6845120 },
    { label: "Tax Authority", value: 2410560 },
    { label: "Transporter", value: 498210 },
  ],
};

/** Amount break-up: donut with the total in the middle, amounts listed below. */
export const DonutCard = ({ data: realData }) => {
  const isSample = !realData.items.length && Boolean(SAMPLE_PAYABLES[realData.key]);
  const data = isSample ? { ...realData, items: SAMPLE_PAYABLES[realData.key] } : realData;
  const series = data.items.map((item) => item.value);
  const labels = data.items.map((item) => item.label);
  const colors = data.items.map(
    (_, index) => DONUT_COLORS[index % DONUT_COLORS.length],
  );
  // Negative amounts (e.g. a tax credit) can't be drawn as slices; they stay in the list.
  const chartSeries = series.map((value) => Math.max(value, 0));
  const total = series.reduce((sum, value) => sum + value, 0);

  const options = {
    chart: {
      type: "donut",
      toolbar: { show: false },
      animations: { enabled: false },
    },
    labels,
    colors,
    legend: { show: false },
    dataLabels: { enabled: false },
    stroke: { width: 2, colors: ["#fff"] },
    tooltip: { y: { formatter: (value) => formatAmount(value) } },
    plotOptions: {
      pie: {
        donut: {
          size: "68%",
          labels: {
            show: true,
            name: {
              show: true,
              fontSize: "12px",
              offsetY: 16,
              color: "#6b7a8c",
            },
            value: {
              show: true,
              fontSize: "15px",
              fontWeight: 700,
              offsetY: -12,
              color: "#0d2b4d",
              formatter: (value) => formatAmount(value),
            },
            total: {
              show: true,
              label: "Total",
              fontSize: "12px",
              color: "#6b7a8c",
              formatter: () => formatAmount(total),
            },
          },
        },
      },
    },
  };

  return (
    <DashCard title={data.label} asOn={data.asOn} tone="primary">
      {isSample && (
        <div className="epd-sample" title="No payables figures yet; these are sample figures">
          Sample data
        </div>
      )}
      {!data.items.length && <NoData text="Nothing outstanding" />}
      {chartSeries.some(Boolean) && (
        <Chart
          options={options}
          series={chartSeries}
          type="donut"
          height={210}
        />
      )}
      <ul className="epd-donut-list">
        {data.items.map((item, index) => (
          <li key={item.label}>
            <span className="epd-donut-name">
              <span className="epd-dot" style={{ background: colors[index] }} />
              {item.label}
            </span>
            <span className="epd-donut-amount">{formatAmount(item.value)}</span>
          </li>
        ))}
      </ul>
    </DashCard>
  );
};
