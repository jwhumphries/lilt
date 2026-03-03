import {render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import App from './App';

vi.mock('./api/auth', () => ({
  refreshToken: () => new Promise(() => {}), // never resolves — keeps isHydrating true
}));

test('shows loading state while hydrating auth', () => {
  render(
    <MemoryRouter initialEntries={['/documents']}>
      <App />
    </MemoryRouter>,
  );
  expect(screen.getByText('Loading…')).toBeInTheDocument();
});
