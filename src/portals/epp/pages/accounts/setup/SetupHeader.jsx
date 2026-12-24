import EppPageHeader from "../../../components/common/EppPageHeader";

/*
 * Title row of an Accounts screen (EppPageHeader): the page title, small items after it (meta: a status badge, a
 * count), an optional notice, and on the right, where the breadcrumb was, the page's picker / search (children).
 * The card below has no title line of its own.
 */
const SetupHeader = ({ entry, title, meta, note, noteIcon, children }) => (
  <EppPageHeader title={entry?.screen.name || title} meta={meta} note={note} noteIcon={noteIcon}>
    {children}
  </EppPageHeader>
);

export default SetupHeader;
