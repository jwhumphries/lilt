import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ThemeSwitcher} from './ThemeSwitcher';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

test('renders a button with accessible label', () => {
  render(<ThemeSwitcher />);
  expect(
    screen.getByRole('button', {name: /switch to dark mode/i}),
  ).toBeInTheDocument();
});

test('toggles theme on click', async () => {
  render(<ThemeSwitcher />);
  const btn = screen.getByRole('button', {name: /switch to dark mode/i});
  await userEvent.click(btn);
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  expect(
    screen.getByRole('button', {name: /switch to light mode/i}),
  ).toBeInTheDocument();
});
