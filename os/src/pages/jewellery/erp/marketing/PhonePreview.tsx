// A phone-sized WhatsApp chat showing exactly one campaign message as a
// customer gets it: the studio's name at the top, the message with its
// link, and which approved template it goes as.
import { Fragment } from "react";
import { useBoot } from "../../../../app/boot.tsx";
import { Avatar } from "../../../../components/ui.tsx";

const URL = /(https?:\/\/\S+)/g;

/** The text with links shown as links (not clickable: it's a preview). */
function withLinks(text: string) {
  return text.split(URL).map((part, i) =>
    URL.test(part) ? (
      <span key={i} className="mk-phone__link">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

export function PhonePreview({ text, to, template, note }: { text: string; to: string | null; template?: string; note?: string }) {
  const boot = useBoot();
  return (
    <figure className="mk-phone">
      <div className="mk-phone__frame" aria-label={`The message ${to ? `${to} gets` : "customers get"} on WhatsApp`} role="img">
        <div className="mk-phone__bar">
          <Avatar name={boot.brand.name} colour={boot.brand.colour} size={28} />
          <span className="mk-phone__who">
            <strong>{boot.brand.name}</strong>
            <span>WhatsApp</span>
          </span>
        </div>
        <div className="mk-phone__chat">
          <p className="mk-phone__bubble">{withLinks(text)}</p>
        </div>
      </div>
      <figcaption className="muted small">
        {to ? `As ${to} gets it; each customer sees their own first name.` : "As customers get it, with their own first name."}
        {template ? ` It goes as the approved WhatsApp template ${template}.` : ""}
        {note ? ` ${note}` : ""}
      </figcaption>
      <p className="sr-only">{text}</p>
    </figure>
  );
}
