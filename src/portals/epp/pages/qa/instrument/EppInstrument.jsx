import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  deleteInstrument,
  getInstrument,
  getInstruments,
  saveInstrument,
} from "../../../services/eppInstrumentService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Instrument";
const FAILED = { failed: true, list: [], sizes: {}, site: "" };
const EMPTY = {
  id: "",
  code: "",
  descr: "",
  make: "",
  freq: "",
  sop: "",
  asset: "",
  calLabel: "",
  maintLabel: "",
  cal: [],
  maint: [],
};
const KINDS = [
  ["cal", "Calibration", "ti-adjustments"],
  ["maint", "Maintenance", "ti-tool"],
];

const num = (field, header, width) => ({
  field,
  header,
  sortable: true,
  className: "text-end",
  alignHeader: "right",
  style: { width },
});
const COLUMNS = [
  { field: "insCode", header: "Code", sortable: true, className: "fw-semibold", style: { width: "110px" } },
  { field: "descr", header: "Description", sortable: true },
  { field: "make", header: "Make / Model", sortable: true, body: (r) => r.make || "-", style: { width: "16%" } },
  num("freq", "Frequency (Days)", "110px"),
  num("cal", "Calibration Params", "110px"),
  num("maint", "Maintenance Params", "120px"),
  num("tests", "Tests", "70px"),
];

const formOf = (ins) => (ins ? { ...EMPTY, ...ins, cal: [...(ins.cal || [])], maint: [...(ins.maint || [])] } : EMPTY);

/*
 * EPP > QA > Maintenance > Instrument (menu instrument.php; the old EPP has no page, only the Instrument Test report that
 * reads these tables): the company's QC instruments with the parameters their calibration and maintenance tests record,
 * each list under its own heading. Opens on an empty form for a new instrument; the picker opens one. Saved straight
 * away: there is no authorization task. An instrument can be deleted until it has a test. The navy toggle lists them,
 * last changed first.
 */
const EppInstrument = ({ entry }) => {
  const [data, setData] = useState(null); // getInstruments response | FAILED
  const [form, setForm] = useState(EMPTY);
  const [loaded, setLoaded] = useState(null); // the open instrument as loaded, or null for a new one
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | load | save | delete
  const [view, setView] = useState("form"); // form | table
  const seq = useRef(0);

  useEffect(() => {
    let live = true;
    getInstruments()
      .then((res) => live && setData(ok(res, "Unable to load the instruments.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the instruments." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = useMemo(() => data?.list || [], [data]);
  const options = useMemo(() => list.map((r) => ({ value: r.id, label: `${r.code} - ${r.descr}` })), [list]);
  const rows = useMemo(() => lastChangedFirst(list.map((r) => ({ ...r, code: r.id, insCode: r.code }))), [list]);
  const editable = Boolean(data?.canEdit && !data.failed);

  const show = (ins) => {
    setLoaded(ins || null);
    setForm(formOf(ins));
    setErrors({});
  };

  const open = async (id) => {
    const mine = ++seq.current;
    setErrors({});
    if (!id) {
      show(null);
      setBusy("");
      return;
    }
    setBusy("load");
    try {
      const res = ok(await getInstrument(id), "Unable to load the instrument.");
      if (mine === seq.current) show(res.instrument);
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to load the instrument." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return;
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: next.list }));
      show(next.instrument);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };
  const setParam = (kind, i, value) => {
    setForm((p) => ({ ...p, [kind]: p[kind].map((v, j) => (j === i ? value : v)) }));
    setErrors((p) => ({ ...p, [`${kind}.${i}`]: "", [kind]: "" }));
  };
  const addParam = (kind) => {
    setForm((p) => ({ ...p, [kind]: [...p[kind], ""] }));
    setErrors((p) => ({ ...p, [kind]: "" }));
  };
  // Errors of the later rows move up with them.
  const removeParam = (kind, i) => {
    setForm((p) => ({ ...p, [kind]: p[kind].filter((_, j) => j !== i) }));
    setErrors((p) => {
      const next = { ...p, [kind]: "" };
      Object.keys(p)
        .filter((k) => k.startsWith(`${kind}.`))
        .forEach((k) => delete next[k]);
      Object.entries(p).forEach(([k, v]) => {
        const n = k.startsWith(`${kind}.`) ? Number(k.slice(kind.length + 1)) : -1;
        if (n > i) next[`${kind}.${n - 1}`] = v;
        else if (n >= 0 && n < i) next[k] = v;
      });
      return next;
    });
  };

  const save = () => {
    if (busy || !editable) return;
    const next = {};
    const need = [
      ["code", "code"],
      ["descr", "description"],
      ["sop", "SOP reference"],
      ["asset", "asset reference"],
    ];
    need.forEach(([k, label]) => {
      if (!String(form[k] ?? "").trim()) next[k] = `Please enter the ${label}.`;
    });
    if (!/^\d+$/.test(String(form.freq ?? "").trim()) || Number(form.freq) < 1)
      next.freq = "Please enter the frequency in days (a whole number from 1).";
    KINDS.forEach(([kind, word]) => {
      const seen = [];
      form[kind].forEach((p, i) => {
        const t = p.trim().toUpperCase();
        if (!t) next[`${kind}.${i}`] = `Please enter ${i + 1}. ${word.toLowerCase()} parameter, or remove it.`;
        else if (seen.includes(t))
          next[`${kind}.${i}`] = `${p.trim()} is already ${seen.indexOf(t) + 1}. ${word.toLowerCase()} parameter.`;
        seen.push(t);
      });
      if (form[kind].length && !String(form[`${kind}Label`] ?? "").trim())
        next[`${kind}Label`] = `Please enter the ${word.toLowerCase()} heading (shown over its parameters).`;
    });
    setErrors(next);
    const first = Object.values(next)[0];
    if (first) return notifyError(first);
    run("save", () => saveInstrument({ ...form, id: loaded?.id || "" }), "Unable to save the instrument.");
  };

  const remove = async () => {
    if (!loaded || busy) return;
    if (!(await confirmAction("Delete instrument?", `${loaded.code} - ${loaded.descr}`))) return;
    run("delete", () => deleteInstrument(loaded.id), "Unable to delete the instrument.");
  };

  const openFromTable = (id) => {
    open(id);
    setView("form");
  };
  const toggleView = () => {
    if (busy) return;
    if (view === "table") open("");
    setView(view === "table" ? "form" : "table");
  };

  if (data === null) return <SDLPageLoader />;
  const pageTitle = entry?.screen.name || TITLE;
  const locked = !editable || Boolean(busy);
  const sizes = data.sizes || {};
  const maxParams = sizes.params || 99;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "QA" },
            { text: entry?.menu.name || "Maintenance" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All Instruments (${list.length})`
                : loaded
                  ? `${loaded.code} - ${loaded.descr}`
                  : "New Instrument"}
              {data.site && <span className="text-muted fw-normal ms-2 small">Company {data.site}</span>}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton
                screen="instrument"
                code={loaded?.id || ""}
                title={loaded ? `${loaded.code} - ${loaded.descr}` : ""}
                disabled={data.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={loaded?.id || ""}
                  options={options}
                  onChange={(next) => next && (next !== loaded?.id || view === "table") && openFromTable(next)}
                  placeholder={`Instruments (${list.length})`}
                  isClearable={false}
                  isDisabled={Boolean(busy) || data.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={rows}
              columns={COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={openFromTable}
              disabled={Boolean(busy)}
              view={!data.canEdit}
            />
          )}

          {view === "form" && (
            <>
              {busy && <SDLPageLoader />}
              {loaded?.changedOn && (
                <div className="epp-ct-changed">
                  <i className="ti ti-history" /> Last changed on <b>{loaded.changedOn}</b>
                  {loaded.changedBy && (
                    <>
                      {" "}
                      by <b>{loaded.changedBy}</b>
                    </>
                  )}
                </div>
              )}

              <VendorGrid
                fields={[
                  ["code", "Code", "text", null, true, "col-lg-2 col-md-4"],
                  ["descr", "Description", "formula", null, true, "col-lg-6 col-md-8"],
                  ["make", "Make / Model", "formula", null, false, "col-lg-4 col-md-6"],
                  ["freq", "Frequency (Days)", "number", null, true, "col-lg-2 col-md-6"],
                  ["sop", "SOP Ref.", "formula", null, true, "col-lg-5 col-md-6"],
                  ["asset", "Asset Ref.", "formula", null, true, "col-lg-5 col-md-6"],
                ]}
                values={form}
                setField={(name, v) => setField(name, name === "freq" ? String(v ?? "").replace(/\D/g, "") : v)}
                errors={errors}
                disabled={locked}
                sizes={{ ...sizes, freq: sizes.freq || 5 }}
                idPrefix="epp-ins"
              />

              <div className="row g-4 mt-1">
                {KINDS.map(([kind, word, icon]) => (
                  <div className="col-lg-6 col-md-12" key={kind}>
                    <div className="epp-enq-section">
                      <h6>
                        <i className={`ti ${icon}`} /> {word} Parameters
                        <span className="epp-mst-count">{form[kind].length}</span>
                      </h6>
                    </div>
                    <VendorGrid
                      fields={[[`${kind}Label`, `${word} Heading`, "formula", null, form[kind].length > 0, "col-12"]]}
                      values={form}
                      setField={setField}
                      errors={errors}
                      disabled={locked}
                      sizes={sizes}
                      idPrefix="epp-ins"
                    />
                    {form[kind].map((p, i) => {
                      const err = errors[`${kind}.${i}`];
                      return (
                        <div key={`${kind}-${i}`} className="mt-2">
                          <div className="d-flex gap-2 align-items-center">
                            <span className="text-muted text-end flex-shrink-0" style={{ width: "28px" }}>
                              {i + 1}.
                            </span>
                            <input
                              type="text"
                              className={`form-control${err ? " is-invalid" : ""}`}
                              aria-label={`${word} parameter ${i + 1}`}
                              value={p}
                              maxLength={sizes[kind] || 100}
                              disabled={locked}
                              onChange={(e) => setParam(kind, i, e.target.value)}
                            />
                            {editable && (
                              <DeleteButton
                                ariaLabel={`Remove ${word.toLowerCase()} parameter ${i + 1}`}
                                onClick={() => removeParam(kind, i)}
                                disabled={locked}
                              />
                            )}
                          </div>
                          {err && (
                            <div className="text-danger small mt-1" style={{ marginLeft: "36px" }}>
                              {err}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {!form[kind].length && (
                      <div className="text-muted small mt-2">No {word.toLowerCase()} parameters.</div>
                    )}
                    {errors[kind] && <div className="text-danger small mt-1">{errors[kind]}</div>}
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm mt-2"
                        onClick={() => addParam(kind)}
                        disabled={locked || form[kind].length >= maxParams}
                      >
                        <i className="ti ti-plus me-1" />
                        Add Parameter
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {loaded?.tests > 0 && (
                <div className="text-muted small mt-3">
                  {loaded.tests} calibration / maintenance test(s) recorded: the instrument can&apos;t be deleted.
                </div>
              )}

              <div className="d-flex justify-content-center gap-2 mt-4">
                {editable && <SaveButton onClick={save} isSubmitting={busy === "save"} disabled={Boolean(busy)} />}
                {editable && loaded && !loaded.tests && (
                  <button type="button" className="btn btn-danger" onClick={remove} disabled={Boolean(busy)}>
                    <i className="ti ti-trash me-1" />
                    {busy === "delete" ? "Deleting..." : "Delete"}
                  </button>
                )}
                <CancelButton onClick={() => open("")} disabled={busy === "save"} />
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppInstrument;
