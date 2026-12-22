import ViewToggleButton from "../../../../shared/components/buttons/ViewToggleButton";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import "./eppRecordBar.css";

/*
 * Top bar of an EPP entry screen, as the HRMS masters: on the right the table / form toggle and
 * a dropdown to pick a record to change; in the table view, on the left, the list filters
 * (children) and the search box.
 *   showList, onToggle            table view on / switch
 *   options, value, onPick(value, option), placeholder   the record dropdown
 *   search, onSearch, searchPlaceholder                   the table search
 *   part   "right": only the toggle + dropdown (for the page header); "left": only the list filters + search
 *          (nothing in the form view); not given: the whole bar
 */
const EppRecordBar = ({
  showList,
  onToggle,
  options = [],
  value = "",
  onPick,
  placeholder = "Select to edit",
  search = "",
  onSearch,
  searchPlaceholder = "Search...",
  disabled = false,
  children,
  part,
}) => {
  const left = showList && (
    <>
      {children}
      <div className="epp-rbar-search">
        <SDLSearch
          value={search}
          onChange={onSearch}
          placeholder={searchPlaceholder}
          className="mb-0"
        />
      </div>
    </>
  );
  const right = (
    <>
      <ViewToggleButton
        showAll={showList}
        onClick={onToggle}
        disabled={disabled}
      />
      <SDLReactSelect
        value={value}
        options={options}
        onChange={(v, opt) => onPick?.(v, opt)}
        placeholder={placeholder}
        isDisabled={disabled}
        width="360px"
      />
    </>
  );
  if (part === "right") return <div className="epp-rbar-right">{right}</div>;
  if (part === "left") {
    return left ? (
      <div className="epp-rbar">
        <div className="epp-rbar-left">{left}</div>
      </div>
    ) : null;
  }
  return (
    <div className="epp-rbar">
      <div className="epp-rbar-left">{left}</div>
      <div className="epp-rbar-right">{right}</div>
    </div>
  );
};

export default EppRecordBar;
