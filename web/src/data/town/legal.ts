// DRAFT COPY: written by the agent, for the owner to correct.
//
// Words for /privacy and the 404 page. The privacy text carries over from the
// old site (live until the redesign), with the calculator and X-ray parts
// removed (those features are gone) and the Try your AI OS demo added.
// Keep it true to what the site does: if a feature changes, change this.

export const PRIVACY = {
  meta: {
    title: "Privacy · Actuate Ops",
    description: "What actuateops.com keeps about visitors, for how long, and why.",
  },
  crumb: "Privacy",
  eyebrow: "Privacy",
  title: "What we keep, and why.",
  sections: [
    {
      title: "Browsing",
      paras: [
        "This site sets no cookies and uses no analytics or tracking. Fonts and scripts come from this site. The one exception is Cloudflare Turnstile, the spam check described below, which loads only when you start using a form.",
        "If you press Pause motion, your browser remembers that until you close the tab (session storage). It never leaves your device.",
      ],
    },
    {
      title: "Try your AI OS",
      paras: [
        "The Try your AI OS demo runs entirely in your browser, with invented sample data. Your choices are not sent or saved. If you press “Send me a version for my business”, your choices are copied into the Talk to us form, and nothing goes until you send it yourself.",
      ],
    },
    {
      title: "Messages you send us",
      // {email} is replaced with a mailto link.
      paras: [
        "When you use Talk to us we keep what you send: your name, email and business, what you want to build or fix, and anything optional you add (phone, city, team size, how you would like to work, a note). We use it only to reply and plan the work, keep it for 12 months, then delete it automatically. A copy also comes to our email inboxes so we can reply quickly, and we delete those copies within 12 months too. Email {email} to have it deleted sooner.",
      ],
    },
    {
      title: "WhatsApp",
      // {whatsapp} is replaced with the number.
      paras: [
        "The WhatsApp links on this site open WhatsApp with a first message written for you. Nothing is sent until you press send in WhatsApp, and this site never sees the chat. Messages you send reach our WhatsApp number ({whatsapp}) and are handled by WhatsApp under its own privacy policy. We use them only to reply and plan the work, and delete the chat when you ask.",
      ],
    },
    {
      title: "Spam protection",
      paras: [
        "The form uses Cloudflare Turnstile to keep bots out. It loads only when you start using the form. To limit how often the form can be sent, we count requests per hour using a scrambled code made from your connection's address. The code changes every day, can't be turned back into the address, and is deleted after two hours.",
      ],
    },
    {
      title: "Where it's kept",
      paras: [
        "Everything is stored and processed on Cloudflare's network, apart from the email copies of your message, which are kept in our mailboxes. We don't sell or share it.",
      ],
    },
  ],
};

export const NOT_FOUND = {
  title: "Page not found · Actuate Ops",
  description: "This page doesn't exist.",
  crumb: "Page not found", // DRAFT (breadcrumb: Town › Page not found)
  linksLabel: "Where to go", // DRAFT (accessible name of the list of links)
  eyebrow: "404",
  heading: "This page doesn't exist.",
  lede: "The link may be old or mistyped. Every building in the town still opens its page.",
  links: [
    { label: "Go to the town square", href: "/" },
    { label: "See what we build", href: "/services" },
    { label: "See our work", href: "/work" },
    { label: "Talk to us", href: "/talk" },
  ],
};
