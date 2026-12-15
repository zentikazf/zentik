'use client';

import { useParams } from 'next/navigation';
import { PortalDocumentBrowser } from '@/components/portal/portal-document-browser';

export default function PortalDocumentsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  return (
    <PortalDocumentBrowser
      documentsPath={`/portal/projects/${projectId}/documents`}
      foldersPath={`/portal/projects/${projectId}/document-folders`}
      downloadPath={(id) => `/portal/documents/${id}/download`}
      subtitle="Documentos compartidos por el equipo en este proyecto."
      emptyTitle="Aún no hay documentos compartidos"
      emptyText="Cuando el equipo te comparta un documento del proyecto, aparecerá acá."
    />
  );
}
