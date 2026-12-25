/** Mask emails and phone numbers before anything is sent for analysis. On by default in the app. */

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Phone-like: optional +country, then 9–15 digits with spaces, dots, dashes or brackets between.
const PHONE = /(?<![\w£$€])\+?\(?\d[\d\s().-]{7,}\d(?![\w%])/g;

export interface RedactResult {
  text: string;
  emails: number;
  phones: number;
}

export function redact(input: string): RedactResult {
  let emails = 0;
  let phones = 0;
  let text = input.replace(EMAIL, () => {
    emails++;
    return "[email hidden]";
  });
  text = text.replace(PHONE, (m) => {
    const digits = m.replace(/\D/g, "").length;
    if (digits < 9 || digits > 15) return m; // years, amounts, dates stay
    if (/\b(\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}[./-]\d{1,2}[./-]\d{1,2})\b/.test(m)) return m; // dates, alone or in a range or with a time
    phones++;
    return "[phone hidden]";
  });
  return { text, emails, phones };
}
