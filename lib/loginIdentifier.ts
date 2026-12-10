export type LoginIdentifier = { email: string } | { phone_number: string };

// Anything with "@" is an email; otherwise it is read as an Indonesian phone number and sent in
// the local 08… form the backend expects, so "+62 812-3456-7890" and "0812 3456 7890" both work.
export function toLoginIdentifier(input: string): LoginIdentifier {
  const value = input.trim();
  if (value.includes("@")) return { email: value };

  let digits = value.replace(/[\s\-.()]/g, "");
  if (digits.startsWith("+62")) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith("62")) digits = `0${digits.slice(2)}`;
  return { phone_number: digits };
}
