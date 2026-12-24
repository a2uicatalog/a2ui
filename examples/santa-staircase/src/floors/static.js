import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1';

// A surface and nothing else: the page sends the messages and never touches them again.
export function mount({ stage, data, createProcessor, asset }) {
  const proc = createProcessor([basicCatalog]);
  proc.onSurfaceCreated((s) => {
    const el = document.createElement('a2ui-surface');
    el.surface = s;
    stage.replaceChildren(el);
  });
  const messages = structuredClone(data.initialMessages);
  for (const c of messages[0].createSurface.components) {
    if (c.component === 'AudioPlayer') c.url = asset('track_g.mp3');
  }
  proc.processMessages(messages);
  return () => proc.dispose();
}
