// Route table (PRODUCT.md §7.2). Each page component lives in its feature folder and is owned by that feature.
import { Navigate, Route, Routes } from 'react-router';
import { GalleryPage } from '../dev/gallery/GalleryPage';
import { GraphPage } from '../features/graph/GraphPage';
import { AllNotesPage } from '../features/notes/AllNotesPage';
import { CategoryPage } from '../features/notes/CategoryPage';
import { NotePage } from '../features/notes/NotePage';
import { PersonPage } from '../features/notes/PersonPage';
import { ProjectPage } from '../features/notes/ProjectPage';
import { MyTasksPage } from '../features/tasks/MyTasksPage';
import { TeamPage } from '../features/team/TeamPage';
import { TrashPage } from '../features/trash/TrashPage';
import { DictationsPage } from '../features/wispr/DictationsPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/notes" replace />} />
      <Route path="/notes" element={<AllNotesPage />} />
      <Route path="/dictations" element={<DictationsPage />} />
      <Route path="/note/:id" element={<NotePage />} />
      <Route path="/category/:id" element={<CategoryPage />} />
      <Route path="/project/:id" element={<ProjectPage />} />
      <Route path="/person/:id" element={<PersonPage />} />
      <Route path="/tasks" element={<MyTasksPage />} />
      <Route path="/team" element={<TeamPage />} />
      <Route path="/graph" element={<GraphPage />} />
      <Route path="/trash" element={<TrashPage />} />
      <Route path="/dev/gallery" element={<GalleryPage />} />
      <Route path="*" element={<Navigate to="/notes" replace />} />
    </Routes>
  );
}
