import { useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import { minutesOf, timeText } from "./bomUtils";

/* The BOM page's own parts (not on BOM (Standard)). */

const TIMES = [
  ["time", "Process Time (hh:mm)"],
  ["clean", "Cleaning Time (hh:mm)"],
];

const timesOf = (days) => Object.fromEntries(days.map((d) => [d.operation, { time: d.time, clean: d.clean }]));

/*
 * Stage Details: process and cleaning time per stage of the BOM's items.
 * onSave(times) saves them all and gives the field errors ({ time_<stage>, clean_<stage> }), or {} when saved.
 */
export const StageTimesPanel = ({ stages, days, readOnly, busy, onSave }) => {
  const [typed, setTyped] = useState({}); // stage -> { time, clean } changed here
  const [errors, setErrors] = useState({});
  const saved = timesOf(days);
  const valueOf = (stage, name) => typed[stage]?.[name] ?? saved[stage]?.[name] ?? "";

  const save = async () => {
    const next = {};
    stages.forEach((stage) =>
      TIMES.forEach(([name]) => {
        const v = valueOf(stage, name).trim();
        if (v && minutesOf(v) === null) next[`${name}_${stage}`] = "Must be hh:mm, e.g. 08:30.";
      }),
    );
    setErrors(next);
    if (Object.keys(next).length) return;
    const failed = await onSave(
      stages.map((s) => ({ operation: s, time: valueOf(s, "time").trim(), clean: valueOf(s, "clean").trim() })),
    );
    if (failed && Object.keys(failed).length) setErrors(failed);
    else if (failed) setTyped({});
  };

  const total = stages.reduce(
    (sum, s) => sum + TIMES.reduce((t, [name]) => t + (minutesOf(valueOf(s, name).trim()) || 0), 0),
    0,
  );

  return (
    <>
      <div className="epp-vnd-sub-toolbar">
        <h6>Stage Details</h6>
      </div>
      {stages.length ? (
        <>
          <div className="table-responsive">
            <table className="table table-bordered align-middle mb-0" style={{ maxWidth: 640 }}>
              <thead>
                <tr>
                  <th className="text-center" style={{ width: 90 }}>
                    Stage
                  </th>
                  {TIMES.map(([name, label]) => (
                    <th key={name}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stages.map((stage) => (
                  <tr key={stage}>
                    <td className="text-center fw-semibold">{stage}</td>
                    {TIMES.map(([name, label]) => {
                      const key = `${name}_${stage}`;
                      return (
                        <td key={name}>
                          <input
                            type="text"
                            aria-label={`${label}, stage ${stage}`}
                            className={`form-control${errors[key] ? " is-invalid" : ""}`}
                            placeholder="hh:mm"
                            maxLength={5}
                            value={valueOf(stage, name)}
                            disabled={readOnly || busy}
                            onChange={(e) => {
                              const value = e.target.value;
                              setTyped((p) => ({ ...p, [stage]: { ...p[stage], [name]: value } }));
                              setErrors((p) => ({ ...p, [key]: "" }));
                            }}
                          />
                          {errors[key] && <div className="invalid-feedback d-block">{errors[key]}</div>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-muted small mt-3">
            Total time for this BOM <b>{timeText(total)}</b>
          </div>
          {!readOnly && (
            <div className="epp-vnd-form-actions">
              <SaveButton onClick={save} isSubmitting={busy} disabled={busy}>
                Save Times
              </SaveButton>
            </div>
          )}
        </>
      ) : (
        <p className="text-muted mb-0">Add the BOM&apos;s items first: the times are entered per stage.</p>
      )}
    </>
  );
};

/* The item whose rate the by products get, below their table. Saved as soon as it is chosen. */
export const RateItemField = ({ lines, hasProds, readOnly, busy, onChange }) => {
  const rate = lines.find((l) => l.rate);
  const options = lines
    .filter((l) => l.current || l === rate)
    .map((l) => ({ value: l.id, label: `Stage ${l.operation}: ${l.itemCode} - ${l.descr}` }));

  if (!hasProds && !rate) return null;
  return (
    <div className="row mt-3">
      <div className="col-lg-6 col-md-8">
        <label className="form-label">Rate Considered Item for By Product</label>
        <SDLReactSelect
          value={rate?.id || ""}
          options={options}
          onChange={(next) => (next || "") !== (rate?.id || "") && onChange(next || "")}
          placeholder="Please Select"
          isDisabled={readOnly || busy || !hasProds}
        />
      </div>
    </div>
  );
};
