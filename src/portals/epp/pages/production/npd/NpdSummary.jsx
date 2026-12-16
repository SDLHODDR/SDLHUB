import { Fragment, useState } from "react";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { openNpdDoc } from "../../../services/eppNpdService";
import NpdCommentModal from "./NpdCommentModal";
import NpdProgressModal from "./NpdProgressModal";
import { namesOf, npdStatus, showRange } from "./npdUtils";
import "./eppNpd.css";

const Percent = ({ value }) => (
  <div className="epp-npd-bar" title={`${value}% complete`}>
    <div className="progress">
      <div className="progress-bar bg-warning" style={{ width: `${Math.min(100, value)}%` }} />
    </div>
    <span>{value}% Complete</span>
  </div>
);

// The row opens on a click anywhere on it; the arrow is for the keyboard (its click reaches the row).
const Arrow = ({ open, count, label }) =>
  count > 0 && (
    <button type="button" className="epp-npd-toggle" aria-expanded={open} aria-label={label} title={label}>
      <i className={`ti ${open ? "ti-chevron-down" : "ti-chevron-right"}`} />
    </button>
  );

const Log = ({ log, onComment }) => {
  const openDoc = (id) =>
    openNpdDoc(id).catch((error) =>
      handleError(error, { context: "Open document", fallback: "Unable to open the document." }),
    );
  return (
    <tr className="epp-npd-log">
      <td className="text-end">&bull;</td>
      <td>
        {log.on} By {log.by}
      </td>
      <td colSpan={4}>
        <span className="epp-npd-descr">
          {log.remarks} - {log.percent}%
        </span>
        {onComment && (
          <button type="button" className="btn btn-sm btn-outline-primary float-end" onClick={onComment}>
            <i className="ti ti-message-plus me-1" />
            Comment
          </button>
        )}
        {log.docs.length > 0 && (
          <div>
            {log.docs.map((d) => (
              <button type="button" key={d.id} className="btn btn-link btn-sm p-0 me-3" onClick={() => openDoc(d.id)}>
                <i className="ti ti-paperclip me-1" />
                {d.name}
              </button>
            ))}
          </div>
        )}
        {log.comments.map((c) => (
          <div className="epp-npd-comment" key={c.id}>
            <i className="ti ti-message me-1" />
            <span className="epp-npd-descr">{c.text}</span>
            <span className="text-muted small ms-2">
              {c.by}, {c.on}
            </span>
          </div>
        ))}
      </td>
    </tr>
  );
};

/*
 * An NPD's progress, as on the old page: a stage (3) opens its activities (3.1), an activity its progress entries with
 * their documents and the viewers' comments. The + of an activity, for its owners once the NPD is published, adds an entry.
 *   openStages  ids of the stages open at first (default: none)
 *   viewer      the NPD Viewer page: stage viewers comment on the entries (at most maxComment characters), no +
 */
const NpdSummary = ({ record, onRecord, openStages = [], viewer = false, maxComment }) => {
  const [stages, setStages] = useState(() => Object.fromEntries(openStages.map((id) => [id, true]))); // open ones
  const [logs, setLogs] = useState({}); // activities whose entries are open
  const [adding, setAdding] = useState(null); // the activity a new entry is for
  const [commenting, setCommenting] = useState(null); // { activity, log } a comment is for

  if (!record.stages.length) return <div className="text-center text-muted py-4">No stages yet.</div>;

  const flip = (set, id) => set((p) => ({ ...p, [id]: !p[id] }));
  const names = (codes) => namesOf(codes.filter(Boolean), record.people) || "-";

  return (
    <>
      <div className="table-responsive">
        <table className="epp-npd-table">
          <thead>
            <tr>
              <th style={{ width: 75 }}>#</th>
              <th>Stage Label</th>
              <th style={{ width: 205 }}>{viewer ? "Expected Start To End" : "Stage Timeline"}</th>
              <th style={{ width: 125 }}>Status</th>
              <th style={{ width: "16%" }}>Owners</th>
              <th style={{ width: "22%" }}>{viewer ? "Viewers / Activity Owners" : "Stg Viewers / Actvt Owners"}</th>
            </tr>
          </thead>
          <tbody>
            {record.stages.map((s) => {
              const count = s.activities.length;
              const open = Boolean(stages[s.id]) && count > 0;
              return (
                <Fragment key={s.id}>
                  <tr
                    className={`epp-npd-stage${count ? " can-open" : ""}`}
                    onClick={count ? () => flip(setStages, s.id) : undefined}
                  >
                    <td className="text-nowrap">
                      {s.seq} <Arrow open={open} count={count} label={`Activities (${count})`} />
                    </td>
                    <td>{s.label}</td>
                    <td className="text-nowrap">{showRange(s)}</td>
                    <td>
                      <Badge {...npdStatus(s.status)} />
                    </td>
                    <td>{names([s.owner])}</td>
                    <td>{names(s.viewers)}</td>
                  </tr>
                  {open &&
                    s.activities.map((a) => {
                      const entries = a.logs.length;
                      const shown = Boolean(logs[a.id]) && entries > 0;
                      return (
                        <Fragment key={a.id}>
                          <tr
                            className={`epp-npd-activity${entries ? " can-open" : ""}`}
                            onClick={entries ? () => flip(setLogs, a.id) : undefined}
                          >
                            <td className="text-nowrap ps-3">
                              {s.seq}.{a.seq} <Arrow open={shown} count={entries} label={`Progress (${entries})`} />
                            </td>
                            <td>
                              {a.label}
                              {a.depLabel && <div className="small">Depends on: {a.depLabel}</div>}
                            </td>
                            <td className="text-nowrap">{showRange(a)}</td>
                            <td>
                              <Percent value={a.percent} />
                            </td>
                            <td>
                              {a.canLog && !viewer && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-primary sdl-icon-btn"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setAdding(a);
                                  }}
                                  title="Add progress"
                                  aria-label={`Add progress to ${a.label}`}
                                >
                                  <i className="ti ti-plus" />
                                </button>
                              )}
                            </td>
                            <td>{names(a.owners)}</td>
                          </tr>
                          {shown &&
                            a.logs.map((l) => (
                              <Log
                                key={l.id}
                                log={l}
                                onComment={
                                  viewer && record.canComment ? () => setCommenting({ activity: a, log: l }) : null
                                }
                              />
                            ))}
                        </Fragment>
                      );
                    })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {adding && (
        <NpdProgressModal
          npdId={record.id}
          activity={adding}
          onClose={() => setAdding(null)}
          onSaved={(next, activityId) => {
            setAdding(null);
            setLogs((p) => ({ ...p, [activityId]: true }));
            onRecord(next);
          }}
        />
      )}
      {commenting && (
        <NpdCommentModal
          activity={commenting.activity}
          log={commenting.log}
          maxLength={maxComment}
          onClose={() => setCommenting(null)}
          onSaved={(next) => {
            setCommenting(null);
            onRecord(next);
          }}
        />
      )}
    </>
  );
};

export default NpdSummary;
