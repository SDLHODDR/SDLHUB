import EppWorkOrder from "./EppWorkOrder";

/* EPP > Production > Transaction > Work Order (Pkg) (old work_order_pkg.php): work orders to pack sellable items. */
const EppWorkOrderPkg = (props) => <EppWorkOrder {...props} type="P" />;

export default EppWorkOrderPkg;
