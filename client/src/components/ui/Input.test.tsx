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

test('passes through input props', () => {
  render(<Input label="Email" id="email" type="email" required />);
  const input = screen.getByLabelText('Email');
  expect(input).toHaveAttribute('type', 'email');
  expect(input).toBeRequired();
});
