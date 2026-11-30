// OB/GYN OS's website types. The clinic core's (free times, hours,
// bookings, visits, prescriptions) are in shared/clinic/site.ts. Add
// OB/GYN's own cards, actions, lead kinds, site block and patient page by
// adding to the registries in shared/site.ts, for example:
//
//   declare module "../../site.ts" {
//     interface SiteCards { antenatal: AntenatalCard }
//     interface SiteBlocks { obgyn: SiteObgyn }
//     interface MePages { obgyn: MeObgyn }
//   }
//
// Fields added to SiteContent or AskContext must be optional.

export {};
