import TermsPage from "../terms/TermsPage";

// [name, label, type, optionsKey, required, col]: the four fields on one row.
const SECTIONS = [
  {
    fields: [
      ["GRADE_CODE", "Grade Code", "text", null, true],
      ["CADRE_CODE", "Cadre Code", "select", "cadres", true],
      ["DESCR", "Description", "text", null, true],
      ["NOTICE_PRD", "Notice Period", "number"],
    ],
  },
];

/* EPP > Admin > Masters > Grade (old grade.php, BCS_GRADE). Saving keeps it Active, as before. */
const EppGrade = (props) => (
  <TermsPage
    {...props}
    kind="grade"
    noun="Grade"
    codeField="GRADE_CODE"
    nameField="DESCR"
    sections={SECTIONS}
    tableTitle="Grades"
    sizesTable="BCS_GRADE"
    newNote="Enter a new grade code; it can't be changed later."
  />
);

export default EppGrade;
