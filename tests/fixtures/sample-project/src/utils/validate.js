export function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  return /^[\w.-]+@[\w.-]+\.[a-z]{2,}$/i.test(email);
}
