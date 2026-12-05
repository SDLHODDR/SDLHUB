import EppCompanySwitcher from "./EppCompanySwitcher";
import EppTasksDropdown from "./EppTasksDropdown";
import "./eppHeader.css";

// EPP's header icons: company switcher (house) and tasks.
const EppHeaderTools = () => (
  <div className="epp-hdr-tools">
    <EppCompanySwitcher />
    <EppTasksDropdown />
  </div>
);

export default EppHeaderTools;
