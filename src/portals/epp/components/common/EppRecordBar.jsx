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
}) => (
  <div className="epp-rbar">
    <div className="epp-rbar-left">
      {showList && (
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
      )}
    </div>
    <div className="epp-rbar-right">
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
        width="330px"
      />
    </div>
  </div>
);

export default EppRecordBar;
