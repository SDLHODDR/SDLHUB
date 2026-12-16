import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { getBmrTemplates, printBmrTemplate, saveBmrTemplate } from "../../../services/eppBmrTemplateService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok, withValue } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";

const EMPTY = { processId: "", descr: "", layout: "" };
const valuesOf = (r) => ({ processId: r.processId, descr: r.descr, layout: r.layout });
const FAILED = { failed: true, list: [], processes: [], layouts: [], site: "" };

/*
 * EPP > Production > Masters > BMR Template (old bmr_template_edit.php): the batch manufacturing record forms a BOM's
 * process mapping can use. Opens on an empty form that adds a template to the chosen company; the picker opens one to
 * change it, with its process's templates below. The navy toggle beside the picker lists every template. Print opens a
 * template's blank form. Cancel goes back to the empty form.
 */
const EppBmrTemplate = ({ entry }) => {
  const [data, setData] = useState(null); // getBmrTemplates response | FAILED
  const [selected, setSelected] = useState(""); // id of the open template, "" = new
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(""); // id being printed
  const [view, setView] = useState("form"); // form | table

  useEffect(() => {
    let live = true;
    getBmrTemplates()
      .then((res) => live && setData(ok(res, "Unable to load the BMR templates.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "BMR Template", fallback: "Unable to load the BMR templates." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = data?.list || [];
  const record = selected ? list.find((r) => r.id === selected) || null : null;
  const editable = Boolean(data && data.canEdit && !data.failed);

  // Older templates have no form recorded: they can be changed without choosing one.
  const needsLayout = !record || Boolean(record.layout);

  const open = (id) => {
    if (saving) return;
    const r = list.find((x) => x.id === id);
    setSelected(r ? id : "");
    setForm(r ? valuesOf(r) : EMPTY);
    setErrors({});
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (saving || !editable) return;
    const next = {};
    if (!form.processId) next.processId = "Please select the process.";
    if (!form.descr.trim()) next.descr = "Please enter the template description.";
    if (!form.layout && needsLayout) next.layout = "Please select the template.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (
      record &&
      record.layout !== form.layout &&
      !(await confirmAction(
        "Change the template's form?",
        `BOMs and work orders that use ${record.descr} are affected.`,
      ))
    )
      return;
    setSaving(true);
    try {
      const res = await saveBmrTemplate({ ...form, id: selected });
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: saved.list }));
      const r = saved.list.find((x) => x.id === saved.id);
      setSelected(r ? r.id : "");
      setForm(r ? valuesOf(r) : EMPTY);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Save BMR Template", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const print = async (id) => {
    if (printing) return;
    setPrinting(id);
    try {
      await printBmrTemplate(id);
    } catch (error) {
      handleError(error, { context: "Print BMR Template", fallback: "Unable to print the template." });
    } finally {
      setPrinting("");
    }
  };

  const openFromTable = (id) => {
    open(id);
    setView("form");
  };
  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (saving) return;
    if (view === "table") open("");
    setView(view === "table" ? "form" : "table");
  };

  const pageTitle = entry?.screen.name || "BMR Template";
  if (data === null) return <SDLPageLoader />;

  const company = record ? record.site : data.site;
  const ofProcess = record ? list.filter((r) => r.processId === record.processId) : [];
  const columns = [
    { field: "processName", header: "Process", sortable: true, className: "fw-semibold", style: { width: "20%" } },
    { field: "descr", header: "Template Description", sortable: true },
    {
      field: "layoutName",
      header: "Template",
      sortable: true,
      body: (r) => r.layoutName || "-",
      style: { width: "18%" },
    },
    { field: "site", header: "Company", sortable: true, body: (r) => r.site || "-", style: { width: "100px" } },
    {
      header: "Print",
      className: "text-center",
      alignHeader: "center",
      style: { width: "65px" },
      body: (r) => (
        <EditButton
          ariaLabel={
            r.canPrint
              ? "Print blank form"
              : r.layout
                ? "This form isn't available in SDL Hub yet"
                : "No form is recorded for this template"
          }
          iconClassName="ti ti-printer"
          disabled={!r.canPrint || Boolean(printing)}
          onClick={() => print(r.id)}
        />
      ),
    },
  ];
  const table = (rows) => (
    <EppRecordsTable
      rows={rows}
      columns={columns}
      openCode={view === "form" ? selected || null : null}
      onOpen={openFromTable}
      disabled={saving}
      view={!editable}
      changedWidth="18%"
    />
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
              {view === "table" ? `All Templates (${list.length})` : record ? record.descr : "New Template"}
              {view === "form" && company && <span className="text-muted fw-normal ms-2 small">Company {company}</span>}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton
                screen="bmr_template"
                code={selected}
                title={record?.descr || ""}
                disabled={data.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={selected}
                  options={list.map((r) => ({ value: r.id, label: r.site ? `${r.descr} (${r.site})` : r.descr }))}
                  onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                  placeholder={`Templates (${list.length})`}
                  isClearable={false}
                  isDisabled={saving || data.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={saving || data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && table(lastChangedFirst(list))}

          {view === "form" && (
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
              {record && !record.site && editable && data.site && (
                <div className="alert alert-warning py-2">
                  This template has no company, so BOMs don&apos;t offer it. Updating it here sets the company to{" "}
                  <b>{data.site}</b>.
                </div>
              )}
              {record && !record.layout && (
                <div className="alert alert-info py-2">
                  No form is recorded for this older template. You can update it without choosing one; choose a Template
                  only if you know it is the right form.
                </div>
              )}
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
                      withValue(data.processes, form.processId),
                      true,
                      "col-lg-4 col-md-6",
                    ],
                    // "formula": text kept as typed (plain text fields are shown in capitals).
                    ["descr", "Template Description", "formula", null, true, "col-lg-4 col-md-6"],
                    [
                      "layout",
                      "Template",
                      "select",
                      withValue(data.layouts, form.layout),
                      needsLayout,
                      "col-lg-4 col-md-6",
                    ],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={!editable || saving}
                  sizes={{ descr: data.maxDescr }}
                  idPrefix="epp-btp"
                />
                <div className="d-flex justify-content-center gap-2 mt-4">
                  {editable && (
                    <SaveButton type="submit" onClick={undefined} isSubmitting={saving}>
                      {record ? "Update" : "Save"}
                    </SaveButton>
                  )}
                  <CancelButton onClick={() => open("")} disabled={saving} />
                </div>
              </form>

              {record && (
                <>
                  <EppRecordsTitle>
                    {record.processName} Templates ({ofProcess.length})
                  </EppRecordsTitle>
                  {table(ofProcess)}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppBmrTemplate;
