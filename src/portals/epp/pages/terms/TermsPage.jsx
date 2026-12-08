import { useCallback } from "react";
import { getTerm, getTermCctrs, getTermSetup, saveTerm } from "../../services/eppTermsService";
import VendorMasterPage from "../vendor/common/VendorMasterPage";
import VendorBasicForm from "../vendor/common/VendorBasicForm";

const TABS = [["basic", "Details", "ti ti-id"]]; // one form, as the old pages

/*
 * The frame of a single-form code page (System > Terms, Admin > AD Code): picker + Add New, one form laid out by `sections`
 * (VendorBasicForm), the code (`codeField`) entered only when adding (none: the server numbers it). `kind` names the page
 * on the server (terms/termsCommon.php). cctr: { ACCT_FIELD: [CCTR_FIELD, listKey] } (cost
 * centres of the chosen account). `task` / onTaskChange: opened from a task.
 */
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
}) => {
  const loadSetup = useCallback(() => getTermSetup(kind), [kind]);
  const loadRecord = useCallback((code) => getTerm(kind, code), [kind]);

  return (
    <VendorMasterPage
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
