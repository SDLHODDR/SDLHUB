import Badge from "../../../../../shared/components/Badge";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";

export const money = (value) =>
  value === "" || value === null || value === undefined ? "0.00" : Number(value).toFixed(2);
const dash = <span className="text-muted">-</span>;

/* The columns of a pay table + cadre's AD codes (withStatus: the Confirmed / Inactive badges). */
export const cadreAdColumns = (withStatus) => [
  { header: "AD Code", field: "AD_CODE", style: { width: "100px" } },
  { header: "Description", body: (row) => row.DESCR || dash, style: { minWidth: "180px" } },
  {
    header: "Effective From",
    body: (row) => (row.EFF_DATE ? formatDashDate(row.EFF_DATE) : dash),
    style: { width: "125px", whiteSpace: "nowrap" },
  },
  {
    header: "Effective To",
    body: (row) => (row.EXP_DATE ? formatDashDate(row.EXP_DATE) : dash),
    style: { width: "125px", whiteSpace: "nowrap" },
  },
  {
    header: "Amount",
    alignHeader: "right",
    body: (row) => money(row.AMOUNT),
    style: { width: "120px", textAlign: "right" },
  },
  ...(withStatus
    ? [
        {
          header: "Status",
          body: (row) =>
            row.confirmed ? (
              <Badge text="Confirmed" className="bg-success" />
            ) : row.status === "N" ? (
              <Badge text="Inactive" className="bg-secondary" />
            ) : (
              <Badge text="Unconfirmed" className="bg-warning" />
            ),
          style: { width: "120px" },
        },
      ]
    : []),
];
