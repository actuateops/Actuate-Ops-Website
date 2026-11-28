// Where each kind of record opens, so search results, queue items and
// chats can link straight to it.

export function linkTo(entity: string | null | undefined, id: string | null | undefined, rec?: { parent_id?: string | null; day?: string | null }): string | null {
  if (!entity || !id) return null;
  switch (entity) {
    case "patient":
      return `/patients/${id}`;
    case "appointment":
      return rec?.day ? `/calendar?day=${rec.day}&appt=${id}` : `/calendar?appt=${id}`;
    case "invoice":
      return `/billing/${id}`;
    case "lab_order":
      return "/lab";
    case "client":
      return `/clients/${id}`;
    case "compliance":
      return rec?.day ? `/compliance?month=${rec.day.slice(0, 7)}` : "/compliance";
    case "doc":
      return `/documents/${id}`;
    case "notice":
      return `/notices/${id}`;
    case "dsc":
      return "/dsc";
    case "event":
      return `/events/${id}`;
    case "enquiry":
      return `/enquiries/${id}`;
    case "guest":
      return rec?.parent_id ? `/events/${rec.parent_id}?tab=guests` : "/events";
    case "vendor":
      return `/vendors/${id}`;
    case "proposal":
      return `/proposals/${id}`;
    case "customer":
      return "/events";
    default:
      return null;
  }
}
