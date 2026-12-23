/*
 * A tick box, one look for every tick in EPP (tables, lists, "tick all").
 * <TickBox checked onChange={(on) => ...} disabled label="Tick 1PSIQ00008" />
 * label: aria-label (and title unless `title` is given). Extra props (className, id, ...) go to the input.
 * In an SDLDataTable use tickColumn (eppTickColumn.jsx).
 */
const TickBox = ({ checked, onChange, disabled = false, label, title, className = "", ...props }) => (
  <input
    type="checkbox"
    className={`form-check-input ${className}`.trim()}
    checked={Boolean(checked)}
    onChange={(e) => onChange(e.target.checked)}
    disabled={disabled}
    aria-label={label}
    title={title ?? label}
    {...props}
  />
);

export default TickBox;
