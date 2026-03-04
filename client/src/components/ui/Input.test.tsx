import {render, screen} from '@testing-library/react';
import {Input} from './Input';

test('renders with label', () => {
  render(<Input label="Email" id="email" />);
  expect(screen.getByLabelText('Email')).toBeInTheDocument();
});

test('renders error message', () => {
  render(<Input label="Email" id="email" error="Required" />);
  expect(screen.getByText('Required')).toBeInTheDocument();
});

test('wires aria-invalid and aria-describedby when error is passed', () => {
  render(<Input label="Email" id="email" error="Required" />);
  const input = screen.getByLabelText('Email');
  const errorNode = screen.getByText('Required');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(errorNode.id).not.toBe('');
  expect(input.getAttribute('aria-describedby')).toContain(errorNode.id);
});

test('passes through input props', () => {
  render(<Input label="Email" id="email" type="email" required />);
  const input = screen.getByLabelText('Email');
  expect(input).toHaveAttribute('type', 'email');
  expect(input).toBeRequired();
});
