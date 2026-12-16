import { useRef } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { showDate } from "../../attendance/attendanceUtils";
import NpdFields from "./NpdFields";
import useNpdItem from "./useNpdItem";
import { commonErrors, namesOf, seqError, showRange, withPeople } from "./npdUtils";

const EMPTY = { seq: "", label: "", descr: "", start: "", end: "", owners: [], stageDep: "", activityDep: "" };
const valuesOf = (a) => ({
  seq: a.seq,
  label: a.label,
  descr: a.descr,
  start: a.start,
  end: a.end,
  owners: a.owners,
  stageDep: a.stageDep,
  activityDep: a.activityDep,
});

/*
 * NPD > Activities of one stage: adds or changes an activity, with the stage's activities below. Only the table when
 * the NPD is closed.
 */
const NpdActivities = ({ record, stage, employees, sizes, onRecord }) => {
  const formRef = useRef(null);
  const item = useNpdItem({
    formRef,
    npdId: record.id,
    kind: "activity",
    empty: EMPTY,
    valuesOf,
    onRecord,
    validate: (form, openId) => {
      const e = commonErrors(form, "activity", stage);
      const seq = seqError(
        form.seq,
        stage.activities.filter((a) => a.id !== openId),
      );
      if (seq) e.seq = seq;
      if (!form.owners.length) e.owners = "Please select the activity owner.";
      if (form.stageDep && !form.activityDep) e.activityDep = "Please select the activity it depends on.";
      return e;
    },
    payload: (form, openId) => ({ ...form, stageId: stage.id, activityId: openId }),
  });
  const { form, openId } = item;
  const editable = record.status !== "C";
  const activity = stage.activities.find((a) => a.id === openId) || null;
  const range = { min: stage.start, max: stage.end };

  // Every stage, as before; of the chosen one, any activity but this one.
  const depStage = record.stages.find((s) => s.id === form.stageDep);
  const depActivities = depStage ? depStage.activities.filter((a) => a.id !== openId) : [];

  const setField = (name, value) => {
    item.setField(name, value);
    if (name === "stageDep") item.setField("activityDep", "");
  };

  const columns = [
    { field: "seq", header: "Seq.", className: "text-center", alignHeader: "center", style: { width: "55px" } },
    {
      field: "label",
      header: "Activity",
      body: (a) => (
        <>
          <span className="fw-semibold">{a.label}</span>
          <div className="text-muted small epp-npd-descr">{a.descr}</div>
        </>
      ),
    },
    { header: "Start Date", body: (a) => showDate(a.start), className: "text-nowrap", style: { width: "105px" } },
    { header: "End Date", body: (a) => showDate(a.end), className: "text-nowrap", style: { width: "105px" } },
    { header: "Owners", body: (a) => namesOf(a.owners, record.people) || "-", style: { width: "20%" } },
    {
      header: "Dependent on Stage",
      body: (a) => record.stages.find((s) => s.id === a.stageDep)?.label || "-",
      style: { width: "14%" },
    },
    { header: "Dependent on Activity", body: (a) => a.depLabel || "-", style: { width: "14%" } },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "95px" },
            className: "text-center",
            alignHeader: "center",
            body: (a) => (
              <div className="d-flex align-items-center justify-content-center gap-2">
                <EditButton ariaLabel="Update" disabled={item.busy} onClick={() => item.open(a)} />
                {a.canDelete && <DeleteButton ariaLabel="Remove" disabled={item.busy} onClick={() => item.remove(a)} />}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="mb-3">
        <b>
          Stage {stage.seq}. {stage.label}
        </b>
        <span className="text-muted ms-2 small">{showRange(stage)}</span>
      </div>
      {editable ? (
        <form noValidate onSubmit={item.save} ref={formRef}>
          <NpdFields
            fields={[
              ["label", "Activity Label", "text", null, true, "col-lg-5 col-md-6"],
              ["seq", "Activity Sequence", "number", null, true, "col-lg-2 col-md-6"],
              ["start", "Expected Start Date", "date", null, true, "col-lg-2 col-md-3", range],
              [
                "end",
                "Expected End Date",
                "date",
                null,
                true,
                "col-lg-3 col-md-3",
                { ...range, min: form.start || stage.start },
              ],
              [
                "owners",
                "Activity Owner",
                "multi",
                withPeople(employees, activity?.owners || [], record.people),
                true,
                "col-12",
              ],
              [
                "stageDep",
                "Stage Dependency",
                "select",
                record.stages.map((s) => ({ value: s.id, label: `${s.seq}. ${s.label}` })),
                false,
                "col-lg-5 col-md-6",
              ],
              [
                "activityDep",
                "Activity Dependency",
                "select",
                depActivities.map((a) => ({ value: a.id, label: `${a.seq}. ${a.label} (${showRange(a)})` })),
                Boolean(form.stageDep),
                "col-lg-7 col-md-6",
                { disabled: !depActivities.length },
              ],
              ["descr", "Activity Description", "textarea", null, true, "col-12"],
            ]}
            values={form}
            setField={setField}
            errors={item.errors}
            disabled={item.busy}
            sizes={{ label: sizes.actLabel, descr: sizes.actDescr, seq: 3 }}
            idPrefix="epp-npd-act"
          />
          {depStage && !depActivities.length && (
            <div className="alert alert-warning py-2 mt-3 mb-0">
              {depStage.label} has no {depStage.id === stage.id ? "other activity" : "activities"} yet. Add the one this
              activity depends on first, or clear the Stage Dependency.
            </div>
          )}
          <div className="text-muted small mt-2">
            Dates within the stage&apos;s.
            {record.status === "T" && " This NPD is published: a new owner gets a task when you save."}
          </div>
          <div className="d-flex justify-content-center gap-2 mt-3 mb-4">
            <SaveButton type="submit" onClick={undefined} isSubmitting={item.busy}>
              {activity ? "Update Activity" : "Save Activity"}
            </SaveButton>
            <CancelButton onClick={() => item.open(null)} disabled={item.busy} />
          </div>
        </form>
      ) : (
        <div className="alert alert-info py-2">This NPD is closed.</div>
      )}
      <SDLDataTable
        data={stage.activities}
        columns={columns}
        dataKey="id"
        emptyMessage="No activities in this stage yet."
        tableStyle={{ width: "100%", minWidth: "900px" }}
        rowClassName={(a) => (a.id === openId ? "epp-ct-row-open" : "")}
      />
    </>
  );
};

export default NpdActivities;
