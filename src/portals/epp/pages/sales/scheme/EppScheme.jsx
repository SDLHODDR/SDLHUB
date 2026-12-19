import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import {
  deleteSchemeItem,
  getScheme,
  getSchemeSeriesItems,
  saveScheme,
  saveSchemeItem,
  sendScheme,
} from "../../../services/eppSchemeService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";

const TITLE = "Scheme";
const EMPTY = { code: "", descr: "", base: "N", from: "", upto: "", sites: [] };
const EMPTY_ITEM = { id: "", series: "", itemCode: "", qty: "", nature: "", from: "", upto: "" };
const NATURES = [
  { value: "C", label: "Chargeable" },
  { value: "F", label: "Free" },
];
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };
const FAILED = { failed: true, list: [], sizes: {}, siteOpts: [], seriesOpts: [] };

const COLUMNS = [
  { field: "code", header: "Scheme Code", sortable: true, className: "fw-semibold", style: { width: "120px" } },
  { field: "descr", header: "Description", sortable: true },
  { field: "fromText", header: "Effective From", sortable: true, sortField: "from", style: { width: "125px" } },
  {
    field: "uptoText",
    header: "Valid Upto",
    sortable: true,
    sortField: "upto",
    style: { width: "115px" },
    body: (r) => <span className={r.ended ? "text-danger" : ""}>{r.uptoText || "-"}</span>,
  },
  {
    field: "items",
    header: "Items",
    sortable: true,
    className: "text-end",
    alignHeader: "right",
    style: { width: "75px" },
  },
  {
    field: "statusText",
    header: "Status",
    sortable: true,
    style: { width: "170px" },
    body: (r) => <Badge text={r.statusText} className={STATUS_BADGE[r.status] || "bg-secondary"} />,
  },
];

/* The form of a scheme: its sites only those of the user (the others stay as they are). */
const valuesOf = (s, sites, mySites) => ({
  code: s.code,
  descr: s.descr,
  base: s.base ? "Y" : "N",
  from: s.from,
  upto: s.upto,
  sites: (sites || []).filter((x) => mySites.includes(x)),
});

/*
 * EPP > Sales > Masters > Scheme (old scheme_master.php): a sales scheme with its items (chargeable / free quantity of
 * an item, once per type) and the sites it runs at. Sales orders offer it while Authorized, at its sites and dates (an
 * item may have its own dates). Opens on an empty form that adds one; the picker opens one. Any change sets it Not Sent;
 * Send For Authorization raises the "scheme" task. Opened from that task (`task`, PROG_URL scheme_master.php):
 * read-only, Authorize / Reject on top.
 */
const EppScheme = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getScheme response | FAILED
  const [selected, setSelected] = useState(""); // code of the open scheme, "" = new
  const [form, setForm] = useState(EMPTY);
  const [item, setItem] = useState(EMPTY_ITEM);
  const [itemOpts, setItemOpts] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // load | save | item | delete | send | series
  const [view, setView] = useState("form"); // form | table
  const seriesSeq = useRef(0);

  const mySites = useMemo(() => (data?.siteOpts || []).map((o) => o.value), [data]);

  const show = (res) => {
    setData((p) => ({ ...p, ...res, list: res.list || p?.list || [] }));
    setSelected(res.scheme ? res.scheme.code : "");
    const mine = (res.siteOpts || data?.siteOpts || []).map((o) => o.value);
    setForm(res.scheme ? valuesOf(res.scheme, res.sites, mine) : EMPTY);
    setItem(EMPTY_ITEM);
    setItemOpts([]);
    setErrors({});
  };

  useEffect(() => {
    let live = true;
    getScheme(taskMode ? task.tranCode : "")
      .then((res) => {
        if (!live) return;
        const loaded = ok(res, "Unable to load the schemes.");
        setData(loaded);
        if (loaded.scheme) {
          setSelected(loaded.scheme.code);
          setForm(
            valuesOf(
              loaded.scheme,
              loaded.sites,
              (loaded.siteOpts || []).map((o) => o.value),
            ),
          );
        }
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the schemes." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, [taskMode, task?.tranCode]);

  const list = useMemo(() => data?.list || [], [data]);
  const options = useMemo(() => list.map((r) => ({ value: r.code, label: `${r.code} - ${r.descr}` })), [list]);
  const sorted = useMemo(() => lastChangedFirst(list), [list]);
  const record = selected ? data?.scheme || null : null;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode);
  const items = record ? data.items || [] : [];
  const otherSites = record ? (data.sites || []).filter((s) => !mySites.includes(s)) : [];

  const reset = () => {
    setSelected("");
    setForm(EMPTY);
    setItem(EMPTY_ITEM);
    setItemOpts([]);
    setErrors({});
    setData((p) => ({ ...p, scheme: null, items: [], sites: [] }));
  };

  const open = async (code) => {
    if (busy) return;
    if (!code) return reset();
    setBusy("load");
    setErrors({});
    try {
      show(ok(await getScheme(code), "Unable to load the scheme."));
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the scheme." });
    } finally {
      setBusy("");
    }
  };

  // Runs a save action; true when it went through (its response shown).
  const run = async (name, call, fallback) => {
    setBusy(name);
    try {
      const res = await call();
      const saved = ok(res, fallback);
      notifySuccess(res.message);
      show(saved);
      return true;
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      setBusy("");
    }
  };

  const setField = (name, value) => {
    const next = name === "code" ? (value || "").toUpperCase().replace(/[^A-Z0-9_\-/]/g, "") : (value ?? "");
    setForm((p) => ({ ...p, [name]: next }));
    setErrors((p) => ({ ...p, [name]: "", send: "" }));
  };

  // The item series' items (keepItem: the item chosen stays when it isn't offered, e.g. no longer active).
  const loadSeries = async (series, keepItem = "") => {
    const mine = ++seriesSeq.current;
    setItemOpts([]);
    if (!series) return;
    setBusy("series");
    try {
      const res = ok(await getSchemeSeriesItems(series), "Unable to load the items.");
      if (mine !== seriesSeq.current) return;
      const opts = res.itemOpts || [];
      const kept = keepItem && !opts.some((o) => o.value === keepItem.value) ? [keepItem, ...opts] : opts;
      setItemOpts(kept);
    } catch (error) {
      if (mine === seriesSeq.current) handleError(error, { context: TITLE, fallback: "Unable to load the items." });
    } finally {
      if (mine === seriesSeq.current) setBusy("");
    }
  };

  const setItemField = (name, value) => {
    setItem((p) => ({ ...p, [name]: value ?? "", ...(name === "series" ? { itemCode: "" } : {}) }));
    setErrors((p) => ({
      ...p,
      [name]: "",
      ...(name === "from" ? { itemFrom: "" } : {}),
      ...(name === "upto" ? { itemUpto: "" } : {}),
    }));
    if (name === "series") loadSeries(value || "");
  };

  const save = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!record && !form.code) next.code = "Please enter the scheme code.";
    if (!form.descr.trim()) next.descr = "Please enter the description.";
    if (!form.from) next.from = "Please select the effective from date.";
    if (!form.upto) next.upto = "Please select the valid upto date.";
    else if (form.from && form.upto < form.from) next.upto = "Valid upto can't be before effective from.";
    if (!form.sites.length && !otherSites.length) next.sites = "Please select the sites.";
    setErrors(next);
    if (Object.keys(next).length) return;
    await run(
      "save",
      () =>
        saveScheme({
          code: record ? selected : form.code,
          isNew: !record,
          descr: form.descr,
          base: form.base === "Y",
          from: form.from,
          upto: form.upto,
          sites: form.sites,
        }),
      "Unable to save the scheme.",
    );
  };

  const saveItem = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!item.series) next.series = "Please select the item series.";
    if (!item.itemCode) next.itemCode = "Please select the item.";
    if (!/^\d+$/.test(String(item.qty).trim())) next.qty = "Please enter the quantity (a whole number).";
    if (!item.nature) next.nature = "Please select the type.";
    if (item.from && item.upto && item.upto < item.from) next.itemUpto = "Valid upto can't be before effective from.";
    setErrors(next);
    if (Object.keys(next).length) return;
    await run(
      "item",
      () => saveSchemeItem(selected, { ...item, qty: String(item.qty).trim() }),
      "Unable to save the item.",
    );
  };

  const editItem = (r) => {
    setItem({
      id: r.id,
      series: r.series,
      itemCode: r.itemCode,
      qty: String(Math.round(Number(r.qty) || 0)),
      nature: r.nature,
      from: r.from,
      upto: r.upto,
    });
    setErrors({});
    loadSeries(r.series, { value: r.itemCode, label: `${r.itemCode} - ${r.descr}` });
  };

  const deleteItem = async (r) => {
    const yes = await confirmAction("Remove item?", `${r.itemCode} - ${r.descr} (${r.natureText})`);
    if (yes) await run("delete", () => deleteSchemeItem(selected, r.id), "Unable to remove the item.");
  };

  const send = async () => {
    const dirty = JSON.stringify(form) !== JSON.stringify(valuesOf(record, data.sites, mySites));
    if (dirty) return setErrors({ send: "Please update the changes first, then send." });
    const yes = await confirmAction("Send for authorization?", `${record.code} - ${record.descr}`);
    if (yes) await run("send", () => sendScheme(selected), "Unable to send for authorization.");
  };

  const openFromTable = (code) => {
    open(code);
    setView("form");
  };
  const toggleView = () => {
    if (busy) return;
    if (view === "table") reset();
    setView(view === "table" ? "form" : "table");
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? task.name || TITLE : screenName;
  const sizes = data.sizes || {};
  const disabled = !editable || Boolean(busy);
  const canSend = editable && record && record.status !== "A" && !record.sent;
  const siteOpts = taskMode ? (data.sites || []).map((s) => ({ value: s, label: s })) : [...(data.siteOpts || [])];
  const shownSites = taskMode ? data.sites || [] : form.sites;

  const itemColumns = [
    { field: "itemCode", header: "Item Code", style: { width: "110px" } },
    { field: "descr", header: "Description" },
    {
      field: "qty",
      header: "Quantity",
      className: "text-end",
      alignHeader: "right",
      style: { width: "110px" },
      body: (r) => (Number(r.qty) || 0).toFixed(3),
    },
    { field: "natureText", header: "Type", style: { width: "120px" } },
    {
      field: "from",
      header: "Own Dates",
      style: { width: "210px" },
      body: (r) => (r.from || r.upto ? `${r.fromText || "-"} to ${r.uptoText || "-"}` : "As the scheme"),
    },
  ];
  if (editable) {
    itemColumns.push({
      field: "id",
      header: "Action",
      className: "text-center",
      style: { width: "100px" },
      body: (r) => (
        <div className="d-flex gap-1 justify-content-center">
          <EditButton ariaLabel={`Edit ${r.itemCode}`} onClick={() => editItem(r)} disabled={Boolean(busy)} />
          <DeleteButton ariaLabel={`Remove ${r.itemCode}`} onClick={() => deleteItem(r)} disabled={Boolean(busy)} />
        </div>
      ),
    });
  }

  return (
    <>
      {busy && busy !== "save" && busy !== "series" && <SDLPageLoader />}
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || TITLE }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Sales" },
                  { text: entry?.menu.name || "Masters" },
                  { text: screenName },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            open(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All Schemes (${list.length})`
                : record
                  ? `${record.code} - ${record.descr}`
                  : "New Scheme"}
              {view === "form" && record && (
                <Badge text={record.statusText} className={`ms-2 ${STATUS_BADGE[record.status] || "bg-secondary"}`} />
              )}
              {view === "form" && record?.ended && <Badge text="Ended" className="ms-2 bg-danger" />}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-ct-actions">
                <EppChangeLogButton
                  screen="scheme_master"
                  code={selected}
                  title={record ? `${record.code} - ${record.descr}` : ""}
                  disabled={data.failed}
                />
                <div className="epp-ct-picker">
                  <SDLReactSelect
                    value={selected}
                    options={options}
                    onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                    placeholder={`Schemes (${list.length})`}
                    isClearable={false}
                    isDisabled={Boolean(busy) || data.failed}
                  />
                </div>
                <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
              </div>
            )}
          </div>

          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={sorted}
              columns={COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={openFromTable}
              disabled={Boolean(busy)}
              view={!editable}
            />
          )}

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
              {record?.sent && !taskMode && (
                <div className="alert alert-warning py-2">
                  Sent for authorization. Any change takes the request back; send it again after.
                </div>
              )}
              {record?.status === "A" && editable && (
                <div className="alert alert-info py-2">
                  Authorized: sales orders offer it. Any change sets it Not Sent, and sales orders stop offering it
                  until it is authorized again.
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
                    ["code", "Scheme Code", "formula", null, true, "col-lg-3 col-md-6", { disabled: Boolean(record) }],
                    ["descr", "Description", "formula", null, true, "col-lg-6 col-md-6"],
                    ["base", "Base", "check", null, false, "col-lg-3 col-md-6 d-flex align-items-end"],
                    ["from", "Effective From", "date", null, true, "col-lg-3 col-md-6"],
                    ["upto", "Valid Upto", "date", null, true, "col-lg-3 col-md-6"],
                    ["sites", "Sites", "multi", siteOpts, true, "col-lg-6 col-md-12"],
                  ]}
                  values={{ ...form, sites: shownSites }}
                  setField={setField}
                  errors={errors}
                  disabled={disabled}
                  sizes={sizes}
                  idPrefix="epp-sch"
                />
                {otherSites.length > 0 && (
                  <div className="form-text">
                    Also runs at {otherSites.join(", ")} (not your sites; they stay as they are).
                  </div>
                )}

                {errors.send && <div className="text-danger text-center small mt-3">{errors.send}</div>}
                {!taskMode && (
                  <div className="d-flex justify-content-center gap-2 mt-4">
                    {editable && (
                      <SaveButton
                        type="submit"
                        onClick={undefined}
                        isSubmitting={busy === "save"}
                        disabled={Boolean(busy)}
                      >
                        {record ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {canSend && (
                      <button type="button" className="btn btn-warning" onClick={send} disabled={Boolean(busy)}>
                        <i className="ti ti-send me-1" />
                        Send For Authorization
                      </button>
                    )}
                    <CancelButton onClick={reset} disabled={Boolean(busy)} />
                  </div>
                )}
              </form>

              {record && (
                <>
                  <EppRecordsTitle>Scheme Items ({items.length})</EppRecordsTitle>
                  {editable && !(data.seriesOpts || []).length && (
                    <div className="alert alert-warning py-2">
                      {data.site} has no sellable item series, so items can&apos;t be added here. Please add them from a
                      selling company (e.g. SDLPN); the scheme still runs at the sites ticked above.
                    </div>
                  )}
                  {editable && (
                    <>
                      <VendorGrid
                        fields={[
                          ["series", "Item Series", "select", data.seriesOpts || [], true, "col-lg-3 col-md-6"],
                          [
                            "itemCode",
                            "Item",
                            "select",
                            itemOpts,
                            true,
                            "col-lg-4 col-md-6",
                            { loading: busy === "series", disabled: !item.series },
                          ],
                          ["qty", "Quantity", "number", null, true, "col-lg-2 col-md-4"],
                          ["nature", "Type", "select", NATURES, true, "col-lg-3 col-md-4"],
                          ["from", "Own Effective From", "date", null, false, "col-lg-3 col-md-6"],
                          ["upto", "Own Valid Upto", "date", null, false, "col-lg-3 col-md-6"],
                        ]}
                        values={item}
                        setField={(name, v) =>
                          setItemField(name, name === "qty" ? String(v ?? "").replace(/\D/g, "") : v)
                        }
                        errors={{ ...errors, from: errors.itemFrom, upto: errors.itemUpto }}
                        disabled={Boolean(busy) && busy !== "series"}
                        sizes={{ qty: 11 }}
                        idPrefix="epp-sch-item"
                      />
                      <div className="form-text">
                        Leave the own dates empty for the item to follow the scheme&apos;s dates.
                      </div>
                      <div className="d-flex justify-content-center gap-2 mt-3 mb-3">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={saveItem}
                          disabled={Boolean(busy) && busy !== "series"}
                        >
                          <i className={`ti ${item.id ? "ti-device-floppy" : "ti-plus"} me-1`} />
                          {busy === "item" ? "Saving..." : item.id ? "Update Item" : "Add Item"}
                        </button>
                        {(item.id || item.series) && (
                          <CancelButton
                            onClick={() => {
                              setItem(EMPTY_ITEM);
                              setItemOpts([]);
                              setErrors({});
                            }}
                            disabled={busy === "item"}
                          />
                        )}
                      </div>
                    </>
                  )}
                  <SDLDataTable
                    data={items.map((r) => ({ ...r, editing: r.id === item.id }))}
                    columns={itemColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ width: "100%" }}
                    rowClassName={(r) => (r.editing ? "table-active" : "")}
                    emptyMessage="No items added."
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

export default EppScheme;
