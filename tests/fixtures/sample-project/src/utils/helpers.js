export function validateEmail(email) {
  if (typeof email !== 'string') return false;
  return /^.+@.+\..+$/.test(email);
}
