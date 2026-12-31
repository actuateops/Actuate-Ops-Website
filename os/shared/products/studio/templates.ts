// Studio OS's messages: every one it sends, with {placeholders}. The agency
// edits the wording in Settings. Messages that start a conversation (marked)
// must also be approved by Meta as templates named os_<key>. Shared code
// sends "handover" and "bill". {agency} is the agency's name. Each
// notification kind adds its own message here (task 14).
import { T, type Template } from "../kit.ts";
export const STUDIO_TEMPLATES: Template[] = [
  T("handover", "A person will reply", { en: "Thank you, {name}. Someone from {agency} will reply shortly." }),
  T("bill", "Invoice with payment link", { en: "Hi {name}, invoice {number} from {agency} for {amount} is here: {link}" }, true),
];
