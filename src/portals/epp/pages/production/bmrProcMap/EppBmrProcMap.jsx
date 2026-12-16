import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { getBmrProcMap, saveBmrProcMap } from "../../../services/eppBmrProcMapService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";

const EMPTY = { processId: "", typeIds: [] };
const FAILED = { failed: true, list: [], types: [] };
const formOf = (process) => (process ? { processId: process.code, typeIds: process.types.map((t) => t.id) } : EMPTY);
const namesOf = (process) => process.types.map((t) => t.name).join(", ");

const ALL_COLUMNS = [
  { field: "label", header: "Process", sortable: true, className: "fw-semibold", style: { width: "20%" } },
  {
    field: "typeNames",
    header: "Machine Types",
    style: { width: "52%" },
    body: (r) => r.typeNames || <span className="text-muted">Not mapped</span>,
  },
];
const TYPE_COLUMNS = [
  { header: "#", body: (_, { rowIndex }) => rowIndex + 1, className: "text-center", style: { width: "50px" } },
  { field: "name", header: "Machine Type", sortable: true },
  { field: "changedOn", header: "Changed On", body: (r) => r.changedOn || "-", className: "text-nowrap" },
  { field: "changedBy", header: "Changed By", body: (r) => r.changedBy || "-" },
];

/*
 * EPP > Production > Masters > BMR Machine Process Map (old bmr_machine_process_edit.php): the machine types each BMR
 * process can run on; work orders offer a process the machines of these types. The process is picked in the form (as
 * before), which fills its machine types and lists the saved ones below. The navy toggle lists every process, mapped or
 * not, last changed first, with an Update button. Cancel goes back to the empty form.
 */
const EppBmrProcMap = ({ entry }) => {
  const [data, setData] = useState(null); // getBmrProcMap response | FAILED
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("form"); // form | table

  useEffect(() => {
    let live = true;
    getBmrProcMap()
      .then((res) => live && setData(ok(res, "Unable to load the process map.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "BMR Machine Process Map", fallback: "Unable to load the process map." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = data?.list || [];
  const process = list.find((p) => p.code === form.processId) || null;
  const editable = Boolean(data && data.canEdit && !data.failed);

  const open = (code) => {
    if (saving) return;
    setForm(formOf(list.find((p) => p.code === code)));
    setErrors({});
  };

  const setField = (name, value) => {
    if (name === "processId") {
      open(value);
      return;
    }
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (saving || !editable) return;
    const next = {};
    if (!process) next.processId = "Please select the process.";
    // Nothing chosen is only valid to remove an existing mapping.
    if (!form.typeIds.length && !process?.types.length) next.typeIds = "Please select the machine types.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (
      !form.typeIds.length &&
      !(await confirmAction(
        "Remove the mapping?",
        `${process.label} will have no machine types, so work orders won't offer it any machine.`,
      ))
    )
      return;
    setSaving(true);
    try {
      const res = await saveBmrProcMap(form);
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: saved.list }));
      setForm(formOf(saved.list.find((p) => p.code === form.processId)));
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Save BMR Machine Process Map", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (saving) return;
    if (view === "table") open("");
    setView(view === "table" ? "form" : "table");
  };
  const openFromTable = (code) => {
    open(code);
    setView("form");
  };

  const pageTitle = entry?.screen.name || "BMR Machine Process Map";
  if (data === null) return <SDLPageLoader />;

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
              {view === "table" ? `All Processes (${list.length})` : process?.label || "Process - Machine Mapping"}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              {/* All changes: the rows are logged by their own ID, not by process. */}
              <EppChangeLogButton screen="bmr_proc_map" code="" disabled={data.failed} />
              <EppViewToggle view={view} onToggle={toggleView} disabled={saving || data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={lastChangedFirst(list).map((p) => ({ ...p, typeNames: namesOf(p) }))}
              changedWidth="20%"
              columns={ALL_COLUMNS}
              onOpen={openFromTable}
              disabled={saving}
              view={!editable}
            />
          )}

          {view === "form" && (
            <>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  save();
                }}
              >
                <VendorGrid
                  fields={[
                    [
                      "processId",
                      "Process",
                      "select",
                      list.map((p) => ({ value: p.code, label: p.label })),
                      true,
                      "col-lg-4 col-md-5",
                      { disabled: saving || data.failed },
                    ],
                    [
                      "typeIds",
                      "Machine Type",
                      "multi",
                      data.types,
                      true,
                      "col-lg-8 col-md-7",
                      { disabled: !editable || !process },
                    ],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={saving}
                  idPrefix="epp-bpm"
                />
                <div className="d-flex justify-content-center gap-2 mt-4">
                  {editable && <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />}
                  <CancelButton onClick={() => open("")} disabled={saving} />
                </div>
              </form>

              {process && (
                <>
                  <EppRecordsTitle>
                    Saved Machine Types of {process.label} ({process.types.length})
                  </EppRecordsTitle>
                  <SDLDataTable
                    data={process.types}
                    columns={TYPE_COLUMNS}
                    dataKey="id"
                    emptyMessage="No machine types mapped to this process."
                    removableSort
                    tableStyle={{ width: "100%", minWidth: 0 }}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppBmrProcMap;
