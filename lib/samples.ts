export interface SampleRequest {
  id: "website" | "mobile_app" | "branding";
  label: string;
  text: string;
}

/** The three one-click sample requests. Demo mode has pre-computed results for exactly these texts. */
export const SAMPLES: SampleRequest[] = [
  {
    id: "website",
    label: "Vague website request",
    text: `Hi there,

We run a small bakery and need a modern website built quickly. It should look clean and work well on phones.

Customers should be able to see our menu and maybe order cakes online. We also want a contact form.

Can you let me know how much this would cost?

Thanks, Priya`,
  },
  {
    id: "mobile_app",
    label: "Mobile app request",
    text: `Hello,

We're a fitness studio and want an iOS and Android app for our members.

Members should be able to book classes, see the weekly timetable and get push notifications before a class starts. We already have a logo and brand colours.

We'd like the app live before 1 March 2027. Our budget is around £15,000.

Payments should be handled somehow, maybe Stripe? Ideally it's simple for our staff to update the timetable.

Best,
Tom`,
  },
  {
    id: "branding",
    label: "Branding request",
    text: `Hey!

We're launching a coffee roastery called Ember & Oak and need a logo, a colour palette and packaging design for 3 bag sizes.

The look should be premium but friendly. We'll print the bags ourselves.

Deadline is ASAP. Could you send a few options to start?

Cheers,
Sam`,
  },
];

export const PLACEHOLDER = `Paste the client's message here, e.g.

"Hi, we need a modern website for our bakery, built quickly. Customers should be able to order cakes online. How much would it cost?"`;
