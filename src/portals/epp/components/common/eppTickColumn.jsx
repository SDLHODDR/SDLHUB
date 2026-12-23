import TickBox from "./EppTickBox";

/*
 * Tick boxes: one look for every tick in EPP (tables, lists, "tick all").
 *
 * The box itself is <TickBox> (EppTickBox.jsx).
 *
 * tickColumn({...}) -> an SDLDataTable column: a "tick all" box in the header, a box per row. The page keeps its own
 * state (array, Set or object) and says what is ticked:
 *   all, onAll(on), allDisabled, allLabel      the header box
 *   on(row), onToggle(row, on)                 a row's box
 *   canTick(row)       false: no box, `locked(row)` in its place (e.g. a lock icon)
 *   rowDisabled(row), label(row), title(row)   a row's box
 *   after(row, opts)   shown after the box in the same cell (e.g. the row number)
 *   className          the boxes' extra class; columnClassName the cells' (default text-center); style the column's
 * PrimeReact redraws a cell only when its row's data changes, so `on(row)` should read a value merged into the row
 * (e.g. tickRows below, or the page's own `on` field).
 *
 * listTicks({ rows, ticked, setTicked, keyOf, canTick }) -> the tickColumn props for an array of keys.
 * tickRows(rows, ticked, keyOf, extra) -> the rows with `ticked` (and extra) merged in.
 */

export const tickColumn = ({
  all,
  onAll,
  allDisabled = false,
  allLabel = "Tick all",
  on,
  onToggle,
  canTick = () => true,
  rowDisabled = () => false,
  label = () => "Tick",
  title,
  locked = () => null,
  after,
  className = "",
  columnClassName = "text-center",
  style,
}) => ({
  header: <TickBox checked={all} onChange={onAll} disabled={allDisabled} label={allLabel} className={className} />,
  body: (r, o) => {
    const box = canTick(r) ? (
      <TickBox
        checked={on(r)}
        onChange={(v) => onToggle(r, v)}
        disabled={rowDisabled(r)}
        label={label(r)}
        title={title ? title(r) : undefined}
        className={className}
      />
    ) : (
      locked(r)
    );
    return after ? (
      <span className="d-inline-flex align-items-center gap-2">
        {box}
        {after(r, o)}
      </span>
    ) : (
      box
    );
  },
  style: { width: "50px", ...style },
  className: columnClassName,
});

export const listTicks = ({ rows, ticked, setTicked, keyOf, canTick = () => true }) => {
  const tickable = (rows || []).filter(canTick).map(keyOf);
  return {
    all: tickable.length > 0 && tickable.every((k) => ticked.includes(k)),
    onAll: (v) => setTicked(v ? tickable : []),
    allDisabled: !tickable.length,
    on: (r) => Boolean(r.ticked),
    onToggle: (r, v) =>
      setTicked((t) => (v ? [...t.filter((x) => x !== keyOf(r)), keyOf(r)] : t.filter((x) => x !== keyOf(r)))),
    canTick,
  };
};

export const tickRows = (rows, ticked, keyOf, extra = {}) =>
  (rows || []).map((r) => ({ ...r, ...extra, ticked: ticked.includes(keyOf(r)) }));
