import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";

/* Admin > Transaction > Fuel Log. Dates are ISO (YYYY-MM-DD), numbers text with "." decimals. */

const F = EPP_API.CAR_FUEL;

// { today, car, rows: [{ id, date, quantity, rate, amount, kmReading }], cars (setup only) }
export const getCarFuel = ({ car, setup } = {}) =>
  eppRequest({ url: F.GET, method: "GET", params: { ...(car ? { car } : {}), ...(setup ? { setup: 1 } : {}) } });

// { id, car, date, quantity, rate, kmReading } -> { car, rows, saved }
export const saveCarFuel = (data) => eppRequest({ url: F.SAVE, method: "POST", data });

// -> { car, rows }
export const deleteCarFuel = (id) => eppRequest({ url: F.DELETE, method: "POST", data: { id } });

// { car, months: [{ month, startKm, closeKm, totalKm, quantity, avgKm, rates, amount }] }
export const getCarFuelReport = (car) => eppRequest({ url: F.REPORT, method: "GET", params: { car } });
