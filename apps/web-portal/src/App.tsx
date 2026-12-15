import { DevToolsPage } from './pages/dev-tools/DevToolsPage';
import { ComponentGalleryPage } from './pages/component-gallery/ComponentGalleryPage';
import { AiSchemaBuilderPage } from './pages/ai-schema/AiSchemaBuilderPage';

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/dev-tools/excel' || path === '/schema-preview') {
    return <DevToolsPage mode="excel" />;
  }
  if (path === '/dev-tools/ai-rules') {
    return <DevToolsPage mode="ai-rules" />;
  }
  if (path === '/dev-tools/ai-schema') {
    return <AiSchemaBuilderPage />;
  }
  if (path === '/component-gallery') {
    return <ComponentGalleryPage />;
  }

  return (
    <main className="dev-tools-home">
      <p className="dev-tools__eyebrow">MVP workbench</p>
      <h1>Insurance platform DevTools</h1>
      <p>Choose an independent workflow.</p>
      <nav aria-label="DevTools workflows">
        <a href="/dev-tools/excel">
          <strong>Excel rules</strong>
          <span>Upload workbooks, run quote tests, and inspect the active Excel schema.</span>
        </a>
        <a href="/dev-tools/ai-schema">
          <strong>AI Schema builder</strong>
          <span>Clarify form requirements in chat, preview a validated draft, and save a separate version.</span>
        </a>
        <a href="/dev-tools/ai-rules">
          <strong>AI rule comparison</strong>
          <span>Generate and compare AI rule drafts independently from Excel rules.</span>
        </a>
        <a href="/component-gallery">Open component gallery</a>
      </nav>
    </main>
  );
}
