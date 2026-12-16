import { useCallback, useMemo } from "react";
import { getTerm, getTermCctrs, getTermRows, getTermSetup, saveTerm } from "../../services/eppTermsService";
import VendorMasterPage from "../vendor/common/VendorMasterPage";
import VendorBasicForm from "../vendor/common/VendorBasicForm";

const TABS = [["basic", "Details", "ti ti-id"]]; // one form, as the old pages

/*
 * The frame of a single-form code page (System > Terms, Admin > AD Code): picker + Add New, one form laid out by `sections`
 * (VendorBasicForm), the code (`codeField`) entered only when adding (none: the server numbers it). `kind` names the page
 * on the server (terms/termsCommon.php). cctr: { ACCT_FIELD: [CCTR_FIELD, listKey] } (cost
 * centres of the chosen account). `task` / onTaskChange: opened from a task.
 * tableTitle: adds the table view (navy toggle beside the picker, every record with an Update button;
 * the table below an open record) and drops Add New, e.g. "Purchase Terms".
 */

// kind -> the page's menu name, for its change log.
const LOG_SCREEN = {
  purchase: "purchase_terms",
  delivery: "delivery_terms",
  credit: "credit_terms",
  declaration: "site_declaration",
  interest: "interest_terms",
  adcode: "allow_dedctn",
  grade: "grade",
  leave: "leaves",
  loanscheme: "loan_schemes",
};

// Short values (Yes / No, status, numbers) get a narrow column.
const NARROW_OPTIONS = ["yesNo", "statuses"];
const TermsPage = ({
  entry,
  task,
  onTaskChange,
  kind,
  noun,
  codeField,
  nameField,
  sections,
  sizesTable,
  newNote,
  cctr,
  hideAdd,
  tableTitle,
}) => {
  const loadSetup = useCallback(() => getTermSetup(kind), [kind]);
  const loadRecord = useCallback((code) => getTerm(kind, code), [kind]);
  const loadRows = useCallback(() => getTermRows(kind), [kind]);

  // The table's columns: the code (where it's entered), then each field; a select shows its option text.
  const records = useMemo(() => {
    if (!tableTitle) return null;
    const fields = sections.flatMap((section) => section.fields).filter(Boolean);
    const columns = (setup) =>
      fields.map(([name, label, type, optionsKey]) => {
        const isCode = name === codeField;
        const narrow = type === "number" || NARROW_OPTIONS.includes(optionsKey);
        return {
          field: isCode ? "code" : `values.${name}`,
          header: label,
          sortable: true,
          ...(isCode ? { className: "fw-semibold", style: { width: "130px" } } : {}),
          ...(narrow ? { style: { width: "110px" } } : {}),
          body: (r) => {
            if (isCode) return r.code;
            const value = r.values?.[name] ?? "";
            if (!optionsKey || value === "") return value;
            return (setup.options?.[optionsKey] || []).find((o) => o.value === value)?.label || value;
          },
        };
      });
    return { title: tableTitle, load: loadRows, columns };
  }, [tableTitle, sections, codeField, loadRows]);

  return (
    <VendorMasterPage
      logScreen={LOG_SCREEN[kind]}
      entry={entry}
      task={task}
      onTaskChange={onTaskChange}
      noun={noun}
      loadSetup={loadSetup}
      loadRecord={loadRecord}
      listKey="terms"
      nameField={nameField}
      tabs={TABS}
      newNote={newNote}
      hideAdd={hideAdd}
      records={records}
      renderTab={({ record, isNew, setup, readOnly, onChanged, onCancel }) => (
        <VendorBasicForm
          key={isNew ? "new" : `${record.code}/${record.changedOn}/${record.status}`}
          noun={noun}
          record={isNew ? null : record}
          setup={setup}
          readOnly={readOnly}
          sections={sections}
          sizesTable={sizesTable}
          lockedWhenSaved={codeField ? [codeField] : []}
          cctr={cctr}
          loadCctr={(acct) => getTermCctrs(kind, acct)}
          save={(values) => saveTerm(kind, isNew ? "" : record.code, values)}
          onSaved={(data) => onChanged(data.term, data.terms)}
          onCancel={onCancel}
        />
      )}
    />
  );
};

export default TermsPage;
