import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../../shared/components/Badge";

/*
 * The header picker of a voucher page (EppPageHeader, top right): open a saved voucher, or clear it for a new one.
 * onPick(id) gets "" when cleared.
 */
export const VoucherPicker = ({ value, options, onPick, loading = false, disabled = false, placeholder = "Open a voucher" }) => (
  <div className="epp-page-picker">
    <SDLReactSelect
      value={value || ""}
      options={options || []}
      onChange={(next) => onPick(next || "")}
      placeholder={placeholder}
      isLoading={loading}
      isDisabled={disabled}
      maxShown={100}
    />
  </div>
);

/*
 * The small items after a voucher page's title: the open voucher's status badge and number, then the EPP year and
 * site. badges maps a status code to its badge class.
 */
export const VoucherMeta = ({ voucher, context, badges, label = "Voucher" }) => (
  <>
    {voucher && <Badge text={voucher.statusText} className={badges[voucher.status] || "bg-secondary"} />}
    <span className="text-muted small">
      {voucher ? `${label} ${voucher.id} · ` : ""}
      {context ? `${context.year} · Site ${context.site}` : ""}
    </span>
  </>
);
