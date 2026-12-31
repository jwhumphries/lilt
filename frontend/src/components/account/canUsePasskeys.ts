export function canUsePasskeys() {
  return 'PublicKeyCredential' in window;
}
