// WhatsApp messages of Jewellery OS's "marketing" module, in the same form as
// ../templates.ts (keys unique across the product; mark the ones that start
// a conversation, which need Meta approval as os_<key>).
//
// A campaign goes to customers who said yes to offers, usually outside
// WhatsApp's 24-hour window, so both of these start a conversation. The
// owner's own words fill {message} (one paragraph: template values can't
// hold line breaks); {name} is the customer's first name, {studio} the
// studio's name and {link} the shop, the consultation booking or their own
// page. The opt-out line is part of the approved template, so every
// campaign carries it. Campaigns are written in English.
import { T, type Template } from "../../kit.ts";

export const MARKETING_TEMPLATES: Template[] = [
  T("campaign", "Campaign message", { en: "Hello {name}, {message}\nFrom {studio}. Reply STOP to stop offers." }, true),
  T("campaign_link", "Campaign message with a link", { en: "Hello {name}, {message}\n{link}\nFrom {studio}. Reply STOP to stop offers." }, true),
];
