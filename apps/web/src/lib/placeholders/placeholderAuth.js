import { USE_PLACEHOLDERS } from './config.js';

const ROLE_KEY = 'cs-careerprep-role';

export function getPreviewRole() {
  if (!USE_PLACEHOLDERS || !import.meta.env.DEV) return 'Guest';
  return localStorage.getItem(ROLE_KEY) || 'Guest';
}

export function setPreviewRole(role) {
  if (!USE_PLACEHOLDERS || !import.meta.env.DEV) return;
  localStorage.setItem(ROLE_KEY, role);
}

export function isSignedIn(role) {
  return role === 'Student' || role === 'Admin';
}

export function isAdmin(role) {
  return role === 'Admin';
}

export function toUiRole(profileRole) {
  return profileRole === 'admin' ? 'Admin' : 'Student';
}
