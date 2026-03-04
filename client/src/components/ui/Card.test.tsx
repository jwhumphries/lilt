import {render, screen} from '@testing-library/react';
import {Card} from './Card';

test('renders children', () => {
  render(<Card>Content</Card>);
  expect(screen.getByText('Content')).toBeInTheDocument();
});

test('applies hover styles when hoverable', () => {
  render(<Card hoverable>Content</Card>);
  const el = screen.getByText('Content').closest('div');
  expect(el?.className).toContain('hover:');
});
