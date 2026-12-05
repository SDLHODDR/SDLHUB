import { useMemo, useState } from "react";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import EppAddButton from "./EppAddButton";
import "./eppPickerLayout.css";

/*
 * Two-panel layout for EPP screens that pick an item on the left and work on it on the
 * right (Masters, Master Code, ...):
 *   left  - card with a searchable list of items (a dropdown on phones / tablets)
 *   right - card with the item's title and count, a search box and "Add New", then children
 *
 * Props:
 *   items          [{ value, label }]
 *   selected       value of the open item; onSelect(value)
 *   listTitle      head of the left card (e.g. "Masters"); listIcon (tabler class)
 *   title, count   head of the right card (count hidden while null / undefined)
 *   search, onSearch, searchPlaceholder
 *   onAdd          shows "Add New" (addDisabled, addLabel)
 *   toolbar        extra toolbar content, before the search box
 */
const EppPickerLayout = ({
  items = [],
  selected,
  onSelect,
  listTitle,
  listIcon = "ti ti-database",
  title,
  count,
  search,
  onSearch,
  searchPlaceholder = "Search...",
  onAdd,
  addDisabled = false,
  addLabel = "Add New",
  toolbar,
  children,
}) => {
  const [filter, setFilter] = useState("");

  const visibleItems = useMemo(() => {
    const query = filter.trim().toLowerCase();
    return query ? items.filter((item) => item.label.toLowerCase().includes(query)) : items;
  }, [items, filter]);

  return (
    <div className="epp-mst">
      {/* ---------- items ---------- */}
      <div className="card epp-mst-list">
        <div className="epp-mst-list-head">
          <span>
            <i className={listIcon} /> {listTitle}
          </span>
          <span className="epp-mst-count">{items.length}</span>
        </div>
        <div className="epp-mst-list-search">
          <SDLSearch
            value={filter}
            onChange={setFilter}
            placeholder={`Find ${String(listTitle || "item").toLowerCase().replace(/s$/, "")}...`}
            className="mb-0"
          />
        </div>
        <nav className="epp-mst-list-items" aria-label={listTitle}>
          {visibleItems.map((item) => (
            <button
              key={item.value}
              type="button"
              className={item.value === selected ? "active" : ""}
              aria-current={item.value === selected ? "true" : undefined}
              onClick={() => item.value !== selected && onSelect(item.value)}
            >
              <i className="ti ti-chevron-right" />
              <span>{item.label}</span>
            </button>
          ))}
          {!visibleItems.length && <div className="epp-mst-none">Nothing matches "{filter}".</div>}
        </nav>
      </div>

      {/* ---------- the open item ---------- */}
      <section className="card epp-mst-main">
        <div className="card-body">
          <div className="epp-mst-picker">
            <SDLReactSelect
              value={selected}
              options={items}
              onChange={(value) => value && value !== selected && onSelect(value)}
              placeholder={`Select ${String(listTitle || "item").toLowerCase()}`}
              isClearable={false}
            />
          </div>

          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {title}
              {count !== null && count !== undefined && <span className="epp-mst-count">{count}</span>}
            </h5>
            <div className="epp-mst-actions">
              {toolbar}
              {onSearch && (
                <SDLSearch value={search} onChange={onSearch} placeholder={searchPlaceholder} className="mb-0" />
              )}
              {onAdd && (
                <EppAddButton onClick={onAdd} disabled={addDisabled}>
                  {addLabel}
                </EppAddButton>
              )}
            </div>
          </div>

          {children}
        </div>
      </section>
    </div>
  );
};

export default EppPickerLayout;
