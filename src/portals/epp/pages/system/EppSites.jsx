import EppCodeTableScreen from "./codeTable/EppCodeTableScreen";
import SiteRegistrations from "./codeTable/SiteRegistrations";

// System > FinEnt Master > Sites (old site.php, "Site Maintenance"), with the open site's registrations.
const EppSites = ({ entry }) => (
  <EppCodeTableScreen
    kind="site"
    entry={entry}
    defaultTitle="Site"
    extra={({ code }) => <SiteRegistrations key={code} siteCode={code} />}
  />
);

export default EppSites;
