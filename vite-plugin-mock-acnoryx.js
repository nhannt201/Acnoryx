// Vite plugin to inject window.acnoryx mock globally for dev server testing
export default function mockAcnoryxPlugin() {
  return {
    name: 'mock-acnoryx',
    enforce: 'pre',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'script',
            attrs: { type: 'text/javascript' },
            children: `
              window.acnoryx = {
                sessions: {
                  list: async () => [],
                  create: async (settings, root) => ({ id: 'test-session-1', summary: 'Test Session', createdAt: new Date().toISOString(), settings }),
                  load: async (id, root) => null,
                  delete: async () => true,
                  appendMessage: async () => true,
                  savePlan: async () => true,
                  saveTodos: async () => true,
                  createRun: async () => ({ id: 'run-1' }),
                  appendRunStep: async () => true,
                  saveCaseState: async () => true
                },
                browser: {
                  getState: async () => ({ sessionId: '', tabs: [] }),
                  openTab: async () => ({ id: 'tab-1', url: '' }),
                  navigate: async () => true,
                  back: async () => true,
                  forward: async () => true,
                  reload: async () => true,
                  closeTab: async () => true,
                  syncHost: async () => true,
                  hideHost: async () => true,
                  screenshot: async () => '',
                  attachPage: async () => true,
                  extractText: async () => '',
                  click: async () => true,
                  type: async () => true,
                  pickElement: async () => null,
                  pickElementAt: async () => null,
                  savePick: async () => ({ id: 'pick-1' }),
                  onStateChanged: () => {}
                },
                dialogs: { selectFiles: async () => [], selectFolder: async () => null },
                terminal: { runCommand: async () => ({ success: true, output: '' }) },
                system: { openPath: async () => true, getRoot: async () => process.cwd(), disposeBrowser: async () => true },
                window: { minimize: () => {}, maximize: () => {}, close: () => {}, isMaximized: async () => false, onMaximizedChanged: () => {} }
              };
            `,
            injectToHead: true
          }
        ]
      };
    }
  };
}
