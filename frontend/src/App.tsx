import {Route, Routes} from 'react-router';
import {Layout} from './components/Layout';
import {DocumentsPage} from './pages/DocumentsPage';
import {EditorPage} from './pages/EditorPage';
import {NotFoundPage} from './pages/NotFoundPage';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<EditorPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
