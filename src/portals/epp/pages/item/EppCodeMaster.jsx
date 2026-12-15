import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../shared/components/Badge";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../components/common/EppRecordsTable";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import ItemField from "./ItemField";
import { ITEM_STATUS_BADGE, maxLengthOf, requiredMessage } from "./itemConfig";
import { getCodeMaster, saveCodeMaster } from "../../services/eppItemService";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppItem.css";

const NEW = "__new__";

const emptyValues = (fields) =>
  Object.fromEntries(fields.map(([name]) => [name, name === "STATUS" ? "A" : ""]));

/* The form of one row (`row` null = new); the code is typed for a new row and fixed afterwards. */
const CodeMasterForm = ({ screen, what, fields, row, setup, onSaved, onCancel }) => {
  const initial = useMemo(() => ({ ...emptyValues(fields), ...(row?.values || {}) }), [fields, row]);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [cancelKey, setCancelKey] = useState(0);
  const formRef = useRef(null);

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const showErrors = (next) => {
    setErrors(next);
    focusFirstInvalid(formRef.current);
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    fields.forEach(([name, label, type, , required]) => {
      if (required && !String(values[name] || "").trim()) next[name] = requiredMessage(label, type);
    });
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    setSaving(true);
    try {
      const res = await saveCodeMaster(screen, row?.code || "", values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) showErrors(error.data.errors);
      else handleError(error, { context: `Save ${what.toLowerCase()}`, fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      <div className="row g-3">
        {fields.map(([name, label, type, optionsKey, required, col]) => (
          <div className={col} key={name}>
            <ItemField
              key={`${name}-${cancelKey}`}
              idPrefix={`epp-${screen}`}
              type={type === "key" ? "text" : type}
              name={name}
              label={label}
              value={values[name]}
              onChange={setField}
              options={optionsKey ? setup.options?.[optionsKey] || [] : undefined}
              required={required}
              error={errors[name]}
              disabled={saving || (type === "key" && Boolean(row))}
              maxLength={maxLengthOf(setup.sizes, name)}
            />
          </div>
        ))}
      </div>
      <div className="epp-vnd-form-actions">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(row)} />
        <CancelButton
          onClick={() => {
            // A saved row: close it (empty form, nothing picked). A new row: clear the form.
            if (row && onCancel) {
              onCancel();
              return;
            }
            setValues(initial);
            setErrors({});
            setCancelKey((k) => k + 1);
          }}
          disabled={saving}
        />
      </div>
    </form>
  );
};

/*
 * A plain inventory code list (Unit of Measure, Packing): pick a row to change it; the empty form adds one.
 * The navy toggle beside the picker shows every row in a table (Update opens it in the form).
 *   screen  the server's list (uom | packing)     fields  [name, label, type, optionsKey, required, col]
 *   title   page name                              what    one row, e.g. "Unit"
 */
const EppCodeMaster = ({ entry, screen, title, what, fields }) => {
  const [setup, setSetup] = useState(null); // { rows, options, sizes }
  const [selected, setSelected] = useState(NEW);
  const [view, setView] = useState("form"); // form | table

  useEffect(() => {
    let active = true;
    getCodeMaster(screen)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || `Unable to load the ${title} page.`);
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: `Load ${title}`, fallback: `Unable to load the ${title} page.` });
        setSetup({ rows: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, [screen, title]);

  const options = useMemo(() => (setup?.rows || []).map((r) => ({ value: r.code, label: r.label })), [setup]);

  const pageTitle = entry?.screen.name || title;
  if (setup === null) return <SDLPageLoader />;

  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (view === "table") setSelected(NEW);
    setView(view === "table" ? "form" : "table");
  };
  const openFromTable = (code) => {
    setSelected(code);
    setView("form");
  };
  // The table's columns: each field, a select's option text in place of its value.
  const optionText = (optionsKey, value) =>
    (setup.options?.[optionsKey] || []).find((o) => o.value === value)?.label || value;
  const tableColumns = fields.map(([name, label, type, optionsKey]) => ({
    field: type === "key" ? "code" : `values.${name}`,
    header: label,
    sortable: true,
    ...(type === "key" ? { className: "fw-semibold", style: { width: "110px" } } : {}),
    ...(["int", "num", "select"].includes(type) && name !== "UNIT" ? { style: { width: "110px" } } : {}),
    body: (r) => {
      if (type === "key") return r.code;
      const value = r.values?.[name] ?? "";
      return optionsKey ? optionText(optionsKey, value) : value;
    },
  }));
  const recordsTable = (
    <EppRecordsTable
      rows={setup.rows}
      columns={tableColumns}
      openCode={view === "form" ? selected : null}
      onOpen={openFromTable}
    />
  );

  const isNew = selected === NEW;
  const row = isNew ? null : setup.rows.find((r) => r.code === selected) || null;
  const status = ITEM_STATUS_BADGE[row?.status] || [row?.status || "-", "bg-secondary"];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Inventory" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table" ? `All ${title} (${setup.rows.length})` : isNew ? `New ${what}` : `${what} Details`}
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen={screen} code={isNew ? "" : selected} title={row?.code} disabled={setup.failed} />
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={isNew ? "" : selected}
                  options={options}
                  onChange={(next) => next && openFromTable(next)}
                  placeholder={`Select ${what.toLowerCase()} (${options.length})`}
                  isClearable={false}
                  isDisabled={setup.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={setup.failed} />
            </div>
          </div>

          {view === "table" && !setup.failed && recordsTable}

          {view === "form" && row && (
            <div className="epp-vnd-head">
              <span className="epp-vnd-code">
                {row.code}
                {row.values?.DESCR && <> - {row.values.DESCR}</>}
              </span>
              <Badge text={status[0]} className={status[1]} />
              {row.changedOn && (
                <span>
                  <i className="ti ti-history" /> Last changed on <b>{row.changedOn}</b>
                  {row.changedBy && (
                    <>
                      {" "}
                      by <b>{row.changedBy}</b>
                    </>
                  )}
                </span>
              )}
            </div>
          )}

          {view === "form" && !setup.failed && (isNew || row) && (
            <CodeMasterForm
              key={isNew ? NEW : `${row.code}/${row.changedOn}/${JSON.stringify(row.values)}`}
              screen={screen}
              what={what}
              fields={fields}
              row={row}
              setup={setup}
              onSaved={({ code, rows }) => {
                setSetup((prev) => ({ ...prev, rows }));
                setSelected(code);
              }}
              onCancel={() => setSelected(NEW)}
            />
          )}

          {view === "form" && !setup.failed && row && (
            <>
              <EppRecordsTitle>
                All {title} ({setup.rows.length})
              </EppRecordsTitle>
              {recordsTable}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppCodeMaster;
