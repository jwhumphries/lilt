import {hasUnsavedText} from './documentStore';

const patience = 1500;
const step = 50;

/** Whether signing out leaves text behind. Gives a running save time to end. */
export async function leavesText(userId: number): Promise<boolean> {
  const until = Date.now() + (navigator.onLine ? patience : 0);
  while (hasUnsavedText(userId)) {
    if (Date.now() >= until) return true;
    await new Promise(resolve => setTimeout(resolve, step));
  }
  return false;
}
