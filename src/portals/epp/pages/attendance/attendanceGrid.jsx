import DeleteButton from "../../../../shared/components/buttons/DeleteButton";
import { LEGEND, statusStyle } from "./attendanceUtils";

/*
 * Pieces of the attendance grids (Daily Attendance, Employee Attendance, Field Leave): the
 * status legend, the day's cells (in / out ... description) and the "Apply For" actions.
 * Rows are the day rows of eppDaCompute (inTime, outTime, workHour, onDesk, offDesk, terrace,
 * offDeskLong, status, color, days, desc, marks{attd, regl, leave, tour}).
 */

export const AttendanceLegend = ({ note }) => (
  <div className="epp-day-legend">
    {LEGEND.map(([code, label, color]) => (
      <span key={code}>
        <i style={statusStyle(color)}>{code}</i>
        {label}
      </span>
    ))}
    {note && <span className="text-muted ms-auto">{note}</span>}
  </div>
);

const Nil = ({ text = "-" }) => <span className="epp-day-nil">{text}</span>;

/** In – Out ... Description cells of a day row (8 cells). */
export const DayCells = ({ row }) => (
  <>
    <td
      className="ctr epp-day-time"
      title={row.inTime ? `In ${row.inTime}${row.outTime ? `, out ${row.outTime}` : ""}` : undefined}
    >
      {row.inTime ? (
        <>
          {row.inTime.slice(0, 5)}
          <span className="epp-day-arrow">–</span>
          {row.outTime ? row.outTime.slice(0, 5) : <Nil text="--:--" />}
        </>
      ) : (
        <Nil />
      )}
    </td>
    <td className="ctr">{row.workHour || <Nil />}</td>
    <td className="ctr">{row.onDesk || <Nil />}</td>
    <td className="ctr">
      <span className={row.offDeskLong ? "epp-day-long" : ""}>{row.offDesk || "-"}</span>
    </td>
    <td className="ctr">
      <span className={row.offDeskLong ? "epp-day-long" : ""}>{row.terrace || "-"}</span>
    </td>
    <td className="ctr">
      <span className="epp-day-status" style={statusStyle(row.color)}>
        {row.status}
      </span>
    </td>
    <td className="ctr">{row.days}</td>
    <td className="epp-day-desc">{row.desc}</td>
  </>
);

/* Actions: [kind, label, mark key, tone, tooltip when on, tooltip when off] */
const ACTIONS = {
  regl: ["Regularize", "regl", "warn", "Regularized: view / delete", "Regularize the day"],
  leave: ["Leave", "leave", "danger", "Leave: view / authorize / delete", "Enter leave"],
  tour: ["Tour", "tour", "ok", "On tour: view / delete", "Enter a tour"],
  attd: ["Attendance", "attd", "info", "Punched: change in / out time", "Enter in / out time"],
};

/**
 * "Apply For" cell: one button per action in `kinds` (filled when the day already has it,
 * as the old page did), then Delete (whole day) when onDelete is given.
 */
export const ApplyActions = ({ row, kinds, onAction, onDelete, deleting, busy, deleteLabel }) => (
  <td className="epp-day-apply">
    <div className="epp-day-apply-in">
      {kinds.map((kind) => {
        const [label, mark, tone, onTip, offTip] = ACTIONS[kind];
        const on = Boolean(row.marks?.[mark]);
        return (
          <button
            key={kind}
            type="button"
            className={`btn btn-sm epp-day-act is-${tone}${on ? " is-on" : ""}`}
            onClick={() => onAction(kind, row)}
            title={on ? onTip : offTip}
            disabled={busy}
          >
            {label}
          </button>
        );
      })}
      {onDelete && (
        <DeleteButton ariaLabel={deleteLabel || "Delete the day"} loading={deleting} disabled={busy} onClick={() => onDelete(row)} />
      )}
    </div>
  </td>
);
