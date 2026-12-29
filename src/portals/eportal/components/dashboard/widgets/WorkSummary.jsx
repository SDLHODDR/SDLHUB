import Chart from "react-apexcharts";

const WorkSummary = ({ data }) => {
  if (!data) return null;

  const summary = data.summary || [];
  const duration = data.duration || "";
  const avgWorkHrs = data.avgWorkHrs || "0:00"; // "H:MM"

  // "Work" reads as "Work Days", so 245.5 and 73.5% are clearly days worked.
  const labels = summary.map((item) =>
    item.category === "Work" ? "Work Days" : item.category,
  );
  const series = summary.map((item) => Number(item.value));

  const total = series.reduce((a, b) => a + b, 0);

  const work = Number(
    summary.find((item) => item.category === "Work")?.value || 0
  );

  const percentOf = (days) =>
    total > 0 ? ((Number(days) / total) * 100).toFixed(1) : "0";
  const workPercent = percentOf(work);

  const options = {
    chart: {
      type: "donut",
      toolbar: {
        show: false,
      },
    },

    labels,

    colors: [
      "#28C76F",
      "#FF9F43",
      "#EA5455",
      "#7367F0",
    ],

    legend: {
      position: "bottom",
      horizontalAlign: "center",
      fontSize: "14px",
      itemMargin: {
        horizontal: 12,
        vertical: 6,
      },
      formatter: function (seriesName, opts) {
        const value = opts.w.globals.series[opts.seriesIndex];
        return `${seriesName}: ${value}`;
      },
    },

    dataLabels: {
      enabled: false,
    },

    stroke: {
      width: 4,
      colors: ["#fff"],
    },

    plotOptions: {
      pie: {
        donut: {
          size: "72%",

          labels: {
            show: true,

            name: {
              show: true,
              offsetY: 18,
              fontSize: "15px",
            },

            value: {
              show: true,
              offsetY: -18,
              fontSize: "30px",
              fontWeight: 700,
              // The part under the pointer: its own share (e.g. Week Off 18.3%).
              formatter: (val) => `${percentOf(val)}%`,
            },

            total: {
              show: true,
              label: "Work Days",
              formatter: () => `${workPercent}%`,
            },
          },
        },
      },
    },

    tooltip: {
      y: {
        formatter: (val) => `${val} days (${percentOf(val)}%)`,
      },
    },

    responsive: [
      {
        breakpoint: 768,
        options: {
          legend: {
            position: "bottom",
          },
        },
      },
    ],
  };

  return (
    // Fills the dashboard card's height (wideContentPages.css .work-summary-card): the
    // chart takes the space left, at least 240px.
    <div className="card mb-0 work-summary-card">
      {/* Header */}
      <div className="card-header py-2">
        <h5 className="card-title mb-0">
          Working Day's Summary
        </h5>

        <small className="text-muted">
          {duration}
        </small>
      </div>

      {/* Body */}
      <div className="card-body py-2">
        <div className="work-summary-chart">
          <Chart
            options={options}
            series={series}
            type="donut"
            height="100%"
          />
        </div>

        {/* Footer */}
        <div className="d-flex justify-content-end mt-1">
          <small className="text-muted">
            Avg working hrs:&nbsp;
            <strong>{String(avgWorkHrs).replace(/^(\d+):(\d{2})$/, (_, h, m) => `${Number(h)}h ${m}m`)}</strong>
          </small>
        </div>
      </div>
    </div>
  );
};

export default WorkSummary;