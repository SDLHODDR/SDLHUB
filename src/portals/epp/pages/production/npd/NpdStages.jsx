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

const EMPTY = { seq: "", label: "", descr: "", start: "", end: "", owner: "", viewers: [] };
const valuesOf = (s) => ({
  seq: s.seq,
  label: s.label,
  descr: s.descr,
  start: s.start,
  end: s.end,
  owner: s.owner,
  viewers: s.viewers,
});

/* NPD > Stages: adds or changes a stage, with the product's stages below. The + of a stage opens its activities. */
const NpdStages = ({ record, employees, sizes, onRecord, onActivities }) => {
  const formRef = useRef(null);
  const item = useNpdItem({
    formRef,
    npdId: record.id,
    kind: "stage",
    empty: EMPTY,
    valuesOf,
    onRecord,
    validate: (form, openId) => {
      const open = record.stages.find((s) => s.id === openId);
      const e = commonErrors(form, "stage", open?.datesLocked ? null : record);
      const seq = seqError(
        form.seq,
        record.stages.filter((s) => s.id !== openId),
      );
      return seq ? { ...e, seq } : e;
    },
    payload: (form, openId) => ({ ...form, stageId: openId }),
  });
  const stage = record.stages.find((s) => s.id === item.openId) || null;
  const closed = record.status === "C";
  const range = { min: record.start, max: record.end, disabled: Boolean(stage?.datesLocked) };
  const people = withPeople(employees, stage ? [stage.owner, ...stage.viewers] : [], record.people);

  const columns = [
    { field: "seq", header: "Seq.", className: "text-center", alignHeader: "center", style: { width: "55px" } },
    {
      field: "label",
      header: "Stage",
      body: (s) => (
        <>
          <span className="fw-semibold">{s.label}</span>
          <div className="text-muted small epp-npd-descr">{s.descr}</div>
        </>
      ),
    },
    { header: "Start Date", body: (s) => showDate(s.start), className: "text-nowrap", style: { width: "105px" } },
    { header: "End Date", body: (s) => showDate(s.end), className: "text-nowrap", style: { width: "105px" } },
    {
      header: "Owner",
      body: (s) => (s.owner ? namesOf([s.owner], record.people) : "-"),
      style: { width: "15%" },
    },
    { header: "Viewers", body: (s) => namesOf(s.viewers, record.people) || "-", style: { width: "18%" } },
    {
      header: "Action",
      style: { width: "130px" },
      className: "text-center",
      alignHeader: "center",
      body: (s) => (
        <div className="d-flex align-items-center justify-content-center gap-2">
          {!closed && <EditButton ariaLabel="Update" disabled={item.busy} onClick={() => item.open(s)} />}
          <EditButton
            ariaLabel={`${closed ? "View activities" : "Add activity"} (${s.activities.length})`}
            iconClassName={`ti ${closed ? "ti-eye" : "ti-plus"}`}
            disabled={item.busy}
            onClick={() => onActivities(s.id)}
          />
          {s.canDelete && <DeleteButton ariaLabel="Remove" disabled={item.busy} onClick={() => item.remove(s)} />}
        </div>
      ),
    },
  ];

  return (
    <>
      {!closed && (
        <form noValidate onSubmit={item.save} ref={formRef}>
          <NpdFields
            fields={[
              ["label", "Stage Label", "text", null, true, "col-lg-5 col-md-6"],
              ["seq", "Stage Sequence", "number", null, true, "col-lg-2 col-md-6"],
              ["start", "Expected Start Date", "date", null, true, "col-lg-2 col-md-3", range],
              [
                "end",
                "Expected End Date",
                "date",
                null,
                true,
                "col-lg-3 col-md-3",
                { ...range, min: item.form.start || record.start },
              ],
              ["owner", "Stage Owner", "select", people, false, "col-lg-5 col-md-6"],
              ["viewers", "Stage Viewers", "multi", people, false, "col-lg-7 col-md-12"],
              ["descr", "Stage Description", "textarea", null, true, "col-12"],
            ]}
            values={item.form}
            setField={item.setField}
            errors={item.errors}
            disabled={item.busy}
            sizes={{ label: sizes.stageLabel, descr: sizes.stageDescr, seq: 3 }}
            idPrefix="epp-npd-stg"
          />
          <div className="text-muted small mt-2">
            {stage?.datesLocked
              ? "This stage has activities, so its dates can't be changed."
              : `Dates within the product's: ${showRange(record)}.`}
          </div>
          <div className="d-flex justify-content-center gap-2 mt-3 mb-4">
            <SaveButton type="submit" onClick={undefined} isSubmitting={item.busy}>
              {stage ? "Update Stage" : "Save Stage"}
            </SaveButton>
            <CancelButton onClick={() => item.open(null)} disabled={item.busy} />
          </div>
        </form>
      )}
      <SDLDataTable
        data={record.stages}
        columns={columns}
        dataKey="id"
        emptyMessage="No stages yet."
        tableStyle={{ width: "100%", minWidth: "900px" }}
        rowClassName={(s) => (s.id === item.openId ? "epp-ct-row-open" : "")}
      />
    </>
  );
};

export default NpdStages;
