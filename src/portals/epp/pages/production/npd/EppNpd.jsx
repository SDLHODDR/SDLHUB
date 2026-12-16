import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { getNpd, getNpdSetup, npdAction, saveNpd } from "../../../services/eppNpdService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppTabs from "../../../components/common/EppTabs";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";
import { ok, withValue } from "../../outward/outwardUtils";
import NpdFields from "./NpdFields";
import NpdStages from "./NpdStages";
import NpdActivities from "./NpdActivities";
import NpdSummary from "./NpdSummary";
import { commonErrors, npdStatus, showRange, withPeople } from "./npdUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "./eppNpd.css";

const EMPTY = { label: "", finent: "", start: "", end: "", owner: "", viewers: [], descr: "" };
const valuesOf = (r) => ({
  label: r.label,
  finent: r.finent,
  start: r.start,
  end: r.end,
  owner: r.owner,
  viewers: r.viewers,
  descr: r.descr,
});
const FAILED = { failed: true, list: [], finents: [], employees: [], sizes: {} };

const COLUMNS = [
  { field: "id", header: "NPD", sortable: true, className: "text-center", style: { width: "65px" } },
  { field: "label", header: "Product", sortable: true, className: "fw-semibold" },
  {
    field: "start",
    header: "Start Date",
    sortable: true,
    body: (r) => showDate(r.start),
    className: "text-nowrap",
    style: { width: "110px" },
  },
  {
    field: "end",
    header: "End Date",
    sortable: true,
    body: (r) => showDate(r.end),
    className: "text-nowrap",
    style: { width: "110px" },
  },
  { field: "ownerName", header: "Owner", sortable: true, body: (r) => r.ownerName || "-", style: { width: "16%" } },
  {
    field: "stages",
    header: "Stages",
    className: "text-center",
    alignHeader: "center",
    style: { width: "70px" },
  },
  {
    field: "status",
    header: "Status",
    sortable: true,
    body: (r) => <Badge {...npdStatus(r.status)} />,
    style: { width: "105px" },
  },
];

/*
 * EPP > Production > Masters > NPD (old npd.php): a new product's plan. Opens on an empty product form; the picker (or
 * the table) opens an NPD, with its stages, the activities of the stage chosen on the Stages tab, and a summary of the
 * progress. Publish gives every activity owner a task. Cancel goes back to the empty form.
 */
const EppNpd = ({ entry }) => {
  const [data, setData] = useState(null); // getNpdSetup response | FAILED
  const [record, setRecord] = useState(null); // the open NPD, null = new
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // load | save | publish
  const [view, setView] = useState("form"); // form | table
  const [tab, setTab] = useState("setup"); // setup | stages | activities | summary
  const [stageId, setStageId] = useState(""); // the stage whose activities are open
  const formRef = useRef(null);

  useEffect(() => {
    let live = true;
    getNpdSetup()
      .then((res) => live && setData(ok(res, "Unable to load the NPDs.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "NPD", fallback: "Unable to load the NPDs." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const clear = () => {
    setRecord(null);
    setForm(EMPTY);
    setErrors({});
    setTab("setup");
    setStageId("");
  };

  const show = (next) => {
    setRecord(next);
    setForm(valuesOf(next));
    setErrors({});
  };

  const open = async (id) => {
    if (busy) return;
    setBusy("load");
    try {
      const next = ok(await getNpd(id), "Unable to load the NPD.");
      clear();
      show(next);
      setView("form");
    } catch (error) {
      handleError(error, { context: "NPD", fallback: "Unable to load the NPD." });
    } finally {
      setBusy("");
    }
  };

  const reloadList = () =>
    getNpdSetup()
      .then((res) => res?.status && setData(res.data))
      .catch(() => {}); // only the list's stage counts and status: the next load shows them

  // After a stage, activity or progress save: the product form may hold unsaved changes, so it is left alone, except
  // for the dates, fixed once there is a stage.
  const onRecord = (next) => {
    setRecord(next);
    if (next.datesLocked) setForm((p) => ({ ...p, start: next.start, end: next.end }));
    reloadList();
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (busy) return;
    const e = commonErrors(form, "product");
    if (!form.finent) e.finent = "Please select the financial entity.";
    if (!form.owner) e.owner = "Please select the NPD owner.";
    if (!form.viewers.length) e.viewers = "Please select the NPD viewers.";
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setBusy("save");
    try {
      const res = await saveNpd({ ...form, kind: "setup", id: record?.id || "" });
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: saved.list }));
      show(saved.record);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else handleError(error, { context: "Save NPD", fallback: "Unable to save." });
    } finally {
      setBusy("");
    }
  };

  const publish = async () => {
    if (
      busy ||
      !(await confirmAction(
        "Publish this NPD?",
        `${record.label} becomes In Progress and every activity owner gets a task. Its stages and activities can't be removed afterwards.`,
      ))
    )
      return;
    setBusy("publish");
    try {
      const res = await npdAction(record.id, "publish");
      const saved = ok(res, "Unable to publish.");
      notifySuccess(res.message);
      onRecord(saved.record);
    } catch (error) {
      handleError(error, { context: "Publish NPD", fallback: "Unable to publish." });
    } finally {
      setBusy("");
    }
  };

  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (busy) return;
    if (view === "table") clear();
    setView(view === "table" ? "form" : "table");
  };

  const pageTitle = entry?.screen.name || "NPD";
  if (data === null) return <SDLPageLoader />;

  const stage = record?.stages.find((s) => s.id === stageId) || null;
  const openTab = tab === "activities" && !stage ? "stages" : tab;
  const locked = Boolean(record?.datesLocked);
  const closed = record?.status === "C";
  const people = withPeople(data.employees, record ? [record.owner, ...record.viewers] : [], record?.people);

  const setupForm = (
    <form
      noValidate
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <NpdFields
        fields={[
          ["label", "Product Label", "text", null, true, "col-lg-5 col-md-6"],
          [
            "finent",
            "Financial Entity",
            "select",
            withValue(data.finents, record?.finent || ""),
            true,
            "col-lg-3 col-md-6",
          ],
          ["start", "Expected Start Date", "date", null, true, "col-lg-2 col-md-6", { disabled: locked }],
          [
            "end",
            "Expected End Date",
            "date",
            null,
            true,
            "col-lg-2 col-md-6",
            { disabled: locked, min: form.start || undefined },
          ],
          ["owner", "NPD Owner", "select", people, true, "col-lg-5 col-md-6"],
          ["viewers", "NPD Viewers", "multi", people, true, "col-lg-7 col-md-6"],
          ["descr", "Product Description", "textarea", null, true, "col-12"],
        ]}
        values={form}
        setField={setField}
        errors={errors}
        disabled={Boolean(busy) || closed || data.failed}
        sizes={{ label: data.sizes.label, descr: data.sizes.descr }}
        idPrefix="epp-npd"
      />
      {locked && <div className="text-muted small mt-2">This NPD has stages, so its dates can&apos;t be changed.</div>}
      <div className="d-flex justify-content-center gap-2 mt-4">
        {!closed && !data.failed && (
          <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} disabled={Boolean(busy)}>
            {record ? "Update" : "Save"}
          </SaveButton>
        )}
        <CancelButton onClick={clear} disabled={Boolean(busy)} />
      </div>
    </form>
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Production" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All NPDs (${data.list.length})`
                : record
                  ? `${record.id} - ${record.label}`
                  : "New NPD"}
              {view === "form" && record && (
                <span className="ms-2 fs-13">
                  <Badge {...npdStatus(record.status)} />
                </span>
              )}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              {view === "form" && record?.canPublish && (
                <button type="button" className="btn btn-primary" onClick={publish} disabled={Boolean(busy)}>
                  {busy === "publish" ? "Processing..." : "Publish"}
                </button>
              )}
              <EppChangeLogButton
                screen="npd"
                code={view === "form" ? record?.id || "" : ""}
                title={view === "form" ? record?.label || "" : ""}
                disabled={data.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={view === "form" ? record?.id || "" : ""}
                  options={data.list.map((r) => ({ value: r.id, label: `${r.id} - ${r.label} (${showRange(r)})` }))}
                  onChange={(next) => next && (next !== record?.id || view === "table") && open(next)}
                  placeholder={`NPDs (${data.list.length})`}
                  isClearable={false}
                  isDisabled={Boolean(busy) || data.failed}
                  isLoading={busy === "load"}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
            </div>
          </div>

          {(busy === "load" || busy === "publish") && (
            <SDLPageLoader label={busy === "load" ? "Loading NPD" : "Publishing NPD"} />
          )}

          {busy !== "load" && view === "table" && !data.failed && (
            <EppRecordsTable
              rows={lastChangedFirst(data.list)}
              columns={COLUMNS}
              onOpen={open}
              disabled={Boolean(busy)}
              changedWidth="17%"
            />
          )}

          {busy !== "load" && view === "form" && (
            <>
              {record?.changedOn && (
                <div className="epp-ct-changed">
                  <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                  {record.changedBy && (
                    <>
                      {" "}
                      by <b>{record.changedBy}</b>
                    </>
                  )}
                </div>
              )}
              <EppTabs
                tabs={[
                  { key: "setup", label: "Product Setup" },
                  { key: "stages", label: "Stages", count: record?.stages.length, disabled: !record },
                  { key: "activities", label: "Activities", count: stage?.activities.length, disabled: !stage },
                  { key: "summary", label: "Summary", disabled: !record },
                ]}
                active={openTab}
                onChange={setTab}
              >
                {openTab === "setup" && setupForm}
                {openTab === "stages" && record && (
                  <NpdStages
                    key={record.id}
                    record={record}
                    employees={data.employees}
                    sizes={data.sizes}
                    onRecord={onRecord}
                    onActivities={(id) => {
                      setStageId(id);
                      setTab("activities");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                )}
                {openTab === "activities" && (
                  <NpdActivities
                    key={stage.id}
                    record={record}
                    stage={stage}
                    employees={data.employees}
                    sizes={data.sizes}
                    onRecord={onRecord}
                  />
                )}
                {openTab === "summary" && record && <NpdSummary key={record.id} record={record} onRecord={onRecord} />}
              </EppTabs>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppNpd;
