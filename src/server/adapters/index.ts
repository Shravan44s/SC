import "server-only";
import { dataset, type Dataset } from "@/server/mock/generate";

/** Read-only source adapters. Each has one method, `read`, and returns illustrative data in the POC. */
export interface SourceAdapter<T> { readonly source: string; read(): Promise<T> }
const mock = <K extends Exclude<keyof Dataset, "kinaxis">>(key: K, source: string): SourceAdapter<Dataset[K]> => ({ source, read: async () => dataset()[key] });

export const agri360 = mock("agri360", "Agri360");
export const sap = mock("sap", "SAP");
export const amax = mock("amax", "AMAX");
export const mes = mock("mes", "MES / OEE");
export const lab = mock("lab", "Lab system");
