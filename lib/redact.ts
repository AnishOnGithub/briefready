/** Optional redaction: mask emails and phone numbers before anything is sent for analysis. */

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
    if (/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(m.trim())) return m; // a date like 01/03/2027
    phones++;
    return "[phone hidden]";
  });
  return { text, emails, phones };
}
