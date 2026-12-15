import { bomMainApi } from "../../../services/eppBomService";
import BomPage from "./BomPage";

/*
 * EPP > Production > Masters > BOM (old bom.php): the BOMs production uses. BOM (Standard) plus an activity per item,
 * stage times, process mapping and authorization; the "bom" task opens it too (`task`, by EppTaskOpen).
 */
const EppBom = (props) => <BomPage {...props} title="BOM" logScreen="bom" api={bomMainApi} main />;

export default EppBom;
