// Studio OS's records in the "files" module: the files library (assets).
// Task 3 defines them (docs/studio/plan.md, section 8); later tasks add
// their own fields here. Fields in FILES_PROTECTED are set only by
// product code, never by a generic write.
import type { EntityDef, Option } from "../../../schema.ts";
import { BY_KIND, clientFields, projectLink } from "./kit.ts";
export const ASSET_FOLDERS: Option[] = [
  { value: "brand", label: "Brand" },
  { value: "photos", label: "Photos" },
  { value: "documents", label: "Documents" },
  { value: "deliverables", label: "Deliverables" },
  { value: "reports", label: "Reports" },
  { value: "other", label: "Other" },
];
const asset: EntityDef = {
  name: "asset",
  module: "files",
  label: "File",
  plural: "Files",
  titleKey: "name",
  sort: "-updated",
  promote: { parent: "client_id", ref: "project_id" },
  fields: [
    ...clientFields(),
    projectLink(),
    { key: "name", label: "Name", type: "text", required: true, list: true, search: true },
    { key: "folder", label: "Folder", type: "select", options: ASSET_FOLDERS, default: "other", list: true },
    { key: "file_id", label: "File", type: "text", hidden: true },
    { key: "type", label: "Type", type: "text", readOnly: true },
    { key: "size", label: "Size (bytes)", type: "number", min: 0, readOnly: true },
    { key: "shared", label: "The client sees it", type: "boolean", list: true },
    { key: "uploaded_by_kind", label: "Uploaded by", type: "select", options: BY_KIND.filter((o) => o.value !== "system"), readOnly: true },
    { key: "uploaded_by_name", label: "Uploaded by", type: "text", readOnly: true, list: true },
    { key: "note", label: "Note", type: "text", max: 500 },
  ],
};
export const FILES_ENTITIES: EntityDef[] = [asset];
export const FILES_PROTECTED: Record<string, string[]> = {
  asset: ["file_id", "type", "size", "uploaded_by_kind", "uploaded_by_name"],
};
