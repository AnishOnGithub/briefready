export interface SampleRequest {
  id: "website" | "mobile_app" | "branding";
  label: string;
  text: string;
}

/** The three one-click sample requests. */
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

export const THREAD_PLACEHOLDER = `Paste a WhatsApp export, an email chain, or lines that start with a name, e.g.

Client: We need a website for our bakery, live by 14 February.
Me: Do you have a budget in mind?
Client: Around £1,500.`;

/** A conversation that changes its mind, and the message that arrives after the brief is agreed. */
export const SAMPLE_THREAD = `[12/01/2027, 10:15] Priya (Bakery): Hi! We need a new website for our bakery. It should show our menu and have a contact form. We need it ASAP.
[12/01/2027, 10:32] You: Lovely. Which date do you need it live, and what is the budget?
[12/01/2027, 11:05] Priya (Bakery): Budget is £1,800. Let's say live by 1 March 2027.
[12/01/2027, 11:20] You: How many pages?
[12/01/2027, 11:48] Priya (Bakery): 5 pages. Actually make it 15 March 2027, we're away the week before.`;

/** The client's next message in the "What's new in Round 3" demo, after the brief is agreed. */
export const DEMO_MESSAGE = "Could we also add online cake ordering? And our budget is now £2,200. We don't need the contact form anymore.";

/** The short request marked up beside the headline. */
export const EXAMPLE_REQUEST = "Hi! We need a website for our bakery with online cake ordering. Budget around ₹3 lakh, live before Diwali. Should look modern.";
