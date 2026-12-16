import { bomStdApi } from "../../../services/eppBomService";
import BomPage from "./BomPage";

/* EPP > Production > Masters > BOM (Standard) (old bom_std.php): no authorization, days per operation. */
const EppBomStd = (props) => <BomPage {...props} title="BOM (Standard)" logScreen="bom_std" api={bomStdApi} />;

export default EppBomStd;
