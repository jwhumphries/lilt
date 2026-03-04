import {renderHook} from '@testing-library/react';
import {useTheme, applyTheme, THEME_STORAGE_KEY} from './useTheme';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

test('defaults to light theme when no stored preference', () => {
  const {result} = renderHook(() => useTheme());
  expect(result.current).toBe('light');
});

test('reads stored theme from localStorage', () => {
  localStorage.setItem(THEME_STORAGE_KEY, 'dark');
  const {result} = renderHook(() => useTheme());
  expect(result.current).toBe('dark');
});

test('applyTheme sets data-theme attribute and persists to localStorage', () => {
  applyTheme('dark');
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
});
