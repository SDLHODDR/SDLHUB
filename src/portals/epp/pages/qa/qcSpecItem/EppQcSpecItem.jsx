import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  addQcSpecItemSpec,
  addQcSpecTables,
  deleteQcSpecItemSpec,
  getQcSpecItem,
  getQcSpecItems,
  saveQcSpecItem,
  searchNewQcSpecItems,
} from "../../../services/eppQcSpecItemService";
import EppSearchSelect from "../../item/EppSearchSelect";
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
import "../qualitySpec/qualitySpec.css";

const TITLE = "QC Item Specs";
const FAILED = { failed: true, list: [], sizes: {}, site: "" };
const SEQ_RE = /^\d{1,3}(\.\d{1,2})?$/;

const COLUMNS = [
  { field: "code", header: "Item Code", sortable: true, className: "fw-semibold", style: { width: "130px" } },
  { field: "descr", header: "Description", sortable: true },
  {
    field: "specs",
    header: "Tests",
    sortable: true,
    className: "text-end",
    alignHeader: "right",
    style: { width: "90px" },
  },
];

/* What is typed in the table: { specCode: { seq, expected } }; a test already typed keeps its values. */
const typedOf = (specs, prev = {}) =>
  Object.fromEntries(
    (specs || []).map((s) => [s.specCode, prev[s.specCode] || { seq: s.seq || "", expected: s.expected || "" }]),
  );

/*
 * EPP > QA > Masters > QC Item Specs (old qc_spec_item.php, "Item Specification"): the tests of an item for the chosen
 * company, which QC Order lists. Opens on an empty form that starts one for a company item with no tests yet (searched as
 * you type); the picker opens an item that has them. Add the tests of Authorized QC tables or one Authorized specification
 * (its expected result filled in), change the sequence and expected results, remove a test. Saved straight away: there is
 * no authorization task. The navy toggle lists the items, last changed first.
 */
const EppQcSpecItem = ({ entry }) => {
  const [data, setData] = useState(null); // getQcSpecItems response | FAILED
  const [cur, setCur] = useState(null); // getQcSpecItem response
  const [typed, setTyped] = useState({});
  const [add, setAdd] = useState({ tables: [], specCode: "", expected: "" });
  const [newItem, setNewItem] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | load | save | tables | spec | delete
  const [view, setView] = useState("form"); // form | table
  const seq = useRef(0);

  useEffect(() => {
    let live = true;
    getQcSpecItems()
      .then((res) => live && setData(ok(res, "Unable to load the QC item specifications.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the QC item specifications." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = useMemo(() => data?.list || [], [data]);
  const options = useMemo(() => list.map((r) => ({ value: r.code, label: `${r.code} - ${r.descr}` })), [list]);
  const sorted = useMemo(() => lastChangedFirst(list), [list]);
  const editable = Boolean(data?.canEdit && !data.failed);
  const item = cur?.item || null;
  const specs = cur?.specs || [];

  const show = (res, keepTyped = false) => {
    setCur(res);
    setTyped((prev) => typedOf(res.specs, keepTyped ? prev : {}));
    setAdd({ tables: [], specCode: "", expected: "" });
    setErrors({});
  };

  const open = async (code) => {
    const mine = ++seq.current;
    setNewItem(null);
    setErrors({});
    if (!code) {
      setCur(null);
      setTyped({});
      setBusy("");
      return;
    }
    setBusy("load");
    try {
      const res = ok(await getQcSpecItem(code), "Unable to load the item.");
      if (mine === seq.current) show(res);
    } catch (error) {
      if (mine === seq.current && !error?.cancelled)
        handleError(error, { context: TITLE, fallback: "Unable to load the item." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const run = async (what, call, fallback, keepTyped) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return;
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: next.list }));
      show(next, keepTyped);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const setRow = (code, name, value) => {
    setTyped((p) => ({ ...p, [code]: { ...p[code], [name]: value } }));
    setErrors((p) => ({ ...p, [`${name}.${code}`]: "" }));
  };

  const save = () => {
    if (busy || !editable) return;
    const next = {};
    for (const s of specs) {
      const t = typed[s.specCode] || {};
      if (!SEQ_RE.test(String(t.seq ?? "").trim()))
        next[`seq.${s.specCode}`] = `Please enter the sequence of ${s.specCode} (up to 3 digits and 2 decimals).`;
      if (!String(t.expected ?? "").trim())
        next[`expected.${s.specCode}`] = `Please enter the expected result of ${s.specCode}.`;
    }
    setErrors(next);
    const first = Object.values(next)[0];
    if (first) return notifyError(first);
    const rows = specs.map((s) => ({
      specCode: s.specCode,
      seq: String(typed[s.specCode]?.seq ?? "").trim(),
      expected: typed[s.specCode]?.expected ?? "",
    }));
    run("save", () => saveQcSpecItem(item.code, rows), "Unable to save the tests.", false);
  };

  const addTables = () => {
    if (!add.tables.length) return setErrors((p) => ({ ...p, tables: "Please select the QC tables." }));
    run("tables", () => addQcSpecTables(item.code, add.tables), "Unable to add the QC tables.", true);
  };

  const addSpec = () => {
    const next = {};
    if (!add.specCode) next.specCode = "Please select the specification.";
    if (!add.expected.trim()) next.expected = "Please enter the expected result.";
    setErrors((p) => ({ ...p, ...next }));
    if (Object.keys(next).length) return;
    run(
      "spec",
      () => addQcSpecItemSpec(item.code, add.specCode, add.expected),
      "Unable to add the specification.",
      true,
    );
  };

  const remove = async (s) => {
    if (!(await confirmAction("Remove test?", `${s.specCode}${s.descr ? ` - ${s.descr}` : ""} from ${item.code}`)))
      return;
    run("delete", () => deleteQcSpecItemSpec(item.code, s.specCode), "Unable to remove the test.", true);
  };

  const openFromTable = (code) => {
    open(code);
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
  const maxExp = data.sizes?.expected || 1000;
  const fromList = item ? list.find((r) => r.code === item.code) : null;

  const columns = [
    {
      field: "seq",
      header: "Seq",
      style: { width: "100px" },
      body: (s) =>
        editable ? (
          <input
            type="text"
            inputMode="decimal"
            className={`form-control text-end${s.seqError ? " is-invalid" : ""}`}
            aria-label={`Sequence of ${s.specCode}`}
            value={s.typedSeq}
            maxLength={6}
            disabled={s.locked}
            onChange={(e) => setRow(s.specCode, "seq", e.target.value.replace(/[^\d.]/g, ""))}
          />
        ) : (
          s.seq || "-"
        ),
    },
    {
      field: "specCode",
      header: "Specification",
      className: "epp-qsp-wrap",
      style: { width: "30%" },
      body: (s) => `${s.specCode}${s.descr ? ` - ${s.descr}` : ""}`,
    },
    {
      field: "expected",
      header: "Expected Result",
      className: "epp-qsp-wrap",
      body: (s) =>
        editable ? (
          <textarea
            rows={2}
            className={`form-control${s.expError ? " is-invalid" : ""}`}
            aria-label={`Expected result of ${s.specCode}`}
            value={s.typedExp}
            maxLength={maxExp}
            disabled={s.locked}
            onChange={(e) => setRow(s.specCode, "expected", e.target.value)}
          />
        ) : (
          s.expected || "-"
        ),
    },
  ];
  if (editable) {
    columns.push({
      field: "del",
      header: "",
      className: "text-center",
      style: { width: "70px" },
      body: (s) => <DeleteButton ariaLabel={`Remove ${s.specCode}`} onClick={() => remove(s)} disabled={s.locked} />,
    });
  }

  const specOpt = (cur?.specOpts || []).find((o) => o.value === add.specCode);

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
                ? `All Items with Tests (${list.length})`
                : item
                  ? `${item.code} - ${item.descr}`
                  : "New Item Specification"}
              {data.site && <span className="text-muted fw-normal ms-2 small">Company {data.site}</span>}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton
                screen="qc_spec_item"
                code={item?.code || ""}
                title={item ? `${item.code} - ${item.descr}` : ""}
                disabled={data.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={item && fromList ? item.code : ""}
                  options={options}
                  onChange={(next) => next && (next !== item?.code || view === "table") && openFromTable(next)}
                  placeholder={`Items (${list.length})`}
                  isClearable={false}
                  isDisabled={Boolean(busy) || data.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={sorted}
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
              {busy && busy !== "load" && <SDLPageLoader />}
              {!item && (
                <div className="row g-3 mb-3">
                  <div className="col-lg-6 col-md-12">
                    <label className="form-label">
                      Item <span className="text-danger">*</span>
                    </label>
                    <EppSearchSelect
                      value={newItem?.value || ""}
                      current={newItem}
                      search={searchNewQcSpecItems}
                      onChange={(value, option) => {
                        setNewItem(value ? option : null);
                        if (value) open(value).then(() => setNewItem(null));
                      }}
                      placeholder="Type the item code or name (items with no tests yet)"
                      isDisabled={!editable || Boolean(busy)}
                    />
                    <div className="form-text">Or pick an item that has tests from the list above.</div>
                  </div>
                </div>
              )}
              {busy === "load" && <SDLPageLoader />}

              {item && (
                <>
                  {item.changedOn && (
                    <div className="epp-ct-changed">
                      <i className="ti ti-history" /> Last changed on <b>{item.changedOn}</b>
                      {item.changedBy && (
                        <>
                          {" "}
                          by <b>{item.changedBy}</b>
                        </>
                      )}
                    </div>
                  )}
                  {!item.hasHeader && specs.length > 0 && (
                    <div className="alert alert-warning py-2">
                      QC Order doesn&apos;t show these tests yet: the item has no QC item specification header. Saving
                      adds it.
                    </div>
                  )}

                  {editable && (
                    <div className="row g-3 align-items-end mb-3">
                      <div className="col-lg-5 col-md-12">
                        <div className="d-flex gap-2 align-items-end">
                          <div className="flex-grow-1">
                            <VendorGrid
                              fields={[["tables", "QC Tables", "multi", cur.tableOpts || [], false, "col-12"]]}
                              values={add}
                              setField={(_, v) => {
                                setAdd((p) => ({ ...p, tables: v || [] }));
                                setErrors((p) => ({ ...p, tables: "" }));
                              }}
                              errors={errors}
                              disabled={locked}
                              idPrefix="epp-qsi"
                            />
                          </div>
                          <button type="button" className="btn btn-primary" onClick={addTables} disabled={locked}>
                            <i className="ti ti-plus me-1" />
                            {busy === "tables" ? "Adding..." : "Add"}
                          </button>
                        </div>
                      </div>
                      <div className="col-lg-7 col-md-12">
                        <div className="d-flex gap-2 align-items-end">
                          <div style={{ width: "38%" }}>
                            <label className="form-label">Specification</label>
                            <SDLReactSelect
                              hasError={Boolean(errors.specCode)}
                              value={add.specCode}
                              options={cur.specOpts || []}
                              onChange={(v, o) => {
                                setAdd((p) => ({ ...p, specCode: v || "", expected: v ? o?.expected || "" : "" }));
                                setErrors((p) => ({ ...p, specCode: "", expected: "" }));
                              }}
                              isDisabled={locked}
                            />
                          </div>
                          <div className="flex-grow-1">
                            <label className="form-label" htmlFor="epp-qsi-expected">
                              Expected Result
                            </label>
                            <input
                              id="epp-qsi-expected"
                              type="text"
                              className={`form-control${errors.expected ? " is-invalid" : ""}`}
                              value={add.expected}
                              maxLength={maxExp}
                              disabled={locked || !specOpt}
                              onChange={(e) => {
                                const v = e.target.value;
                                setAdd((p) => ({ ...p, expected: v }));
                                setErrors((p) => ({ ...p, expected: "" }));
                              }}
                            />
                          </div>
                          <button type="button" className="btn btn-primary" onClick={addSpec} disabled={locked}>
                            <i className="ti ti-plus me-1" />
                            {busy === "spec" ? "Adding..." : "Add"}
                          </button>
                        </div>
                        {(errors.specCode || errors.expected) && (
                          <div className="text-danger small mt-1">{errors.specCode || errors.expected}</div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-flask" /> Tests
                      <span className="epp-mst-count">{specs.length}</span>
                    </h6>
                  </div>
                  {errors.rows && <div className="text-danger small mb-2">{errors.rows}</div>}
                  <SDLDataTable
                    data={specs.map((s) => ({
                      ...s,
                      // On the rows, so the table redraws them as they change.
                      typedSeq: typed[s.specCode]?.seq ?? "",
                      typedExp: typed[s.specCode]?.expected ?? "",
                      seqError: Boolean(errors[`seq.${s.specCode}`]),
                      expError: Boolean(errors[`expected.${s.specCode}`]),
                      locked,
                    }))}
                    columns={columns}
                    dataKey="specCode"
                    paginator={false}
                    tableStyle={{ width: "100%" }}
                    emptyMessage="No tests yet. Add the QC tables or a specification above."
                  />
                </>
              )}

              <div className="d-flex justify-content-center gap-2 mt-4">
                {editable && item && specs.length > 0 && (
                  <SaveButton onClick={save} isSubmitting={busy === "save"} disabled={Boolean(busy)} />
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

export default EppQcSpecItem;
