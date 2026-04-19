import type { Preview } from '@storybook/react'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '../src/renderer/src/styles/theme.css'
import '../src/renderer/src/styles/globals.css'
import '../src/renderer/src/i18n'

const preview: Preview = {
  parameters: {
    backgrounds: {
      default: 'light',
      values: [
        { name: 'light', value: '#ffffff' },
        { name: 'gray', value: '#F5F7F9' }
      ]
    },
    layout: 'centered',
    viewport: {
      defaultViewport: 'desktop',
      viewports: {
        desktop: {
          name: 'Desktop',
          styles: { width: '1280px', height: '800px' }
        },
        mobile: {
          name: 'Mobile',
          styles: { width: '390px', height: '844px' }
        }
      }
    }
  }
}

export default preview
