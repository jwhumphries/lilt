import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import {Button} from './Button';

test('renders with children', () => {
  render(<Button>Click me</Button>);
  expect(screen.getByRole('button', {name: 'Click me'})).toBeInTheDocument();
});

test('calls onClick when clicked', async () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Click</Button>);
  await userEvent.click(screen.getByRole('button'));
  expect(onClick).toHaveBeenCalledOnce();
});

test('renders loading state', () => {
  render(<Button loading>Save</Button>);
  const btn = screen.getByRole('button');
  expect(btn).toBeDisabled();
});

test('applies variant classes', () => {
  const {rerender} = render(<Button variant="danger">Delete</Button>);
  expect(screen.getByRole('button').className).toContain('bg-danger');
  rerender(<Button variant="ghost">Cancel</Button>);
  expect(screen.getByRole('button').className).not.toContain('bg-danger');
});
