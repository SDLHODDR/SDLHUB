import "./eppPageHeader.css";

/*
 * EPP page header: the page title, and on its right (where the breadcrumb was) the page's own top-right controls,
 * such as the record picker with its change-log button or a search box. The card below has no title line of its own.
 *   title     the page title (the screen name)
 *   meta      small items after the title (optional): the record's status badge, "Company SDLPN", a total
 *   note      a short notice beside the title (optional), e.g. "no login yet": in place of a note row in the card
 *   noteIcon  the note's Tabler icon (default ti-info-circle), e.g. ti-clock, ti-alert-triangle
 *   children  the controls on the right (optional)
 */
const EppPageHeader = ({ title, meta, note, noteIcon = "ti-info-circle", children }) => (
  <div className="page-header epp-page-header">
    <div className="page-title epp-page-title">
      <h4>{title}</h4>
      {meta && <span className="epp-page-meta">{meta}</span>}
      {note && (
        <span className="epp-page-note" title={typeof note === "string" ? note : undefined}>
          <i className={`ti ${noteIcon}`} />
          <span>{note}</span>
        </span>
      )}
    </div>
    {children && <div className="epp-page-header-actions">{children}</div>}
  </div>
);

export default EppPageHeader;
