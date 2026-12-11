import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";
import SiteRegDetails from "./siteRegNo/SiteRegDetails";

// General Information on two lines: short code / prefix / type, wider names and selects.
const FIELD_COLS = {
  code: "col-lg-2 col-md-4",
  DESCR: "col-lg-4 col-md-8",
  SITE_TYPE: "col-lg-2 col-md-4",
  FIN_ENTITY: "col-lg-4 col-md-8",
  DOC_PREFIX: "col-lg-2 col-md-4",
  PAY_TABLE: "col-lg-3 col-md-4",
  SITE_CODE_CONS: "col-lg-4 col-md-4",
};

// System > FinEnt Master > Sites (old site.php, "Site Maintenance"): General Information (with the
// address) on the first tab, the open site's registrations (Site Reg No., add / edit) on the second.
const EppSites = ({ entry }) => (
  <EppCodeTableScreen
    kind="site"
    entry={entry}
    defaultTitle="Site"
    fieldCols={FIELD_COLS}
    tabs={{
      formLabel: "General Information",
      label: "Registration Details",
      render: ({ code }) => <SiteRegDetails key={code} siteCode={code} />,
    }}
  />
);

export default EppSites;
